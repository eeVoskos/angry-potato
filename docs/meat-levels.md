# Authoring Meat Hunt levels

For the current game design and route summaries, start with [the game design document](../DESIGN.md). For the history of shared fighter art, animation, power readiness, knockouts and camera behavior, see [the Waterpark decision record](waterpark-decisions.md).

## Rebuild pilot

Keep the eight routes, encounter stops, return-to-map progress, napkin trail, and Mama’s reunion. Keep Sausage Alley’s loaner bat, bowling and stampede. Use the shared gamepad rebindings, four co-op seats, ketchup, and revive rules. A boss KO still ends the encounter even if escorts are on their feet.

The local crew should teach the same kind of warning or movement that its boss asks the player to read. Use a distinct ranged silhouette and implement, readable guard shield, and larger bruiser shape. Add pressure through shorter repositioning and a new decision at each arena, with a visible counter opening. Every fight must work solo with an unlocked weapon; bowling is a bonus route to Baron’s opening.

| Stage | Crew lesson | Boss counter | Music and cues |
| --- | --- | --- | --- |
| Poolside BBQ Ambush | Corn marks and a bruiser’s committed landing teach timing. | Colonel’s stick taps lead into a heavy downbeat. Dodge the splash and hit on his flourish. | Steel pan and trombone; dry taps and a bass-drum hit. |
| Sausage Alley | Bring the bat through the pickle crossing and pure sausage stampede. | Bait Baron into a marked bumper or bowl a roller into him. The later bank visibly commits to both legs. | Dockside brass; hoop rattle, spring strike and distinct fork swipe. |
| Greasy Griddle Diner | Watch the narrow fry volley and step through the lane it just cleared. | Follow the clear side of Short Stack’s falling plate tower. | Jump blues; bell, plate crash and griddle slap. |
| Drive-Thru Burger Pit | Read the queue guard's jack and the stacker's drop. | Hit Double Decker’s bottom half while the top patty is airborne. | Go-go funk; wheel click and a soft spring pop. |
| Bubbling Stew Cellar | Use the gaps around peppercorns and the tumbler’s mark. | Follow the gap behind Lady Ladle's sweep, then close in when her spoon sticks. | Bassoon and pizzicato spy jazz; copper scrape and a sticky ladle catch. |
| Smokehouse Express | Step across marked lanes and let the running boards clear. | Read the switch, avoid the steam lane, then catch the Conductor at the dry edge. | Railroad guitar boogie; a switch click and short steam release. |
| Freezer Loading Dock | Read the ice marks before chasing skaters. | Hock’s drawn skate trace cracks after the run. Leave it, then hit at the brake. | Breakbeat and electric piano; skate scratch and a dry ice snap. |
| Charcoal Volcano Steakhouse | Leave the grill cut, then approach from the flank. | Cross the first cooled cut and get behind Giant Steak while he pulls the fork free. | Flamenco guitar and low brass; iron drag and a fork catch. |

Keep one continuous wall-to-floor plate per stage, with the original proportions of the scenery. Sand, stone, tile and deck surfaces must stay under the rear-most boots across the entire pan. Preserve the market canopy, pickle jar, oven and wheel, dock crane, painted cobbles, and the Express’s carriage openings through which the distant hills drift. Test with the scene in motion and arena warnings on.

The encounter and score revisions are playtest changes. Compare solo and co-op at normal difficulty, watch the opening after each boss sequence, and verify that a KO stops the cues and damage at the same point.

Edit [`src/meat/level-catalog.json`](../src/meat/level-catalog.json). Its `levels` array is the stage order. The browser statically imports this file at build time; the CLI reads it from disk. Both use the same validator. The story map groups `PUBLISHED_LEVELS` by `area` after Waterpark Trail. Within each chapter, the first uncleared published stage is selected by default, and a victory leads to the next published stage when available.

From the repository root with Node 24:

```sh
npm run level:new -- --area meat-hunt --id cold-store --after sausage-alley
npm run levels:check
node --test tests/meat-levels.test.mjs
```

`level:new` inserts a **draft** immediately after the named stage in the same area. Without `--after`, it appends to that area, or starts a new area at the end of the catalog. IDs are lowercase slugs and must be unique across areas, including drafts. Set the stage name, intro and exit, and replace the example fights and landmark text. Change `status` to `"published"` when ready. The checker validates scripts in both states and refuses published text containing `TODO`, `TBD` or `PLACEHOLDER`.

