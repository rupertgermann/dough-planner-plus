import type { IncomingMessage, ServerResponse } from "node:http";
import { createOpenAI } from "@ai-sdk/openai";
import { APICallError, generateImage } from "ai";
import { getServerEnv } from "../server/lib/server-env";
import { generatedImage, generationPrompt, imagePrompt, imageRequest } from "../src/lib/image-generation";

const bodyLimit = 8192;
let recent: number[] = [];
let generating = false;

// Vite streams the body. The hosted Node adapter can also pass parsed JSON.
async function readSubject(req: IncomingMessage & { body?: unknown }) {
  if (req.body !== undefined) {
    const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    return Buffer.byteLength(raw) <= bodyLimit ? JSON.parse(raw) : null;
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const part = Buffer.from(chunk);
    length += part.length;
    if (length > bodyLimit) return null;
    chunks.push(part);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export default function recipeImage(req: IncomingMessage, res: ServerResponse) {
  return handleImage(req, res, "hosted");
}

export function devRecipeImage(req: IncomingMessage, res: ServerResponse) {
  return handleImage(req, res, "development");
}

async function handleImage(req: IncomingMessage, res: ServerResponse, mode: "development" | "hosted") {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  function fail(status: number, error: string) {
    res.statusCode = status;
    res.end(JSON.stringify({ error }));
  }

  if (req.method !== "POST" && req.method !== "GET") {
    res.setHeader("Allow", "GET, POST");
    return fail(405, "Method not allowed.");
  }
  const origin = req.headers.origin;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.host)) {
    return fail(403, "Open the recipe in this app to generate an image.");
  }

  // A hosted reverse proxy can also forward requests on a loopback socket.
  const local = mode === "development"
    && ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "")
    && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? "");
  const enabled = getServerEnv("ENABLE_RECIPE_IMAGES") ?? (local ? "true" : "false");
  const apiKey = enabled === "true" && getServerEnv("OPENAI_API_KEY")?.trim();
  const unavailable = enabled !== "true" ? "Image generation is disabled on this server."
    : local ? "To generate images, set OPENAI_API_KEY in .env and restart the local server."
      : "Image generation isn’t configured on this server.";
  if (req.method === "GET") {
    res.end(JSON.stringify(apiKey ? { available: true } : { available: false, error: unavailable }));
    return;
  }
  if (!apiKey) return fail(503, unavailable);
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? "")) {
    return fail(415, "Send the recipe as JSON.");
  }
  if (Number(req.headers["content-length"]) > bodyLimit) return fail(413, "The recipe request is too large.");
  const input = imageRequest.safeParse(await readSubject(req).catch(() => null));
  if (req.aborted || res.destroyed) return;
  if (!input.success) return fail(400, "Check the recipe name, ingredients and style.");
  const prompt = imagePrompt(input.data);
  if (!generationPrompt.safeParse(prompt).success) return fail(400, "Shorten the recipe or ingredient names.");
  recent = recent.filter(start => Date.now() - start < 60_000);
  if (generating || recent.length >= 6) return fail(429, "Image generation is busy. Please try again in a minute.");

  recent.push(Date.now());
  generating = true;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  res.once("close", cancel);
  const timeout = setTimeout(cancel, 120_000);
  try {
    const openai = createOpenAI({ apiKey });
    const illustration = input.data.style === "illustration";
    const { image } = await generateImage({
      model: openai.image(getServerEnv("OPENAI_RECIPE_IMAGE_MODEL") || "gpt-image-2.5-flare"),
      prompt, n: 1, size: "1536x864", maxRetries: 0, abortSignal: controller.signal,
      providerOptions: {
        openai: {
          quality: "medium", background: illustration ? "transparent" : "opaque",
          outputFormat: illustration ? "webp" : "jpeg", outputCompression: 88,
        },
      },
    });
    if (res.destroyed) return;
    const result = generatedImage.safeParse({ data: `data:${image.mediaType};base64,${image.base64}`, prompt });
    if (!result.success || !image.base64) {
      return fail(502, "The image could not be used. Try a different style.");
    }
    res.end(JSON.stringify(result.data));
  } catch (error) {
    if (res.destroyed) return;
    if (controller.signal.aborted) return fail(504, "Image generation took too long. Please try again.");
    const status = APICallError.isInstance(error) ? error.statusCode : undefined;
    if (status === 429) return fail(429, "OpenAI’s usage limit was reached. Please try again later.");
    if (status === 401 || status === 403 || status === 404) {
      return fail(502, "Check the server’s OpenAI API key and image model access.");
    }
    return fail(502, "Couldn’t generate this image. Try again or choose a photo.");
  } finally {
    clearTimeout(timeout);
    res.off("close", cancel);
    generating = false;
  }
}
