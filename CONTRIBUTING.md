# Contributing to Spotti

Thanks for your interest! I make my projects in the hope that others will enjoy them and find them useful too, so contributions of all kinds are welcome and encouraged:

- **Ideas and feedback:** open an issue to suggest a feature, report a bug or tell me how you use the project.
- **Development:** fixes, new features, tests, translations and documentation. For larger changes, open an issue first so we can agree on the direction.
- **Media:** graphics, photos, music, sounds and videos. Only share work you made yourself or have the right to share, and mention its source and license.

Small contributions matter too, and you don't need to be an expert. If you're unsure about something, just ask.

## Getting started

```sh
npm install
npm run dev        # the game, reloading as you edit
npm run server     # beside it, for online sessions
npm test           # quick tests in Node
npm run test:e2e   # the built game in a browser; first time: npx playwright install chromium
npm run format     # Prettier
npm run lint       # ESLint: unused and misspelt names and other mistakes
```

## Guidelines

- `src/sim` stays free of the page, the network and drawing, so that it can be tested in Node. How it is divided is told in the [README](README.md#how-it-is-built).
- Write tests for new logic. Describe in the pull request what was tested and what was not.
- Code, comments and commit messages are in English. Texts of the game go to every file in `src/ui/languages`; a test tells if one is missing.
- Names over numbers: give a constant a name and say where its value comes from.
- Replays are saved by players. Add new surfaces and events to the end of their lists, and keep old replay files working.
- Raise the version with `npm version patch --no-git-tag-version` when players can notice the change.

## Branches

Work goes to `dev` through a pull request, and `dev` goes to `main` through another. Every push to `main` tests, builds and publishes the game to GitHub Pages (`.github/workflows/pages.yml`). Open pull requests from forks against `dev`.

## License of contributions

Spotti is licensed under the GNU GPL version 3 with the additional terms in [ADDITIONAL-TERMS.txt](ADDITIONAL-TERMS.txt). By sending a contribution you agree that it is released under the same terms.