## Writing a fight

```json
{
  "id": "sausage-stampede",
  "landmark": "Casing Works · Sausage Stampede",
  "stop": 2540,
  "enemies": [30, 35, 40, 45],
  "roster": ["sausage"]
}
```

- `stop` is the **right edge** of a 960-unit camera shot, in absolute world X units. Start at 960. Move each later stop forward by 650–950 units.
- `enemies` lists regular appearances for **1, 2, 3, 4 players** in that order. Each number is a whole number from 1 to 45 and cannot decrease as seats are added. `roster` is a spawn rotation using regular fighters from [`REGULAR_NAMES`](../src/meat/contracts.ts). A regular encounter can set `followUp: { enemies, roster }`. Those counts are included in the encounter’s total and must leave a positive, nondecreasing opening count. The follow-up starts in the same shot after the last opening KO finishes.
- The final encounter has one boss from [`BOSS_NAMES`](../src/meat/contracts.ts). The regular count is the number of escorts available while the boss is alive. The boss knockout wins the stage, even if some escorts never entered or are still on their feet. Earlier encounters require clearing the lane and moving on as a party.
- Healing is automatic for every area. A defeated regular can drop the same red ketchup bottle as in Waterpark and Endless; no encounter flag or prop is needed. Older catalogs may contain a boolean `cooler` field; it is ignored. Encounter IDs must be unique within the stage.
- The catalog supports exactly the fields used above and in the shipped stages. Unknown fields fail validation. The checker explicitly diagnoses a `puzzle` with `mandatory: true` and no `soloFallback`; supplying a fallback does not enable custom puzzles. An `assets` array of public paths (e.g. `["/art/dock.jpg"]`) is checked for missing files and rejected even when the files exist. Extend the runtime contract and validator when adding an authoring feature.

## Poolside BBQ Ambush

At the cookout, Giant Steak scoops Mama into a takeaway box. Mama looks back and lets go of her checkered napkin for the selected hero to follow. A short instrumental score, Steak’s growl and Mama’s wordless scream accompany the opening. Skipping goes straight to the stage music and fight; retrying a checkpoint stays in combat. Winning at the side gate saves `poolside-bbq-ambush` and leads the same heroes and weapons into Sausage Alley. Older `sausage-alley` clears still count.

| Stop | Right edge | Regulars (1/2/3/4 players) |
| --- | ---: | --- |
| Poolside Cookout | 960 | 6 / 7 / 8 / 9 |
| Splash Pad | 1680 | 18 / 21 / 24 / 27 |
| Grill Line | 2480 | 26 / 30 / 34 / 38 |
| Side Gate | 3280 | 10 / 13 / 16 / 19 |

Drumstick Cadets mark a spot to lob corn at. Picnic-Tray Guards arrive at the splash pad; the grill line adds Big Wing Bruisers to a mixed crowd. Colonel Drumstick follows his marked Drumroll Slam with a straight Marching Kick and a close Snare Turn, with an opening after each. His lethal hit stops reinforcement and damage; the party wins at the end of his KO. Shared heroes, threat caps, healing drops and revival rules carry over.

The opener has **50 / 58 / 66 / 74** guaranteed regulars before the gate. Cadets have 66 HP, guards 110 HP and bruisers 148 HP. Colonel has 400 / 580 / 700 / 800 HP. In the coarse solo simulation with seeded ketchup, 250 ms decisions cleared in about 85 seconds and 500 ms decisions cleared in about 127 seconds. These are initial tuning values, pending a family playtest.

## Sizzling Sausage Alley

Giant Steak has packed Mama in a takeaway box to serve as a side dish. The party borrows bats at her stall and follows her checkered napkins through the stampede to Baron Bratwurst’s loading dock. Target play time is **2–3 minutes**; it is a pacing target, not a timer.

| Stop | Right edge | Regulars (1/2/3/4 players) |
| --- | ---: | --- |
| Mama’s Stall · rollers | 960 | 8 / 10 / 11 / 12 |
| Pickle Crate Crossing · guards and little pork chops | 1680 | 22 / 28 / 33 / 36 |
| Casing Works · pure stampede, then mixed bruiser wave | 2540 | 32 / 38 / 42 / 45 |
| Loading Dock · optional escorts | 3360 | 13 / 17 / 20 / 23 |

