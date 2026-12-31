// @vitest-environment node

import { readFileSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import recipeImage, { devRecipeImage } from "../../api/recipe-image";
import { getServerEnv } from "../../server/lib/server-env";

vi.mock("../../server/lib/server-env", () => ({ getServerEnv: vi.fn() }));

const provider = vi.fn<typeof fetch>();
const subject = { name: "Butterzopf", ingredients: ["Mehl", "Milch", "Butter"], style: "illustration" };

beforeEach(() => {
  vi.mocked(getServerEnv).mockImplementation(key => key === "OPENAI_API_KEY" ? "test-key" : undefined);
  vi.stubGlobal("fetch", provider.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function request(body: unknown, host = "localhost:5187", origin = `http://${host}`, handler = devRecipeImage) {
  const socket = new Socket();
  Object.defineProperty(socket, "remoteAddress", { value: "127.0.0.1" });
  const req = new IncomingMessage(socket);
  req.complete = true;
  req.method = body === undefined ? "GET" : "POST";
  req.headers = { "content-type": "application/json", origin, host };
  if (typeof body === "string") {
    req.push(Buffer.from(body));
    req.push(null);
  } else {
    Object.assign(req, { body });
  }
  const res = new ServerResponse(req);
  const end = vi.spyOn(res, "end").mockReturnValue(res);
  const done = handler(req, res).then(() => ({
    status: res.statusCode,
    body: end.mock.calls.length ? JSON.parse(String(end.mock.calls[0][0])) : null,
  }));
  return { res, done };
}

it("sends one image request with the chosen style and returns the exact prompt with the image", async () => {
  const png = readFileSync("public/pwa-icon-192.png").toString("base64");
  provider.mockImplementation(async () => Response.json({ created: 1, data: [{ b64_json: png }] }));
  for (const style of ["illustration", "photo"]) {
    const { done, res } = request(JSON.stringify({ ...subject, style }));
    const { body, status } = await done;
    expect(status).toBe(200);
    expect(res.getHeader("Cache-Control")).toBe("no-store");
    expect(body.data).toBe(`data:image/png;base64,${png}`);
    const [url, options] = provider.mock.lastCall!;
    expect(String(url)).toMatch(/\/images\/generations$/);
    expect(JSON.parse(String(options?.body))).toMatchObject({
      prompt: body.prompt, size: "1536x864", n: 1, quality: "medium",
      output_format: style === "photo" ? "jpeg" : "webp",
      background: style === "photo" ? "opaque" : "transparent",
    });
    expect(body.prompt).toContain(JSON.stringify({ name: subject.name, ingredients: subject.ingredients }));
  }
  expect(provider).toHaveBeenCalledTimes(2);
});

it("requires a valid, same-origin recipe and explicit permission outside localhost", async () => {
  expect((await request(undefined).done).body).toEqual({ available: true });
  expect((await request({ ...subject, notes: "private" }).done).status).toBe(400);
  expect((await request({ ...subject, style: "other" }).done).status).toBe(400);
  expect((await request(subject, "localhost", "https://other.invalid").done).status).toBe(403);
  expect((await request(subject, "app.invalid").done).status).toBe(503);
  expect((await request(subject, "localhost", "http://localhost", recipeImage).done).status).toBe(503);
  expect((await request(undefined, "localhost", "http://localhost", recipeImage).done).body.available).toBe(false);
  vi.mocked(getServerEnv).mockReturnValue(undefined);
  expect((await request(undefined).done).body.available).toBe(false);
  expect((await request(subject).done).body.error).toContain("OPENAI_API_KEY");
  expect(provider).not.toHaveBeenCalled();
});

it("surfaces the provider limit without leaking upstream details or retrying a paid request", async () => {
  vi.mocked(getServerEnv).mockImplementation(key => key === "ENABLE_RECIPE_IMAGES" ? "true" : key === "OPENAI_API_KEY" ? "test-key" : undefined);
  provider.mockResolvedValue(Response.json({ error: { message: "private upstream message" } }, { status: 429 }));
  const { status, body } = await request(subject, "app.invalid", "https://app.invalid", recipeImage).done;
  expect(status).toBe(429);
  expect(body.error).not.toContain("private");
  expect(provider).toHaveBeenCalledOnce();
});

it("cancels the upstream request on disconnect and releases the slot after a timeout", async () => {
  vi.useFakeTimers();
  const abandoned = request(JSON.stringify(subject));
  abandoned.res.destroy();
  await abandoned.done;
  expect(provider).not.toHaveBeenCalled();
  provider.mockImplementation((_, init) => new Promise((_, reject) => {
    init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
  }));
  const first = request(subject);
  await vi.advanceTimersByTimeAsync(0);
  expect((await request(subject).done).status).toBe(429);
  first.res.emit("close");
  await first.done;
  expect(provider.mock.calls[0][1]?.signal?.aborted).toBe(true);
  const next = request(subject);
  await vi.advanceTimersByTimeAsync(120_000);
  expect((await next.done).status).toBe(504);
  expect(provider).toHaveBeenCalledTimes(2);
});
