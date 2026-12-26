# Contributing to Spotti

Bug reports, ideas and code are welcome.

## Getting started

```sh
npm install
npm run dev        # the game, reloading as you edit
npm run server     # beside it, for online sessions
npm test           # quick tests in Node
npm run test:e2e   # the built game in a browser; first time: npx playwright install chromium
npm run format     # Prettier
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