Pilot regular budget: **75 / 93 / 106 / 116**, plus Baron. The first three stops guarantee **62 / 76 / 86 / 93** regulars. The stampede feeds new sausages into open spaces, then starts the second wave (**6 / 7 / 8 / 9**, included above) after all those rolls and falls finish. The camera holds at Casing Works through both waves.

| Checkpoint budget | Solo | 2 players | 3 players | 4 players |
| --- | ---: | ---: | ---: | ---: |
| Peak crowd at Pickle Crate Crossing | 6 | 8 | 10 | 12 |
| Peak crowd in the stampede | 14 | 18 | 22 | 26 |
| Simultaneous regular attacks, including windups | 2 | 2 | 3 | 3 |
| Dock fighters at once, including Baron | 3 | 4 | 5 | 6 |
| Sausage HP | 86 | 86 | 86 | 86 |
| Pickle-shield burger HP | 100 | 100 | 100 | 100 |
| Little pork chop HP | 82 | 82 | 82 | 82 |
| Double-Stack Bruiser HP | 190 | 190 | 190 | 190 |
| Baron HP | 525 | 760 | 920 | 1050 |
| Shared revives | 0 | 1 | 2 | 2 |

Regulars have the same HP in solo and co-op; more players bring more enemies and a tougher Baron. Pirate-style dress-up carries over as food-market equipment: the burger puts a pickle shield forward while walking; the chop’s spoon throws a pea at a fixed spot, then it tries another lane. The bruiser’s two hands sweep wide after a marked wind-up. Up to one escort can attack during Baron’s committed moves. He alternates barrel runs and a serving-fork swipe; a crash gives a longer opening than a swipe. A 1.5-second revive restores 35% health and gives two seconds of protection. Joining during travel changes the budget at the next fight; retrying after a disconnect recalculates it for the remaining seats.

Regular KOs use [the shared ketchup rule](../src/game/ketchupDrops.ts): a 5% drop chance, rising to 11% below 80% HP and 25% below 55% HP. For a party, use the lowest health ratio among standing heroes. The bottle stays for up to 14 seconds; the nearest wounded fighter in reach gets up to 35 HP. Crossing a checkpoint alone does not heal anyone.

Potato starts with Waterpark’s 120 HP (42 HP on revive). Each seat carries its workshop weapon through fights and checkpoint retries; an unassigned seat gets the loaner Slugger Bat. All five weapons use their Waterpark damage, swing speeds and light combos. The sword lunges through a line, the axe spins through enemies on both sides, and the hammer sends out a wider quake. A heavy mace or hammer briefly dazes a chasing boss; neither interrupts a committed charge or slam. Only the bat can launch a sausage. Its playtested sweep, shove and bowling damage are unchanged.

Each fighter can bank two heavies, keep jabbing during recharge, and roll to interrupt a swing. A sweep hits each opponent in reach once. Holding the shield from either direction takes nonlethal chip health without spending stamina.

A lethally batted sausage finishes its flight before it falls. Between regular encounters the camera holds through the last 0.42-second fall, then scrolls into the next shot as the party advances. The dock works differently: Baron’s lethal hit ends combat, surviving escorts flee, and his 1.95-second knockout leads straight to the dock-key result. No exit walk or cleanup kills.

**Previous couch baseline:** Stratos cleared the alley in **1:41 with 41 bowling hits** by repeatedly tapping light attack and occasionally swinging heavy. The new pilot follows feedback from the three-player couch session and awaits a fresh couch time.

For a repeatable balance check, run `node --test tests/meat-brawl.test.mjs`. The pilot’s three-player simulation clears the Alley in about **63 seconds** with fast, coordinated inputs. A coarser solo simulation using three decisions per second and seeded ketchup clears in about **93 seconds**. These are simulation times; the victory screen’s **Play time** includes retries but excludes menus and pauses.

## Enemy sounds

