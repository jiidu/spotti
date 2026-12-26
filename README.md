# Spotti

By JP Hakoluoto.

A 3D skateboarding game for the browser. Make your own skater and board, drop in at the top of the spot and try a trick down the stairs or on the handrail. Land it or bail; either way the next attempt starts from the top by itself. Skate alone or with up to eight friends on the same spot, and watch, edit and save replays of every attempt.

The game is in English and Finnish; the language is chosen in the menu. The texts are in `src/ui/languages`.

## Running it

```
npm install
npm run build
npm start          # http://localhost:8787, the port can be changed with PORT
```

For development, run `npm run dev` for the game and `npm run server` beside it for online sessions.

`npm start` serves both the game and the online sessions. If the game is hosted somewhere that only serves files, build it with the address of a separate game server: `VITE_SERVER_URL=wss://example.org/ws npm run build`. Everything except online sessions works without a server.

## Controls

| Key         | On the ground           | In the air                 | On the rail           |
| ----------- | ----------------------- | -------------------------- | --------------------- |
| W / S       | Push / powerslide       | Hold for a nosegrind / 5-0 |                       |
| A / D       | Steer                   | Spin                       | Balance               |
| Space       | Hold and release: ollie |                            | Hold and release: pop |
| ← / →       |                         | Kickflip / heelflip        |                       |
| ↓ / ↑       |                         | Pop shove-it / 360 flip    |                       |
| Shift       |                         | Hold to grab the board     |                       |
| V / R / Esc | Replay / restart / menu |                            |                       |

Two arrows together make a combined flip (← ↓ is a varial kickflip), and holding an arrow makes the board turn again. A powerslide turns the board across and brakes hard; A or D held at the start chooses the direction. It works after the landing too.

After landing at the bottom there is time for one more trick; bailing it does not take away what was already landed.

Line up with the rail and jump: the skater goes into a 50-50. A short press of A or D in the air leaves the board across the rail for a slide. How it lands decides which one: on top of the rail, turning towards the side the rail was on is a boardslide and turning away a lipslide; coming down beside the rail, it is a noseslide or a tailslide by the end that lands on it. Let go of Shift before landing, or the landing is sketchy.

In a replay Space plays and pauses, ← and → step one frame, and the number keys choose the camera.

## How it is built

- `src/sim`: the skating itself: movement, tricks, the pose of the body and the ragdoll. It runs in fixed steps and does not touch the page, so it is tested in Node.
- `src/shared`: used by both the browser and the server: gear, the packed frame format and the protocol.
- `src/replay`: recording, the edit (camera cuts and slow motion), playback, saving and video export.
- `src/view`: the 3D models and cameras. A skater is always drawn from a frame, whether it comes from the simulation, a replay or the network.
- `src/net`, `server`: online sessions. Every browser simulates its own skater, and the server checks and passes on the messages.
- `src/ui`, `src/app.js`: the screens and what ties everything together.

## Tests

```
npm test             # simulation, replays, gear and server
npm run test:e2e     # the built game in a browser (Playwright)
npm run format
```

## Version

The version is in `package.json` and is shown at the bottom of the menu. Every change that players notice raises it: `npm version patch --no-git-tag-version` goes from 0.2.0 to 0.2.1.
