# Dough Planner Plus

Dough Planner Plus is a local-first baking planner for bread recipes.

It covers the full path from rough recipe intake to a structured baking workflow:

- store and search recipes locally
- edit ingredients and timed baking steps
- import recipes from pasted text or URLs
- review and refine imported drafts before saving
- generate a backward-planned timetable from a target ready time

## Features

- recipe library with search and quick actions
- recipe editor for ingredients, baker's percentages, tags, and timed steps
- backward-planned baking timetable based on the target ready date and time
- recipe import with two input modes: pasted text and recipe URLs
- AI-assisted structured extraction using the OpenAI Responses API through the Vercel AI SDK
- JSON-LD recipe extraction for sites that publish `schema.org/Recipe` data
- quick local parse fallback for offline-friendly or failure-tolerant text import
- editable import preview for recipe name, description, tags, ingredients, and steps
- local-first persistence in browser `localStorage`
- responsive React UI built with shadcn/ui and Tailwind CSS
- installable PWA support

## Screenshots

### Recipe library

![Recipe library](docs/screenshots/recipe-library-2026-03-08T18-52-57-673Z.png)

### Recipe editor

![Recipe editor](docs/screenshots/recipe-editor-2026-03-08T18-53-07-173Z.png)

### Baking timetable

![Baking timetable](docs/screenshots/baking-timetable-2026-03-08T18-53-18-845Z.png)

### Recipe import

![Recipe import](docs/screenshots/recipe-import-2026-03-08T18-53-46-995Z.png)

## Tech stack

- Vite
- React 18
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Router
- TanStack Query
- Vercel AI SDK (`ai`, `@ai-sdk/openai`)
- Zod
- Vitest

## Requirements

- Node.js 22.12 or later on an LTS release
- npm
- An OpenAI API key if you want to use AI import

## Installation

```sh
git clone https://github.com/rupertgermann/dough-planner-plus.git
cd dough-planner-plus
npm install
cp .env.example .env
```

Run `npm run dev` and open [localhost:8080](http://localhost:8080). To enable AI import, set `OPENAI_API_KEY` in `.env`.

## Commands

```sh
npm run dev
```

Starts the Vite development server on port `8080` by default. The `/api/recipe-import` endpoint is served in development through a Vite middleware plugin.

```sh
npm run build
```

Builds the production client bundle.

```sh
npm run build:dev
```

Builds the client bundle using the development mode Vite configuration.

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
```

The server reads `OPENAI_API_KEY` for AI import. Quick Parse and URL imports that find usable JSON-LD work without a key. `OPENAI_RECIPE_IMPORT_MODEL` is optional and defaults to `gpt-6.1-terra`.

## Import flow

Recipe import is available at `/import` and supports two modes:

- `Text`: paste recipe text and choose `Import with AI` or `Quick Parse`
- `URL`: provide a recipe page URL and import it through the server route

The server import contract is:

`POST /api/recipe-import`

Request body:

```json
{ "mode": "text", "text": "Simple Flatbread\n250 g flour\n150 g water\n5 g salt\nMix the ingredients. Rest for 30 minutes, then roll out and cook in a hot pan." }
```

or

```json
{ "mode": "url", "url": "https://www.kingarthurbaking.com/recipes/the-easiest-loaf-of-bread-youll-ever-bake-recipe" }
```

Response body:

```json
{
  "recipe": {
    "name": "Pan Bread",
    "description": "",
    "tags": ["Flatbread"],
    "ingredients": [{ "name": "Flour", "amount": "500", "unit": "g" }],
    "steps": [{ "name": "Bake", "durationMinutes": 25, "instructions": "Bake until golden." }],
    "warnings": []
  },
  "source": "jsonld",
  "warnings": []
}
```

Import precedence:

1. validate the request
2. for URL imports, fetch the recipe page server-side
3. extract `schema.org/Recipe` JSON-LD when available
4. fall back to AI extraction with a schema-constrained response
5. try quick parse after a recoverable AI extraction error
6. present the normalized draft for editing and save it locally

### Tuning the AI import prompt

The recipe-parsing prompt lives in [server/lib/parse-recipe-with-ai.ts](server/lib/parse-recipe-with-ai.ts).

The main prompt constant is:

- `RECIPE_IMPORT_SYSTEM_PROMPT`

That is the place to edit the extraction instructions when you want to change how the AI handles:

- what belongs in `description`
- what belongs in `notes`
- ingredient parsing behavior
- step naming and instruction style
- how conservative or aggressive the extraction should be

Related tuning points:

- `OPENAI_RECIPE_IMPORT_MODEL` in `.env` selects the model used for parsing
- [src/lib/import/import-schema.ts](src/lib/import/import-schema.ts) defines the structured output shape the model must return
- [src/lib/import/normalize-import.ts](src/lib/import/normalize-import.ts) defines the cleanup and post-processing rules applied after generation

If you want different parsing behavior, update the prompt first, then adjust the schema or normalization rules only when the data contract itself needs to change.

## Data model and storage

Recipes are stored in browser `localStorage` under the `bread-planner-recipes` key.

That means:

- saved recipes stay on the device unless exported manually
- no backend database is required for recipe storage
- clearing browser storage removes saved recipes

The AI import pipeline uses a small server boundary for URL fetching and OpenAI calls, while the saved recipe library remains local-first.

## Project structure

```text
api/
  recipe-import.ts          Production server entrypoint for recipe import
server/
  lib/                      Server-side import pipeline helpers
src/
  components/               UI building blocks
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

Development uses the Vite middleware plugin in [server/vite-recipe-import-plugin.ts](server/vite-recipe-import-plugin.ts) to expose `/api/recipe-import`.

Production expects a runtime that can serve [api/recipe-import.ts](api/recipe-import.ts) as an HTTP endpoint and provide `OPENAI_API_KEY` in the server environment.

## Testing

The repository includes targeted tests for:

- quick parse behavior
- import normalization
- JSON-LD recipe extraction
- general test setup

Run all tests with `npm run test`.

Run `npm run test:mutation` to check whether the same Vitest suite catches changes StrykerJS makes to the app and server code. Tests, test setup, and the shared UI primitives in `src/components/ui` are excluded from mutation.

Open `reports/mutation/mutation.html` after the run. Start with **Survived** mutations, which ran without failing a test, and **No coverage** mutations, which no test reached. No minimum mutation score is enforced.

A full run can take several minutes. To focus on one file, use `npm run test:mutation -- --mutate src/lib/storage.ts`.

## Scope

Dough Planner Plus is a focused bread-planning application:

- no user accounts
- no backend recipe database
- no cloud sync

The primary workflow is local recipe planning, with a server-side import boundary for AI-assisted recipe structuring.

## Support

If Dough Planner Plus helps you plan your bakes, you can support its development on [Patreon](https://patreon.com/rupertgermann) or [Buy Me a Coffee](https://buymeacoffee.com/rupertgermann).