| Fighter | Attack and reaction | Knockout |
| --- | --- | --- |
| Crispy Chicken Leg | Crust-and-wing flutter on the kick; a short startled peep | Crispy tumble |
| Colonel Drumstick | Parade cadence on entry, a snare drag on the tell, and a bass-drum strike on the attack | Dropped drum and bouncing stick |
| Sausage | Taut casing squeak and skillet spit; high, clipped yip when hit | Skid and fading sizzle |
| Burger | Layered griddle slap; muffled, low grunt when hit | Uneven patty thuds and a lettuce flap |
| Baron Bratwurst | Lid clack on entry, loose hoop rattle on the tell, and wood impact on the attack; keep the distinct fork swipe and bumper crash | Barrel crash and scattering staves |
| Little Pork Chop | Spoon-on-jar warning, pea snap at contact, three alternating high hurt takes | Spoon skips across the boards |
| Double-Stack Bruiser | Palms rub before the shove; heavy padded double slap and a low groan on hit | Two uneven thuds |

The [fighter](../scripts/generate-fighter-sounds.mjs) and [boss](../scripts/generate-boss-sounds.mjs) prompts and [cue map](../src/data/audioManifest.ts) identify the recordings. Bosses use the weapon contact sound when struck. A retreat has no KO cue.

## The rest of the rescue

All eight stages are published. Old clears stay keyed by ID: a family that finished both original stages lands on Greasy Griddle Diner. Continue carries each occupied seat and weapon through the chapter. The sixth stage has five cars; each other stage has four stops. The following move list describes the earlier baseline; the new signatures are in the rebuild table above.

| Stage | Regular budget (1/2/3/4P), including escorts | Crew | Boss moves |
| --- | --- | --- | --- |
| Greasy Griddle Diner | 59 / 72 / 85 / 98 | Ribbon Rasher Fry-Flingers, Tray Cook Guards, Double-Stack Bruisers | Chef Short Stack: Spatula Sweep, Griddle Flip, Plate Pass |
| Drive-Thru Burger Pit | 61 / 74 / 88 / 102 | Order Runners, Queue Guards, Double-Stack Bruisers | Double Decker: Trolley Dash, Stack Drop, Three-Point Shunt |
| Bubbling Stew Cellar | 59 / 72 / 85 / 98 | Peppercorn Lobbers, Stockpot Guards, Big Meatball Tumblers | Lady Ladle: Broth Toss, Kettle Stir, Ladle Rake |
| Smokehouse Express | 65 / 78 / 93 / 108 | Ticket Slingers, Boiler Guards, Baggage Bruisers; link-wagon rollers | Conductor Kielbasa: Rail Charge, Short Shunt, Steam Valve |
| Freezer Loading Dock | 63 / 76 / 90 / 104 | Frost Chops, Ice-Pane Guards, Big Hock Bruisers | Slalom Hock: Slalom, Skate Spin, Ice Brake |
| Charcoal Volcano Steakhouse | 70 / 86 / 102 / 118 | Ember Tossers, Cast-Iron Guards, Grill Bruisers; coal-bunker rollers | Giant Steak: Sear Stomp, Carve; Coal Lob and Serving-Pass Charge at half HP |

The [stage panoramas](../src/meat/storyPanorama.ts) use one scrolling painting for the scenery, props and walking surface, behind the fight and napkin clues. Only the distant layer moves separately. The train’s distant hills drift through the openings between carriages; the deck stays fixed. Sausage Alley’s repaint uses the approved market-to-harbor painting as its reference. Each stage has its own trail/boss score pair. [Marked attacks](../src/meat/kitchenMoves.ts) share their floor coordinates with the renderer: aim locks at windup, a dash can hit each seat once, and a landing hits only at impact. [The stage crews](../src/meat/kitchenCrews.ts) change the regulars' props, guarding and attack patterns. The clear is saved at Giant Steak's KO; skipping the reunion does not affect it.

| Story order | Stage | Proposed clear XP per participating hero |
| --- | --- | ---: |
| 1 | Poolside BBQ Ambush | 65 |
| 2 | Sizzling Sausage Alley | 70 |
| 3 | Greasy Griddle Diner | 70 |
| 4 | Drive-Thru Burger Pit | 75 |
| 5 | Bubbling Stew Cellar | 75 |
| 6 | Smokehouse Express | 75 |
| 7 | Freezer Loading Dock | 80 |
| 8 | Charcoal Volcano Steakhouse | 90 |

Across all eight stages the regular budgets total **512 / 622 / 731 / 837**, including optional boss escorts. The proposed clear XP remains 600 per hero; stage clears are saved, but XP is not awarded. Late-stage budgets are initial tuning, not a new family playtest baseline.
