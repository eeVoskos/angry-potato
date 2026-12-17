# Angry Potato

A 2.5D browser brawler built by Stratos, Dimitris and Christos. In **Story**, chase a stolen swim ring through ten painted stages in **Waterpark Trail**, then follow Mama Potato’s checkered napkins into **Meat Hunt**. **Endless Colosseum** is the separate survival mode. The game uses TypeScript, Three.js and Vite. Story progress is saved in your browser's local storage.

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

**Keyboard controls across the game:** Move with WASD or the arrow keys. **J/Z** is light attack, **K/X** is heavy, **Space/I** jumps, **L** blocks, **Shift/C** rolls, and **Esc/P** pauses. **E/Q/U/Enter** triggers Potato Explosion when the anger flames are full. Gamepads and touch controls are also supported.

**Healing in every area:** Defeated regular enemies can drop a red ketchup bottle. Walk over it to recover up to **35 HP**. A full-health fighter leaves it for someone who needs it; in co-op, only the player who picks it up is healed.

## Play Story together

Choose **Story → area → stage**. Both Waterpark Trail and Meat Hunt support one to four fighters. The controller or keyboard choosing the stage gets P1; tapping the stage gives P1 to keyboard/touch. Other pads join with **Start** or the **bottom face button**. If a pad took P1, press **Enter** to add the keyboard.

In your strip, use the stick or arrows to browse, then confirm three times: **pick a fighter → equip a weapon → ready**. Choose Angry Potato, Sweet Potato, Cousin Fries or Baby Crisp; matching heroes keep their number and color. While someone else is choosing, Back from Ready reopens your weapon; Back again reopens your fighter. The last Ready starts the stage. Waterpark uses the household’s unlocked weapons; Meat Hunt also lends everyone a Slugger Bat.

Meat Hunt’s eight-stage rescue:

1. **Poolside BBQ Ambush.** Giant Steak snatches Mama at the Waterpark cookout. Follow her checkered napkins from the splash pad to the side gate. Crispy Chicken Legs kick as they hop; Colonel Drumstick marks his landing spot before he slams down. Step aside, then hit him while he’s dazed.
2. **Sizzling Sausage Alley.** Swing the loaner Slugger Bat through a sausage to bowl over the pack. At the loading dock, get out of Baron Bratwurst’s rolling lane, then hit him when he stops. His crew scatters and the dock key is yours.
3. **Greasy Griddle Diner.** Follow Mama’s order ticket through the breakfast rush. Get behind Chef Short Stack’s spatula, then dodge his flip.
4. **Drive-Thru Burger Pit.** Fight through the car queue to the soup lift. Step across Double Decker’s trolley lane before he rolls through.
5. **Bubbling Stew Cellar.** Peppercorn Meatballs bounce between the copper kettles. Lady Ladle paints a splash under your feet, then stirs in a circle around herself.
6. **Smokehouse Express.** Work forward from the brake van through five cars. Conductor Kielbasa whistles before each charge.
7. **Freezer Loading Dock.** Follow the frozen napkins to the dispatch ramp. Cross Slalom Hock’s skate tracks and punish the end of his spin.
8. **Charcoal Volcano Steakhouse.** Beat Giant Steak at the serving pass and open Mama’s takeaway box. The whole party comes home to the cookout.

**Continue** carries the party’s heroes and weapons straight into the next stage. The level map highlights the first stage you haven’t cleared and lets you replay any stop. Back from the workshop keeps everyone’s choices while you change stages.

| Action | Controller | Keyboard |
| --- | --- | --- |
| Move | Left stick or D-pad | WASD or arrows |
| Light / heavy swing | Left / right face button | J or Z / K or X |
| Jump / dodge | Bottom face button / left bumper | Space or I / Shift or C |
| Block / revive | Hold right bumper / hold top face button | Hold L / hold F |
| Potato Explosion | Right trigger | E, Q, U or Enter |
| Pause | Start | Esc or P |

Hold revive beside a downed partner for **1.5 seconds**. Between fights, move right together. In Meat Hunt, another controller can also press Start during travel to join. If a pad disconnects, reconnect and press Start to reclaim its number, or return to the workshop to change the party. Meat Hunt also offers a checkpoint retry with the remaining party.

