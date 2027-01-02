# Spotti

**Spotti is a free, open source 3D skateboarding game for the browser**.

**Play: https://jiidu.github.io/spotti/**

More games by me: [Jiidu's Workshop](https://jiidu.github.io/workshop/#games).

One spot floats in a pale void: a runway, ten stairs and a handrail. You drop in at the top, try a trick, and land it or bail. Either way you are back at the top a moment later for another go.

![A kickflip off the top of the stairs](docs/kickflip.jpg)

- **Tricks from skating, not from a menu.** Ollies, flips, spins and grabs combine freely, and a slide is a boardslide, lipslide, noseslide or tailslide by how and where the board lands on the rail.
- **Your own skater and board.** Clothes, deck, graphic, trucks and wheels. The parts change how the board rides a little.
- **Replays.** Every attempt is recorded. Scrub it, slow it down, cut between camera angles, and save it as a replay or a video.
- **Alone, with bots or together.** Bots skate the same spot under the same physics as you: they take turns, land, bail, come and go. Online there is room for eight skaters; see [Multiplayer](#multiplayer) for its state.
- **English and Finnish.**

| The skater                               | The replay                                              |
| ---------------------------------------- | ------------------------------------------------------- |
| ![Choosing the clothes](docs/skater.jpg) | ![The replay editor with its timeline](docs/replay.jpg) |

## Playing

Play at https://jiidu.github.io/spotti/ with a browser that has WebGL 2, and a keyboard. Skating alone and with bots works there; multiplayer needs a server, which that address does not have.

To run the game on your own computer, multiplayer included, you need [Node.js](https://nodejs.org/) 22.12 or newer:

```sh
git clone https://github.com/jiidu/spotti.git
cd spotti
npm install
npm run build
npm start
```

Then open http://localhost:8787.

## Controls

| Key         | On the ground           | In the air              | On the rail           |
| ----------- | ----------------------- | ----------------------- | --------------------- |
| W           | Push                    | Land in a nosegrind     |                       |
| S           | Powerslide              | Land in a 5-0           |                       |
| A / D       | Steer                   | Spin                    | Balance               |
| Space       | Hold and release: ollie |                         | Hold and release: pop |
| ← / →       |                         | Kickflip / heelflip     |                       |
| ↓ / ↑       |                         | Pop shove-it / 360 flip |                       |
| Shift       |                         | Hold to grab the board  |                       |
| V / R / Esc | Replay / restart / menu |                         |                       |
| M           | Sound on or off         |                         |                       |

**Flips.** Two arrows together make a combined flip: ← ↓ is a varial kickflip, → ↓ a varial heelflip, ← ↑ a hardflip and → ↑ a laser flip. Hold an arrow and the board goes round again.

**The rail.** Line up with it and jump early, with a few metres left to the stairs. A straight board goes into a 50-50. A short press of A or D in the air leaves the board across the rail for a slide:

- On top of the rail, turning towards the side the rail was on is a boardslide, and turning away from it a lipslide.
- Coming down beside the rail, the end that lands on it makes a noseslide or a tailslide.

**Landing.** Let go of Shift before landing, or the landing is sketchy. After landing at the bottom there is time for one more trick or a powerslide. Bailing the extra trick does not take away what was already landed.

**Replays.** Space plays and pauses, ← and → step one frame, and the number keys choose the camera.

## Multiplayer

The multiplayer server is part of this repository: `npm start` serves both the game and the online sessions, on one port. One player opens a spot and sends the invitation link or the code to the others.

**It has not been tested with real players over the internet yet.** It has been tested on one computer: with browsers over a slow and uneven connection, and with 320 simulated players in 40 full spots at once. Expect rough edges, and please report them. There will probably be a public server at some point; until then someone has to run one.

- The port is 8787, or what the `PORT` environment variable says.
- For the internet, put the server behind a proxy that gives it HTTPS and passes WebSocket connections at `/ws`.
- The game can also be served as plain files and the server run elsewhere: `VITE_SERVER_URL=wss://example.org/ws npm run build`. Without any server everything but multiplayer works.
- Give the public address when building, `SITE_URL=https://example.org/ npm run build`, so that search engines and link previews get the right addresses and a sitemap.
- Every browser simulates its own skater. The server checks the messages and passes them on, so it needs little power, but it does not verify that a trick was really landed.

## How it is built

Plain JavaScript with [Three.js](https://threejs.org/) for drawing, [ws](https://github.com/websockets/ws) for the server and [Vite](https://vite.dev/) for building. The models, textures and sounds are all made in code.

- `src/sim`: the skating itself: movement, tricks, the pose of the body and the ragdoll. It runs in fixed steps and does not touch the page, so it is tested in Node.
- `src/shared`: used by both the browser and the server: gear, the packed frame format and the protocol.
- `src/replay`: recording, the edit (camera cuts and slow motion), playback, saving and video export.
- `src/view`: the 3D models and cameras. A skater is always drawn from a frame, whether it comes from the simulation, a replay or the network.
- `src/net`, `server`: online sessions. `src/net/botRoom.js` stands in for the server when skating with bots, whose decisions are in `src/sim/bot.js`.
- `src/ui`, `src/app.js`: the screens, the texts (`src/ui/languages`) and what ties everything together.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and tests. The tests run in Chromium; other browsers have not been tried yet.

## Version

The version is in `package.json` and is shown at the bottom of the menu. It goes up with every change that players can notice.

## Contributing

Ideas, code and media are all welcome! I make my projects in the hope that others will enjoy them and find them useful too, so feel free to join in. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## License

Spotti is open source: Copyright (C) 2026 [JP Hakoluoto](https://github.com/jiidu), released under the GNU General Public License version 3 (GPL-3.0-only), with additional terms under section 7 of the license. See [LICENSE](LICENSE) for the license text and [ADDITIONAL-TERMS.txt](ADDITIONAL-TERMS.txt) for the additional terms.

In short, if you share a copy or a modified version:

- keep the notice **"Based on Spotti by JP Hakoluoto."** with a link to the original project, https://github.com/jiidu/spotti, in the source, in the README or credits, and in the game where players can see it;
- mark a modified version clearly as different from the original, and do not name it Spotti;
- share its source code under the same license.

LICENSE and ADDITIONAL-TERMS.txt are the binding text; this summary is not. The libraries keep their own licenses, which the build collects into `third-party-licenses.md`.
