# Angry Potato

A 2.5D browser brawler built by Stratos, Dimitris and Christos. Chase a stolen swim ring through ten painted stages, dodge axe-wielding carrots, and take on a boss at the end of each stage. For a survival run, try the Endless Colosseum. The game uses TypeScript, Three.js and Vite. Progress is saved in your browser's local storage.

![Angry Potato title artwork](public/art/menu/title-scene.jpg)

## Run locally

You need **Node.js 24**, **npm**, and a browser with WebGL 2 support. The artwork, music and sound effects are included; playing and building the game require no API keys or Cloudflare account.

```sh
git clone https://github.com/eeVoskos/angry-potato.git
cd angry-potato
npm ci
npm run dev
```

Open the address Vite prints (normally `http://localhost:5173`).

**Controls:** Move with WASD or the arrow keys, use **J** for a light attack and **K** for a heavy attack. **Space** jumps, **L** blocks, **Shift** dodges, and **E** triggers Potato Explosion when anger is full. Gamepads and touch controls are also supported. Gamepad bindings are under **Options → Controls**.

## Test and build

```sh
npm test
npm run build
npm run preview
```

`npm run build` type-checks the game and produces a static site in `dist/`. Open the preview URL (normally `http://localhost:4173`) to play the production build. You can serve the same directory from a static web host.

## Deploy to Cloudflare Workers

`wrangler.jsonc` defines **angry-potato** as a static-assets Worker. Vite builds the game into `dist/`, including the artwork and audio checked into `public/`. No game server, database, or ElevenLabs key is needed for the build or at runtime.

To preview what the Worker will serve:

```sh
npm run build
npx wrangler dev
```

To publish from a checkout, authenticate Wrangler to your personal Cloudflare account, verify it with `npx wrangler whoami`, then run `npm run deploy`. This rebuilds the game before uploading `dist/`.

Alternatively, connect this repository under **Workers & Pages** with these Workers Builds settings:

| Setting | Value |
| --- | --- |
| Worker name | `angry-potato` |
| Production branch | `main` |
| Root directory | Repository root |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

## Working on the audio

Stage melodies and boss arrangements are defined in [`scripts/compose-stages.py`](scripts/compose-stages.py). To render them, run `npm run generate-stage-music` on macOS with Python 3, `clang++` and FFmpeg installed.

The optional `generate-audio` and `generate-fighter-sounds` npm scripts use ElevenLabs and FFmpeg. For these tools only, set `ELEVENLABS_API_KEY` in a local `.env.local` file. They skip existing recordings by default; generating missing recordings uses your ElevenLabs credits.

## Credits

| Name | Role |
| --- | --- |
| Stratos | Producer & Creative Director |
| Dimitris | Art Director & Game Designer |
| Christos | Playtester |

## License and assets

**Code and documentation:** [MIT](LICENSE), including the stage score definitions in `scripts/compose-stages.py`.

**Game media:** The artwork in `public/art/`, sound effects and character vocals in `public/audio/sfx/`, and stage and boss recordings in `public/audio/music/stages/` are licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/). You may share and adapt them, including commercially. Credit the contributors, link the license, and indicate any changes. The [media license notice](public/MEDIA-LICENSE.txt) ships with the game.

Suggested credit: **“Angry Potato” media by [Angry Potato contributors](https://github.com/eeVoskos/angry-potato), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** If you adapt an asset, add a description such as “cropped and recolored.”

**Three music exceptions:** In `public/audio/music/`, `menu_theme.mp3`, `victory_fanfare.mp3`, and `game_over.mp3` were generated with ElevenLabs Music. They are included as in-game cues and are not offered under MIT or CC BY. See the [ElevenLabs Music Terms, §4.2](https://elevenlabs.io/music-terms) regarding music libraries. The stage and boss themes are separate, locally rendered recordings and are covered by CC BY above.

The illustrations include artwork made with Google AI. Sound effects and wordless vocals were created in collaboration with ElevenLabs. Third-party dependencies and fonts retain their own licenses; see the [third-party notice](public/THIRD-PARTY-NOTICES.txt).
