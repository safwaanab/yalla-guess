# Yalla Guess!

A heads-up guessing game for Muslim children, their teachers and families. It runs in the browser, installs to the home screen and works offline. There is no account, server or tracking.

## Run it

```
npm install
npm run dev      # work on it
npm test         # rules, words, swipes, deck files
npm run build    # makes dist/, ready to upload to any HTTPS host
npm run e2e      # plays the built game in a browser (set CHROME to a browser path if needed)
```

## Where things are

- `src/content/decks/*.json`: the built-in words. Only cards with `"approval": "approved"` reach the game.
- `content/review/`: drafts waiting for the teacher. Nothing here is built into the game.
- `src/engine/`: game rules, with no screens in them.
- `src/ui/`: screens. `src/ui/art.ts` holds the drawings.
- `src/brand.ts`: name, description and contact details. Change it here and everything follows. Run `node scripts/icons.mjs` after changing the logo.

To update the public site, build it and put the contents of `dist/` on the `gh-pages` branch.

To add a deck, add a JSON file and list it in `src/content/index.ts`.

## Content rules

Each religious learning point needs a source someone has opened and read. Drafts go to `content/review/` first, and a teacher approves them card by card.

## Licences

Lettering is Baloo Bhaijaan 2 (SIL Open Font License 1.1). Drawings and sounds were made for this game.
