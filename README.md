# Dough Planner Plus

Keep bread recipes in your browser and work backward from the time you want a loaf ready. Each recipe has its ingredients, baking schedule and bake log on one page.

![Recipe library with three illustrated bread recipes](docs/screenshots/recipe-library.png)

## Plan a bake

1. Open a starter recipe, add an example, create a recipe or import one. The editor keeps unfinished work in the current tab.
2. Choose a batch size from 0.5× to 3×. Baker's percentages use the combined flour weight. Estimated hydration uses measured water and milk and excludes starter. If a flour weight is missing, the app leaves the estimate out.
3. Choose a ready date and time or select **Plan from now**. Day headings mark overnight steps. Print the scaled recipe and schedule together. Select **Print with recipe** in the bake log to include your notes.
4. Start individual timers or tap the step numbers to mark work complete. If you haven't picked a ready time, the first timer you start sets that step's start time. Outside the recipe pages, a bar at the top links to each active timer. Keep the app open for alerts. The browser may suspend background tabs, and a closed app sends no notifications. When you return, the timers account for the time that has passed.
5. Record a bake with notes, ratings and up to four photos. The water temperature and batch cost calculators are under the ingredients.

Press `/` to focus search, use the left and right arrows to browse matching recipes, and press `Ctrl+S` or `⌘S` to save a recipe. Drag steps, move them from their action menus or press Space on a step handle and use the arrow keys. Press Space again to drop it. After you remove a step or ingredient, you have 8 seconds to undo it.

## Try a variant

Choose **Create variant** on a recipe or in its **…** menu, name what you are changing and edit the copy. The original stays as it is, and the variant gets its own bake log. **Duplicate** makes a copy without this link.

The **Variants** section on the recipe page lists the whole family with ratings and marks the best version. **Compare** shows two recipes side by side with changed amounts, baker's percentages, times and instructions. In the library, sort by **Family** to keep variants next to their original.

After you log bakes for at least three versions, the section shows which changes went with better ratings and suggests the next one. It looks at hydration, preferment, whole grain, bulk fermentation and proofing. With only a few bakes, treat the result as a hint. Deleting a recipe keeps its variants and links them to the recipe above it.

## Change a recipe image

Select the image beside the recipe title or next to **Recipe details** in the editor. Choose an illustration, select a photo from the bake log, or use **Upload photo** to open an image from your device. Zoom, drag, tap or use the arrow keys to frame it. **Save image** updates the recipe and library together. In the editor, choose **Use image** and then **Save recipe**.

The browser saves only the 16:9 crop, at most 800 pixels wide. Keep the original file if you want to frame it differently later. If you delete a log entry, a cover made from its photo stays. **Restore default** brings back the illustration that the app picks from the recipe name and tags. If you replace an image by mistake, use **Undo** in the confirmation on the recipe page.

