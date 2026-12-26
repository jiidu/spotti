# Spotti

A 3D skateboarding game for the browser. Make your own skater and board, drop in at the top of the spot and try a trick down the stairs or on the handrail. Land it or bail; either way the next attempt starts from the top by itself. Skate alone or with up to eight friends on the same spot, and watch, edit and save replays of every attempt.

The game's texts are in Finnish.

## Running it

```
npm install
npm run build
npm start          # http://localhost:8787, the port can be changed with PORT
```

For development, run `npm run dev` for the game and `npm run server` beside it for online sessions.

`npm start` serves both the game and the online sessions. If the game is hosted somewhere that only serves files, build it with the address of a separate game server: `VITE_SERVER_URL=wss://example.org/ws npm run build`. Everything except online sessions works without a server.

## Controls

| Key         | On the ground           | In the air                       | On the rail           |
| ----------- | ----------------------- | -------------------------------- | --------------------- |
| W / S       | Push / brake            | Hold for a nose / tail grind     |                       |
| A / D       | Steer                   | Spin                             | Balance               |
| Space       | Hold and release: ollie |                                  | Hold and release: pop |
| ← / →       |                         | Kickflip / heelflip              |                       |
| ↓ / ↑       |                         | Pop shove-it / 360 flip          |                       |
| E / Q       |                         | Hold for a boardslide / lipslide |                       |
| V / R / Esc | Replay / restart / menu |                                  |                       |

Two arrows together make a combined flip (← ↓ is a varial kickflip), and holding an arrow makes the board turn again. After landing at the bottom there is time for one more trick; bailing it does not take away what was already landed.

Let go of E or Q before landing, or the board lands sideways. Without E or Q a skater lined up with the rail goes into a 50-50.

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
