# ShikshaSetu frontend

React 19, TypeScript, Vite and Tailwind CSS. It runs on its own, with no backend or API keys.

## Run it

You need Node.js 22.13 or newer. Check yours with `node -v`.

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in an up-to-date Chrome or Edge on a computer. Other browsers work, but can only show the prepared sample translations.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app and reloads it as you edit |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the app into `dist/` |
| `npm run preview` | Serves the finished build |

Run `npm run typecheck` and `npm run build` before you open a pull request.

## What is real and what is simulated

| Feature | Status |
| --- | --- |
| PDF reading, highlights, notes, flashcards, quizzes, diagrams, progress | Real. Saved in this browser only (IndexedDB) |
| Explore | Real. Counts words in the student's own material, without AI |
| Read aloud and voice commands | Real. Use the browser's speech features and the voices on the device |
| Translation (Kannada, Hindi, Tamil, Telugu) | Real in Chrome and Edge, after a one-time download for each language. Elsewhere, prepared samples |
| Companion answers, generated cards, quizzes and diagrams | **Simulated.** Prepared samples for the sample PDFs, simple text rules for other documents |

The app labels simulated output. Keep those labels until a real service is connected.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/pages` | One file for each screen. Routes are in `src/App.tsx` |
| `src/components` | Shared parts, grouped by feature |
| `src/stores` | App state (Zustand) |
| `src/services` | AI and translation |
| `src/lib` | Saving, PDF text, voice commands and helpers |
| `src/data` | Sample notebooks, topics and translations |
| `src/index.css` | Colours and fonts |

Some older `.jsx` files remain from the first version. When both exist, the `.ts` or `.tsx` file is the one in use.

## Connecting the backend

- **AI:** in `src/services/ai.ts`, replace `mockAI` with an object that has the same four functions: `answer`, `flashcards`, `quiz` and `diagram`.
- **Translation:** pass another engine to `registerTranslationEngine` in `src/services/translation.ts`.
- **Voices:** pass a cloud voice to `setFallbackSpeaker` in `src/stores/speechStore.ts`. It is used when the device has no voice for a language.
- **Backend address:** copy `.env.example` to `.env` and set `VITE_API_URL`. The current screens do not call the backend yet.

Never put secret API keys in the frontend. Anything in a `VITE_` variable is visible to every visitor.

## If something goes wrong

- **Translation will not turn on:** update Chrome or Edge, and check that the computer has free storage.
- **No voice for a language:** try Microsoft Edge, or add the language in the computer's speech settings.
- **You want a clean start:** use Settings, then Delete everything. This removes all notebooks saved in that browser.