For a new illustration or photograph, select **Generate with AI**, choose a style and confirm with **Generate image**. Only this last step sends the recipe name, up to 12 ingredient names and the style to the server for [OpenAI image generation](https://developers.openai.com/api/docs/guides/image-generation). API charges may apply. Photos, quantities, notes and bake logs stay on your device. Expand **Generation prompt** in the preview to see the exact request. To see it again after saving, open **Adjust current image**.

## Screenshots

[Image chooser](docs/screenshots/recipe-image.png) · [Recipe editor](docs/screenshots/recipe-editor.png) · [Recipe import](docs/screenshots/recipe-import.png) · [Bread illustration source and prompt](docs/bread-illustrations.md)

![A scaled recipe and overnight baking timetable](docs/screenshots/baking-timetable.png)

## Tech stack

- Vite
- React 18
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Router
- Vercel AI SDK (`ai`, `@ai-sdk/openai`)
- Zod
- Vitest

## Requirements

- Node.js 22.12 or later on an LTS release
- npm
- An OpenAI API key for optional AI import and image generation

## Installation

```sh
git clone https://github.com/rupertgermann/dough-planner-plus.git
cd dough-planner-plus
npm install
cp .env.example .env
```

Run `npm run dev` and open [localhost:8080](http://localhost:8080). To use the AI features locally, set `OPENAI_API_KEY` in `.env` and restart the server.

## Commands

```sh
npm run dev
```

Starts the Vite development server on port `8080` by default. Vite serves both `/api/recipe-import` and `/api/recipe-image` in development.

```sh
npm run build
```

Builds the production client bundle.

```sh
npm run build:dev
```

Builds the client bundle in Vite's development mode.

```sh
npm run preview
```

Serves the production build locally.

```sh
npm run test
```

Runs the Vitest suite once.

```sh
npm run test:watch
```

Runs Vitest in watch mode.

```sh
npm run lint
```

Runs ESLint across the repository.

## Environment

The repository includes [.env.example](.env.example):

```env
OPENAI_API_KEY=
OPENAI_RECIPE_IMPORT_MODEL=gpt-6.1-terra
OPENAI_RECIPE_IMAGE_MODEL=gpt-image-2.5-flare
# ENABLE_RECIPE_IMAGES=true
```

Keep `OPENAI_API_KEY` on the server. Both model names are optional overrides. Quick Parse, local photos, built-in illustrations and URL imports that find usable JSON-LD work without a key.

With an API key, the Vite development server allows image generation for requests from your own computer. Set `ENABLE_RECIPE_IMAGES=false` to turn it off. On a hosted deployment, image generation is off until you turn it on, as described under [Deployment notes](#deployment-notes). `GET /api/recipe-image` checks the server's configuration without contacting OpenAI. Only a confirmed `POST` starts generation.

## Import flow

Open **Import** and choose **Paste text** or **Import URL**. Quick Parse runs in the browser, including offline. It works best with an ingredient list followed by numbered steps. The example on the page shows the format. Quick Parse handles fractions, quantities before or after an ingredient name, and combined times such as `1h30m`.

Check any warnings before saving. For "Bake for 25-30 minutes" the timer starts at 25 minutes. For a step with several separate times, Quick Parse uses the first duration and keeps the full instruction so you can split it into steps. The editor flags ambiguous amounts such as `1,000`. Ingredient ranges stay as written, and the app marks them **Unscaled** when you change the batch size.

**Import with AI** sends the pasted text to the server, which has OpenAI extract the recipe. For a URL import, the server fetches the public page and looks for structured recipe data. If it finds none it can use, it sends the page text to OpenAI. Check the draft, then save to open the recipe.

The server accepts `POST /api/recipe-import` with either of these request bodies.

```json
{ "mode": "text", "text": "Simple Flatbread\n250 g flour\n150 g water\n5 g salt\nMix the ingredients. Rest for 30 minutes, then roll out and cook in a hot pan." }
```

or

```json
{ "mode": "url", "url": "https://www.kingarthurbaking.com/recipes/the-easiest-loaf-of-bread-youll-ever-bake-recipe" }
```

A successful response includes the draft, its source and any review warnings.

```json
{
  "recipe": {
    "name": "Pan Bread",
    "description": "",
    "notes": "",
    "tags": ["Flatbread"],
    "ingredients": [{ "name": "Flour", "amount": "500", "unit": "g" }],
    "steps": [{ "name": "Bake", "durationMinutes": 25, "instructions": "Bake until golden." }],
    "warnings": []
  },
  "source": "jsonld",
  "warnings": []
}
```

An import runs in this order.

1. The server validates the request.
2. For a URL import, it fetches the recipe page and reads its `schema.org/Recipe` JSON-LD.
3. For pasted text, or a page without usable JSON-LD, it has the AI extract a draft that matches the recipe schema.
4. If the AI extraction fails, it tries Quick Parse, unless the cause is the API key, the model name or a rate limit.
5. The browser shows the draft for editing and saves it locally.

### Tuning the AI import prompt

Edit `RECIPE_IMPORT_SYSTEM_PROMPT` in [server/lib/parse-recipe-with-ai.ts](server/lib/parse-recipe-with-ai.ts) to change:

- what belongs in `description`
- what belongs in `notes`
- how the AI parses ingredients
- how it names steps and words instructions
- how strictly it keeps to the source text

Three other places affect the result:

- `OPENAI_RECIPE_IMPORT_MODEL` in `.env` selects the model used for parsing
- [src/lib/import/import-schema.ts](src/lib/import/import-schema.ts) defines the schema that the model's output must match
- [src/lib/import/normalize-import.ts](src/lib/import/normalize-import.ts) cleans up the extracted recipe

Change the prompt first. Change the schema or the cleanup rules only if the recipe data needs different fields or formats.

## Data model and storage

Each browser profile and site origin has its own library in `localStorage` under `bread-planner-recipes`. Clearing site data removes the library. Private windows may clear data when they close.

Before you switch browsers or devices, open **Backup** and choose **Export all recipes**. The JSON file includes recipes, selected images, saved generation prompts, bake logs and photos. **Import from JSON** adds missing recipes. It also replaces an untouched starter recipe with your edited version. The import keeps your existing edits and logs and skips duplicate and malformed records.

Batch sizes, ready times, active timers, ingredient prices and preferences stay on the device and are not in the backup. Recipe, import and bake-log drafts use `sessionStorage` in the current tab. Save important work before closing the tab.

After the service worker caches a built app, you can reopen recipes offline, crop photos, choose illustrations, change a plan, run timers and use Quick Parse. Run `npm run build` followed by `npm run preview` to test this locally. The static preview does not serve the API routes.

## Project structure

```text
api/
  recipe-image.ts           Image generation handler for development and hosted use
  recipe-import.ts          Production server entrypoint for recipe import
server/
  lib/                      Recipe import on the server
src/
  components/               UI components
  lib/import/               Shared import schema, normalization, and quick parse helpers
  lib/                      Storage and client utilities
  pages/                    Route-level screens
  test/import/              Import-focused tests
  test/                     Test setup and general tests
  types/                    Shared TypeScript types
docs/
  ai-recipe-import-plan.md  Import architecture and implementation reference
  prompt.md                 Product brief and scope
  screenshots/              README screenshots
```

## Deployment notes

Serve [api/recipe-import.ts](api/recipe-import.ts) and [api/recipe-image.ts](api/recipe-image.ts) on a Node runtime alongside the client. Keep credentials in the server environment.

The hosted image endpoint is off by default. Before you set `ENABLE_RECIPE_IMAGES=true`, restrict who can reach it and set a spending limit at OpenAI. The handler allows one concurrent generation and up to six starts per minute in each server process, so several instances multiply these limits. If you cancel, the app stops waiting and asks OpenAI to abort the request. OpenAI may still charge for it.

## Testing

The suite covers recipe storage and recovery, library navigation, recipe editing, variants and comparisons, ingredient calculations, schedules, timers, bake logs, photos, image generation and import. Image tests use a simulated provider.

Run all tests with `npm run test`.

Run `npm run test:mutation` to check whether the same Vitest suite catches changes StrykerJS makes to the app and server code. StrykerJS leaves the tests, the test setup and the shared UI components in `src/components/ui` unchanged.

Open `reports/mutation/mutation.html` after the run. Start with **Survived** mutations, which ran without failing a test, and **No coverage** mutations, which no test reached. The run does not require a minimum mutation score.

A full run can take several minutes. To focus on one file, use `npm run test:mutation -- --mutate src/lib/storage.ts`.

## Scope

Dough Planner Plus has no user accounts, no recipe database on a server and no cloud sync. Only URL imports and the optional AI features need the server.

## Support

If Dough Planner Plus helps you plan your bakes, you can support its development on [Patreon](https://patreon.com/rupertgermann) or [Buy Me a Coffee](https://buymeacoffee.com/rupertgermann).
