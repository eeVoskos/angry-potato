# Angry Potato — Spawn port brief

**Listing title:** Angry Potato

**Listing copy:** A comic arcade brawler where the food fights back. Follow the stolen swim ring through Waterpark, chase Mama Potato's trail through Meat Hunt, and team up to survive the Endless Colosseum.

## Savi prompt

> Use the attached Angry Potato source as the reference for a native Spawn game. Keep the 2.5D side view and movement between fighting lanes. Start with Carrot Patch as a playable slice: fixed story painting and distant parallax, Viking axe throwers, weapon-and-shield guards, bare-handed bruisers, the Chieftain's lodged axe and second-phase clap, the shared red ketchup bottle, and the familiar health, stamina and anger HUD. Reuse the shipped fighter cels, painted stages and cleared media. Preserve trigger, hit and recovery timing from the source. Keep Potato's red headband, flat ink faces, and the visible grip through a strike. Do not replace combat rules with Spawn defaults.
>
> For online co-op, each joined player controls one fighter, with shared encounters, independent health and a revive. One party clearing a stage advances that room after the boss knockout; progress persists for players who took part. A player leaving frees their slot without ending a run for the others. Validate that slice in a shared room before extending it to the other Waterpark stops, all eight Meat Hunt stages and Endless. Preserve the existing stage-specific bosses, clues and films. Publish after review from the creator's Spawn account.

## Where to start

| Area | Source |
| --- | --- |
| First Waterpark encounter and progression | `src/data/carrotRaid.ts`, `src/data/levels.ts`, `src/game/gameEngine.ts` |
| Attack timing and enemy equipment | `src/game/mobCombat.ts`, `src/game/bossFight.ts`, `src/data/veggieRoles.ts`, `src/data/enemyEquipment.ts` |
| Meat Hunt encounter catalog | `src/meat/level-catalog.json`, `src/meat/kitchenCrews.ts`, `src/meat/kitchenMoves.ts` |
| Fighters, painted stages and HUD | `public/art/fighters/`, `public/art/stages/`, `src/art/comicArt.ts`, `src/ui/fightHud.ts` |
| Controls, saves and co-op | `src/input/`, `src/storage/saveManager.ts`, `src/game/ketchupDrops.ts` |

Use a **3D starter** and a scripted side camera for the two-axis arena and upright cutouts. Map locally sampled inputs to Spawn input actions, and run shared progression and damage in the simulation. The audience for the port can include online players; the shipped desktop build is local co-op.

The kit's `ASSETS.md` records each shipped asset and its expected content-addressed name; replace those names with actual returned URLs after upload. Read `public/MEDIA-LICENSE.txt` and `public/THIRD-PARTY-NOTICES.txt` before placing media on a public CDN. Restricted recordings are identified in the index. Steam assets and the cover reference are separate from the game source.