The [game design document](DESIGN.md) is the shared reference for gameplay, story, levels, art, audio, UX and open decisions. See [What carries forward from Waterpark](docs/waterpark-decisions.md) for playtest history and [Authoring Meat Hunt levels](docs/meat-levels.md) to add an encounter or stage.

## Test and build

```sh
npm test
npm run build
npm run preview
```

`npm run build` validates the level catalog, type-checks the game and produces a static site in `dist/`. Open the preview URL (normally `http://localhost:4173`) to play the production build. You can serve the same directory from a static web host.

### Playtest versions

The title screen shows the build ID in the lower-right corner. Desktop ZIPs and DMGs carry the same ID in their filenames. Include it when sharing playtest feedback, and look it up in the [changelog](CHANGELOG.md).

For a new playtest snapshot, run `npm version "0.1.0-$(date -u +%Y%m%dT%H%M%SZ)" --no-git-tag-version`, then move the relevant **Unreleased** notes under the new ID in `CHANGELOG.md`. The npm version keeps the patch digit for SemVer; the game displays `v0.1-YYYYMMDDTHHMMSSZ`. Stamp once before building the web and desktop copies you want to compare.

## Desktop playtests

**Windows x64:** Copy `release/Windows-x64/Angry-Potato-<build-id>-Windows-x64.zip` to the PC, choose **Extract All**, and launch **Angry Potato.exe** from the extracted `Angry Potato` folder. Keep the executable and its neighboring files together. The app saves in `%APPDATA%\Angry Potato\`; moving the game folder or replacing it with a newer build preserves progress.

**macOS:** Open **Angry Potato.app** from `release/macOS-arm64/` (or `macOS-x64/` on Intel), or drag the app from the DMG to Applications. Desktop saves live in `~/Library/Application Support/Angry Potato/`. The app is ad-hoc signed for local testing, not notarized.

Both packages work offline without a server, Node installation, or API key. Desktop saves are separate from browser saves. **Exit to Desktop** on the title screen asks for confirmation with **Cancel** selected.

See [storefront release notes](docs/release.md) for the Steam upload kit and the source handoff for a Spawn port.

**Options → Video → Fullscreen** switches display mode. Windows and macOS start fullscreen on first launch and remember your choice. The web game starts in its tab; enable fullscreen from Video or use the same switch to leave it.

**Build from this Mac:** With the web build prerequisites and Python 3.9+, use `npm run desktop:mac` or `npm run desktop:win`. The packager verifies a pinned official Electron ZIP before assembly. After `npm run build`, you can also run `python3 scripts/package-desktop.py macos --arch x64` for Intel or `python3 scripts/package-desktop.py windows` for the portable Windows ZIP. `--runtime-zip PATH` reuses a downloaded runtime of the pinned version.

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

Stage melodies, boss arrangements and the Poolside kidnapping score are defined in [`scripts/compose-stages.py`](scripts/compose-stages.py). Run `npm run generate-stage-music` to render the stage loops, or add `-- --film-only` for just the eight-second opening. Rendering uses macOS, Python 3, `clang++` and FFmpeg.

The optional `generate-audio` and `generate-fighter-sounds` npm scripts use ElevenLabs and FFmpeg. For these tools only, set `ELEVENLABS_API_KEY` in a local `.env.local` file. They skip existing recordings by default; generating missing recordings uses your ElevenLabs credits. With `npm run generate-fighter-sounds --`, pass `--film-only` for Steak and Mama, `--poolside-only` for the cookout fighters, or `--meat-only` for Sausage Alley.

## Credits

| Name | Role |
| --- | --- |
| Stratos | Producer & Creative Director |
| Dimitris | Art Director & Game Designer |
| Christos | Playtester |

## License and assets

**Code and documentation:** [MIT](LICENSE), including the stage score definitions in `scripts/compose-stages.py`.

**Game media:** See the [shipped media license notice](public/MEDIA-LICENSE.txt) for the paths licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/) and the recordings excluded from that grant. Where CC BY applies, credit the contributors, link the license, and indicate any changes.

Suggested credit: **“Angry Potato” media by [Angry Potato contributors](https://github.com/eeVoskos/angry-potato), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** If you adapt an asset, add a description such as “cropped and recolored.”

The illustrations and waterslide film include media made with Google AI. The game includes music, sound effects and wordless vocals produced with ElevenLabs. Third-party dependencies and fonts retain their own licenses; see the [third-party notice](public/THIRD-PARTY-NOTICES.txt).
