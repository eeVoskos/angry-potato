# Angry Potato — game design

**Baseline:** playtest `v0.1-20261214T131056Z` (2026-12-14). This is the shared design reference for new chats, contributors, and agents. Waterpark Trail is the playable reference for what the game should feel like; the current build and code are the reference for what actually ships.

This document records current behavior, why it works that way, and which ideas are still open. The [Waterpark playtest notes](docs/waterpark-decisions.md) keep the history of decisions and art experiments; the [Meat Hunt tuning notes](docs/meat-levels.md) keep encounter budgets and authoring instructions. Where an older account describes a different build, use the baseline here for current design. Exact tuning lives in the linked source.

- [Concept and mode structure](#concept-and-mode-structure)
- [Movement, combat, healing, and co-op](#movement-combat-healing-and-co-op)
- [Heroes, weapons, and progression](#heroes-weapons-and-progression)
- [Enemies, armor, and bosses](#enemies-armor-and-bosses)
- [Waterpark Trail](#waterpark-trail)
- [Meat Hunt](#meat-hunt)
- [Endless Colosseum](#endless-colosseum)
- [Art, camera, films, and audio](#art-camera-films-and-audio)
- [Menus, controls, and saves](#menus-controls-and-saves)
- [Open decisions and superseded designs](#open-decisions-and-superseded-designs)
- [Maintaining this reference](#maintaining-this-reference)

## Concept and mode structure

**Pitch:** A family-made, Castle Crashers-inspired 2.5D arcade brawler. You are a little potato with a big temper. Food opponents have jobs, costumes, improvised weapons, and oversized personalities. The humor comes from recognizable food shapes and physical gags: a pickle as a shield, a sausage batted like a bowling ball, a villain who steals a swim ring. Combat is expressive and comic, with ink bursts, exaggerated knocks and splats.

**Core loop:** Pick a fighter and weapon, enter a painted lane, read a wind-up, step or roll out of its lane, and counter. Chain light hits, bank a heavy for a shield or an opening, and use a full-anger Explosion when the crowd closes in. Clear the stop, walk right together, then put the local crew's lesson to use against its boss. The next landmark and story prop point the way forward.

**Design priorities:**

1. **Readable from the couch.** An ingredient, costume, shield, held tool, warning shape, and sound should tell a player what is about to happen. The character itself shows full anger.
2. **Different places ask different things.** Keep common controls, movement, hero rig, HUD, pickups, and feedback. Change what the local opponents do, what the place looks and sounds like, and how the boss opens up.
3. **One to four players can play Story.** Additional seats change encounter pressure, not a fighter's base kit. Every required encounter must be beatable solo with an available weapon.
4. **Tell the story with objects.** Follow the striped ring or the checkered napkins. Films and clues carry the story without requiring spoken dialogue or a timed input.

| Mode | Structure | Progress and ending |
| --- | --- | --- |
| **Waterpark Trail** | Ten side-scrolling stages, 1–4 local players. Chase the stolen red-and-cream striped swim ring from Carrot Patch to Splash Mountain. | Clearing a stage opens the next and sometimes unlocks a weapon. Recover the ring, ride the slide, and see the credits. The result offers Meat Hunt. |
| **Meat Hunt** | Eight side-scrolling rescue stages, 1–4 local players. Giant Steak kidnaps Mama Potato at the cookout; her checkered napkins lead through markets, kitchens, train cars, and a freezer dock. | Can be entered directly from Story. Continue carries the party forward. Defeat Giant Steak, free Mama from her carton, and reunite at the cookout. |
| **Endless Colosseum** | Solo Angry Potato survival in a fixed arena, with a weapon workbench and escalating mixed vegetable waves. | Records best kills and best wave locally. There is no Story gate, ending, or new weapon unlock from Endless. |

## Movement, combat, healing, and co-op

### Move, aim, and read a lane

- Move left/right along the trail and up/down across its **continuous depth belt**. A lane is a marked strip of ground, not a fixed row or a discrete lane-change button. Side-step between lanes, dodge across a marked path, or close in on the opponent's flank. The camera pitches down; a jump adds vertical height independently of ground depth.
- Hero movement carries over between chapters: **6.8 world units/s** along the trail, depth at **78%** of that, jump launch velocity **11.4**, and gravity **28**. Meat Hunt adapts the shared motion to its scene coordinates. Attack and guard slow movement; roll uses committed momentum. Project feet, shadow, collision and aim from the same ground position.
- The enemy locks its intended spot or line during its tell. Dashes, sweeps, lobs, and low rolls have different footprints or height checks. Read the mark, move before contact, and return during recovery. Repeated boss hits have separate warning beats. Jumping can clear low attacks and allows airborne swings; it isn't immunity to every attack.
- **Dodge** is a short invulnerable roll with its own cooldown, not a consumable boost. In Waterpark units it lasts **0.24 s**, with **0.62 s** cooldown and **0.30 s** protection. Direction follows input, or facing when stationary. Rolls can interrupt a swing. The default defense against a locked lane is movement, not a button prompt.

Sources: [motion](src/game/heroMotion.ts), [combat constants](src/game/combatBalance.ts), [weapon reach](src/game/weaponCombat.ts), [Waterpark enemy geometry](src/game/mobCombat.ts), and [Meat Hunt projection](src/meat/chapterProjection.ts).

### Attack, guard, and get angry

| Mechanic | Current rule and feedback |
| --- | --- |
| **Light attack** | Swing the equipped weapon. Three-step combo, with a stronger third hit, small forward steps, and a short chain window. Light attacks are available without stamina. A swing can hit more than one opponent, once per target. The session's hit-combo tally is separate from the three-step weapon animation. |
| **Heavy attack** | Wind-up, release, and recovery, with a distinctive move for each of the five weapons. Costs **50 of 100 stamina**, so two can be banked. Base recharge is **25/s** after the swing delay; use light attacks while recharging. A heavy swing has a clear swish without an added hero grunt. |
| **Guard** | Hold the pot-lid shield on the ground while free to block. Hero guard works from either side, reduces a hit to nonlethal chip (roughly a quarter, minimum 2, never below 1 HP), grants brief protection, and builds anger. It costs no stamina. Enemy frontal guard is a separate rule. |
| **Anger** | Mostly earned by getting hit or guarding; big attacks/combos can add smaller amounts. Below **45** the body is grumpy; from **45** it is angry; from **50** it has ground aura; at **65** orange steam becomes visible. At **100**, hold the furious drawn body, painted flames, fast red puffs, a pulsing red ring, and a HUD prompt until spent. The HUD or the flash on firing cannot substitute for the live body cue. |
| **Potato Explosion** | At **100 anger**, trigger a fiery radial blast. It spends anger, not HP, and gives the fighter a brief protected burst. Damage falls with ground distance across a **7.4-unit** radius and is capped against bosses. It creates room and finishes weakened enemies; it does not automatically erase a fresh crowd. |
| **Knockback and stun** | Weapon handle, hit footprint, trail and sound must agree. A bat heavy launches farther; airborne hits and combo finishers can lift regulars. Committed bosses resist ordinary knockback/stun; an Explosion can interrupt, and the heavy mace or hammer can daze a boss while it chases. On a recovery opening the player gets time to close and hit. |

The player has no separate unarmed slap, scream, nitro, or QTE input in this baseline. Where those ideas might fit is recorded under [Open decisions](#open-decisions-and-superseded-designs).

### Health, setbacks, and moving on

- All heroes start with **120 HP**. Regular KOs may drop the shared **red ketchup squeeze bottle**, with white nozzle and yellow tomato label. The nearest wounded standing fighter in range collects it by walking over it and recovers up to **35 HP**. Full-health players leave it alone; it cannot revive a teammate. It lasts **14 s**. Drop chance uses the lowest HP ratio of standing heroes: **5%** normally, **11%** below 80%, **25%** below 55%. Endless also awards a bottle after a boss.
- A lethal hit removes the target's threat immediately; it does not erase the actor. A normal regular fall takes about **0.42 s**. A lethally batted sausage completes its flight and can hit another target before falling. Bosses stagger, land, rebound and burst before the result. Waterpark's final hero KO drops the equipped weapon and plays the failed attempt to rise. Score each defeat once.
- In Story, place enemies just beyond the actual viewport, let the player see them enter, and hold the camera at a fight stop without drawing a solid fence across the trail. Clear the last fall before releasing the hold. Standing players move right together; the camera reveals the next stop smoothly rather than snapping or teleporting the party. New checkpoints do not silently top up everyone.
- **Boss lethal hit** is the clear, with surviving escorts fading from the fight or fleeing; no requirement to walk to the edge after winning. Freeze threats and reinforcements during the knockout. Preserve the final film and rewards even if skip is pressed. Endless uses the boss knockout to advance the wave, not to end the run.

Sources: [shared ketchup](src/game/ketchupDrops.ts), [ketchup art](src/art/ketchupLayer.ts), [KO timings](src/game/koTiming.ts), [KO direction](src/game/knockout.ts), [Waterpark sessions](src/game/gameEngine.ts), and [Meat Hunt encounter simulation](src/meat/brawl.ts).

### Local co-op

- Both Story chapters have four independent seats. Each fighter owns their loadout, HP, stamina, anger, facing and input; matching hero choices are allowed and remain distinguishable by number and color. Enemies target standing fighters. Keep co-op on one shared camera and limit simultaneous commitments separately from crowd size.
- A downed teammate remains visible. A standing teammate beside them holds **Help / F / top face** for **1.5 s**. Two players have **one** shared revive per encounter, three or four have **two**. Revive restores **35% HP (42 of 120)** with **two seconds** of protection. A downed teammate also returns at the next encounter if the party advances. Help takes priority over an overlapping Explosion shortcut when it applies.
- Waterpark increases a boss's health by **45% of solo per extra fighter**. Most stages add **five regulars per extra seat**; Carrot Patch uses four authored count sets. Meat Hunt has authored 1/2/3/4P budgets (including optional escorts), separate caps on attackers, and party-scaled boss HP. Regular HP is independent of seat count.
- A party carries its fighters and weapons between fights and stages. Meat Hunt accepts late joins during travel; apply the new budget at the next fight. On disconnect, reserve the seat and pause for reconnection. Returning pads reclaim the seat with Start; a Meat Hunt checkpoint retry can recalculate for the remaining seats, or fall back to keyboard when none are connected. Don't resize a live boss's health on unplug.
- A Meat Hunt checkpoint retry is an explicit combat restart; it does not replay Poolside's opening or reset saved stage clears. Waterpark's ordinary Restart restarts the stage.

## Heroes, weapons, and progression

All four heroes are available from the start of Story and share combat and movement. Body shapes, animations, voices, and the weapon player choice create identity; there are no hero-specific stats, classes, permanent armor, or skill trees.

| Hero | Readable silhouette | Wordless voice |
| --- | --- | --- |
| **Angry Potato** | Young, compact golden root, bright red headband; simple flat face, short ink limbs. | Airy fencing effort, husky closed-mouth hurt, tired descending KO exhale. |
| **Sweet Potato** | Narrow tapered orange/terracotta root, distinct from the round lead. | Confident warm alto, rounded startled gasp, theatrical downward sigh. |
| **Cousin Fries** | Red takeaway carton with tall golden fries, a bow tie, and a face printed on the carton. | Reedy, cocky chuckle or whoop; nasal hiccup and deflated two-note sigh. |
| **Baby Crisp** | A thin, curled golden chip with a folded edge and mint bib. | High bubbling coo/squeak, startled pip, sleepy descending trill. |

**Hand/weapon contract:** Both hands and both short arms are drawn in ready, step, wind-up, contact, hurt and happy cels. Animate the tool from the hand already in the drawing; the ink covers its handle. The shield uses the other hand. Bind to the deformed cel so feet do not slide and the grip does not float when the fighter leans, turns, or attacks. The workshop uses the same swing cels and weapon artwork. Don't solve a grip problem by adding a thick extra arm or a separate human-looking glove.

| Weapon | Heavy and role | Household unlock |
| --- | --- | --- |
| **Spud Sword** | **Tater Thrust**: forward dash-lunge through a line; quick classic slices. | Available initially |
| **Slugger Bat** | **Grand Slam!**: fast swings and strong home-run knockback. Only the bat bowls sausages in Meat Hunt. Plain amber wood, red wrap. | Carrot Patch (#1); loaner available anywhere in Meat Hunt |
| **Veggie Chopper Axe** | **Potato Whirlwind**: broad swings and a 360° heavy around the fighter. | Onion Cellar (#3) |
| **Spiked Masher Mace** | **Dizzy Bonk**: overhead smash and a long daze where the enemy can be stunned. | Broccoli Forest (#5) |
| **Mega Mash Hammer** | **Tater Quake**: slow, hard ground slam and wider radial shockwave. | Turnip Greenhouse (#7) |

Story progression is **stage clears and shared weapon unlocks**. Waterpark clears are stored by numeric level ID and lead to the next stage. Meat Hunt clears are stored by stable catalog slug; past clears remain valid if a new stage is inserted. Meat Hunt stages can be replayed or chosen directly; the first uncleared published route is highlighted. A borrowed bat does not grant the household unlock. Kid Mode makes stages and weapons available without awarding clears or turning combat into one-hit kills.

**Proposed only:** the Meat Hunt catalog has a documented per-stage **clear XP proposal for each participating hero**: `65 / 70 / 70 / 75 / 75 / 75 / 80 / 90` in chapter order, **600** total. No XP is awarded and no level curve, stat rewards, or XP save contract has been accepted in this build. See [the original proposal](docs/meat-levels.md#the-rest-of-the-rescue).

Sources: [hero IDs](src/data/heroes.ts), [family cels](src/art/familyCast.ts), [shared pose](src/art/heroPose.ts), [weapon definitions and five-point stats](src/data/weapons.ts), [workshop preview](src/ui/weaponPreview.ts), and [save rules](src/storage/saveManager.ts).

## Enemies, armor, and bosses

- **Three crew silhouettes.** A light scout uses a local launcher or improvised implement; a frontliner blocks with a distinct shield and has a visible weapon in its free hand; a bigger bruiser uses bare hands. Waterpark teaches light enemies first, adds guards, then introduces bruisers and a mixed crowd. Later Sprout and Radish fights also have occasional skater/racer passes. Meat Hunt varies local costumes, projectiles and attacks as rehearsals for each boss.
- **Guard rule.** A frontal light hit on a braced regular deals **65%** damage and gives its own clank. Flank it or break its stance with a heavy. The Chieftain's shield phase and other boss counters have their own conditions; don't give everyday armor boss resistance. Bruisers use big bare-handed reaches, leaps, sweeps or shoves where appropriate.
- **One prop through the action.** Sprite weapon and damaging action should agree. A thrown axe or star uses the held sprite; a boss's loose fork, spoon, or lodged axe is visibly the same implement in a different position. Draw guards with both shield and weapon legible. Broccoli's boxing gloves are his weapons. The Carrot Chieftain loses the shield, not the axe, at half health.
- **Scale and art.** The food is the body, not a human wearing a food costume. Flat brows, dots and mouths; no carrot nose. Boot soles stay anchored; keep the later increase of at least 16% over the old height fit, with bigger visual minima for bruisers and bosses. Display scale is independent of reach/collision. Only the Eggplant King wears a crown. Celery's natural leaves and the captain's tricorne are not crowns.
- **Beat language.** Enter from beyond the side, plant a ground shadow, tell with a local prop and directional mark, commit to the locked attack, then show a punishable opening. A damaged regular uses a small independent HP bar; boss actions and recovery have a named bar. Keep boss entrance, warning, impact, and KO recognizable in sound and silhouette. Learn the threat from the crew rather than from an obligatory puzzle or a fail screen.

References: [Waterpark roles, marks and shield profiles](src/data/veggieRoles.ts), [equipped tools in both chapters](src/data/enemyEquipment.ts), [Waterpark boss repertoires](src/data/bossMoves.ts), [Meat Hunt crews](src/meat/kitchenCrews.ts), [Meat Hunt move and timing data](src/meat/kitchenMoves.ts), and [fit calibration](src/art/comic-fighter-fit.json).

## Waterpark Trail

**Story:** Angry Potato wants to ride the slide. The Viking raid starts a relay of thieves carrying the red-and-cream ring away. One local guard hands it off to the next crew, often using a prop from that stop. At Splash Mountain, Evil Celery puts the ring on and bars the slide. The ending shows Potato getting the ring back and riding the slide. The ordinary stage openings are short, skippable, illustrated relay scenes framed with their level's opening view. Keep Carrot Patch's approved opening; the final level has a matching cinematic opening and ending.

**Common layout:** A continuous [`plate.webp`](public/art/stages) combines the stage's walking belt, near scenery and props; a separate `sky.webp` is distance only. The rear walk limit keeps boot soles below set dressing. Three landmark stops are standard; the Carrot weighbridge has two waves in the same held shot. Campaign regulars are the local species throughout, except that the final Celery boss can summon other vegetables as escorts. [`levels.ts`](src/data/levels.ts) owns stage order, base spawn budgets and rewards; [`trail.ts`](src/data/trail.ts) owns the stops, camera and landmark names. Base solo budgets below are before boss escorts.

### 1. Carrot Patch (`garden`) — Viking raid

- **Paint and route:** Sunlit farm furrows and a clear packed-earth path, **Carrot Rows → Washing Shed → Harvest Weighbridge**. Keep the approved panorama and its light sky beyond the painted tree line. The stolen ring and Viking raid start the chase here.
- **Crew:** Red-scarf axe throwers with exposed leaves, horned guards with wide blue-green shields and hatchets, and larger bare-handed Carrot Bruisers. Teach the aimed axe, then how to flank or heavy through shield armor, then a big shove followed by a mixed army. Four regular wave counts by party size total **29 / 37 / 48 / 56** before escorts.
- **Chieftain:** Two shield guards enter with him. Dodge the **Stuck Axe**, then attack during the visible opening before the axe comes back into his hand. He also uses **Viking Axe Chop**. At half HP he loses the shield, gets faster, and uses **Double Cleave** (each cut gets its own tell), **Axe Rush**, and more throws. The held axe never disappears simply because he moves. Clear earns the **Slugger Bat**.

### 2. Parsnip Pantry (`pantry`) — galley pirates

- **Paint and route:** Oversized kitchen-counter galley, **Pantry Shelves → Mixing Station → Copper Oven**. Put racks, mixing implements and warm copper oven above the clear counter belt. A frying-pan tip is the ring relay gag.
- **Crew and boss:** **Peppercorn Slingers** lob along an arc; **Cutlass Boarders** use lid shields and cutlasses; **Galley Bruisers** close in bare-handed. The giant Parsnip pirates with a cutlass: **Boarding Flurry**, **Lid Counter**, **Rigging Swing**. Respect the counter tell and hit during the opening. **25** regulars solo.

### 3. Onion Cellar (`cellar`) — barrel acrobats

- **Paint and route:** Lantern-lit root vault, **Barrel Racks → Basket Hoist → Preserve Shelves**. Casks, hoist and preserves should frame a continuous walkable ground beneath an enclosed ceiling; the relay uses a crate. The current plate is playable; a more convincingly underground redraw remains requested.
- **Crew and boss:** **Peel Tossers** lob with slings, **Barrel-Lid Guards** carry a lid and club, and **Big Onion Acrobats** commit to big landings. Giant Onion's club and barrel routine: **Barrel Vault**, **Tear Puffs**, **Slipped Landing**. Leave the marked landing or tear cloud, then close. **27** solo regulars; clear earns the **Veggie Chopper Axe**.

### 4. Sprout Meadow (`meadow`) — leaf derby

- **Paint and route:** Open clover/dewdrop field, **Clover Field → Leaf Bridge → Bellflower Mound**. Preserve the wide meadow and keep stems and taller flowers behind the fight. A leaf acts as a trampoline for the ring.
- **Crew and boss:** Sling-carrying **Dew Sliders** roll dew along the ground; **Derby Blockers** use leaf shields and clubs; **Big Sprout Skaters** and occasional racer passes keep the lane moving. Giant Brussel Sprout carries a mallet and uses **Banked Roll**, **Bellflower Hop**, and **Overroll**. Read the roll lane separately from its landing jump. **30** solo regulars.

### 5. Broccoli Forest (`forest`) — boxing grove

- **Paint and route:** Towering green canopy, **Forest Edge → Hollow Trunk → Crown Tree**. Woodland ring and hollow trunk read above the boots; use the branch as a relay landmark. “Crown Tree” is a landmark, not a character crown.
- **Crew and boss:** **Acorn Bag Tossers** sling practice bags; **Bark Guards** carry bark/leaf shields and clubs; **Heavyweight Broccolis** and the giant boxer use distinctive fists. Boss gloves and ring-style actions: **One–Two**, **Haymaker**, **Rope Rebound**. Respect the two-beat sequence and counter a missed haymaker. **28** solo regulars; clear earns the **Spiked Masher Mace**.

### 6. Radish Backyard (`backyard`) — toy racetrack

- **Paint and route:** Sunny picnic yard, **Picnic Patio → Toy Racetrack → Croquet Wicket**. The patio and winding toy track lead to croquet props behind the belt. A croquet hit moves the ring onward.
- **Crew and boss:** Mallet-carrying **Pit Crew** roll croquet balls; **Hubcap Guards** have round shields and mallets; **Big Pit Mechanics** pressure the close lane, with occasional racers. Giant Radish uses **Starting Dash**, **Hairpin Skid**, and **Last Lap**. Watch the overshoot rather than chasing down the track. **30** solo regulars.

### 7. Turnip Greenhouse (`greenhouse`) — glasshouse deck pirates

- **Paint and route:** One sunlit terracotta-and-copper greenhouse from **Sprouting Trays → Watering Station → Sun Medallion**. The watering station's ship's wheel, rear pots, coils and crates reinforce the pirate theme. Distant light moves through the glass openings; floor, greenhouse structure and props stay together. The opening view uses this painting; the relay drops a gate.
- **Crew and boss:** **Deck Fan Crew** send a straight dust lane; **Plank-Shield Guards** wield cutlasses; **Dock Bruisers** are bare-handed. The giant captain wears a tricorne and eyepatch with a shoulder parrot. **Cutlass Sweep**, **Boarding Lunge**, and **Captain's Riposte** are grounded. Bait the cutlass, step off the committed line, and punish recovery; the parry protects against frontal lights. **30** solo regulars; clear earns the **Mega Mash Hammer**. The old sumo attire, stomps and bouncy boss direction are superseded.

### 8. Pepper Volcano (`volcano`) — cinder ninjas

- **Paint and route:** **Cinder Flats → Roasting Rack → Chili Caldera**, with dark ash, grill silhouettes, and warm vent light. Keep quiet ground around the bright vents so the warning ink reads; flame is the relay beat.
- **Crew and boss:** **Cinder Ninjas** throw stars down a straight lane; **Lacquer Guards** pair board shields with cutlasses; **Pepper Bruisers** fight bare-handed. Giant Chili Pepper's star-led **Cinder Cross**, **Smoke Dash**, and **Caldera Vents** alternate cross marks, rushing and marked zones. **32** solo regulars.

### 9. Eggplant Castle (`castle`) — royal guard

- **Paint and route:** Royal courtyard, **Outer Rampart → Chain Parapet → Pennant Court**, with stone, chains, pennants and a gate dropping behind the hand-off. The wall and gate sit behind the boots.
- **Crew and boss:** **Pennant Bowmen** shoot bolts; **Tower Guards** pair tower shields with pikes; **Big Squires** are bare-handed. The **Eggplant King** is the sole crowned fighter. Read **Royal Counter**, **Pennant Thrust**, and **Gate Crash** as separate defenses and straight committed attacks rather than swinging into his shield. **34** solo regulars.

### 10. Splash Mountain Waterslide (`waterpark`) — ring showdown

- **Paint and route:** Bright waterpark afternoon, **Pool Deck → Wave-Pool Bridge → Waterslide**, with the candy-striped slide as the final landmark and the painted deck as one clear fighting surface. The two fixed 1080p films bookend the fight: [Celery puts on the ring and blocks the slide](public/video/splash-mountain-opening.mp4); [Potato takes the recovered ring down the slide](public/video/waterslide-finale.mp4).
- **Crew and boss:** **Boardwalk Archers** shoot flat arrows, **Lifeguard Guards** carry rescue-board shields and clubs, and **Pool Bruisers** fight empty-handed. **Evil Celery** uses **Boardwalk Volley**, **Slide Dive**, and **Wave-Pool Run**. Celery's boss escorts can come from other crews. **36** solo regulars. The finale starts after the saved boss clear; watching or skipping leads to credits, then the result and route into Meat Hunt.
- A more environmental **lever, dry strip, and ring-wedged recovery** is a documented follow-up concept, not an additional authored player interaction in this baseline.

## Meat Hunt

**Story:** At the waterpark cookout, Giant Steak packs Mama Potato in a takeaway carton. She drops a checkered napkin for the party to follow. The kidnapping has a short skippable film with Steak's growl and Mama's scream. The travel score starts when the film finishes or is skipped. After each fight, a recognizable physical clue explains the next stop. Beating Giant Steak saves the clear before Mama's skippable reunion.

**Common layout:** Painted panoramic scenery and the floor share a fixed world plate (`public/art/stages/<stage-id>/plate.webp`), with a separate distant layer and world-locked napkin placements. Rail scenery keeps the deck fixed while the hills continue moving through carriage openings. Budgets below are **1P / 2P / 3P / 4P**, including optional escorts, before the boss itself. All stages have four stops except the Express, which has five. The right-edge stop coordinates, wave counts, rosters, story lines and exact exit text live in the [published catalog](src/meat/level-catalog.json).

**Bowling:** A Slugger Bat strike can launch a sausage roller as a friendly bowling projectile; heavy gives the big reliable launch. It can knock down other enemies and open Baron without requiring the player to use a bat to beat him. Preserve the full flight and the tally. It is a collision mechanic, not a separate minigame or timed prompt.

### 1. Poolside BBQ Ambush (`poolside-bbq-ambush`)

- **Route and art:** **Poolside Cookout → Sprinkler Crossing → Grill Line → Side Gate**. Bright pool decking, palms and splash-pad features behind the lane, then grills and picnic baskets. The napkin from the kidnapping points across the pool. After the boss, the napkin under his bucket bears a ketchup arrow to Sausage Alley.
- **Crew and gear:** **Drumstick Cadets** kick/hop and mark a corn lob, with spoons; **Picnic-Tray Guards** carry tray and mallet; **Big Wing Bruisers** use a committed landing. The splash pad has a follow-up wave.
- **Colonel Drumstick:** The mallet's taps count into **Parade Downbeat**. Leave the marked splash and counter his flourish. He's the side-gate boss; Steak appears in the kidnapping. **60 / 71 / 82 / 93**. Music: steel pan, cookout calypso, and a parade-like reprise.

### 2. Sizzling Sausage Alley (`sausage-alley`)

- **Route and art:** **Mama's Stall → Pickle Crate Crossing → Sausage Stampede → Loading Dock**. Cool sky and approved cobbles connect the striped market canopy, oversize pickle jar, brick oven and wheel, and the angled crane by the blue waterfront. Follow napkins beneath the hanging links. Baron drops the dock key; a napkin on the diner's order rail points beyond the cold-store door.
- **Crew and gear:** Teach **Sausage Rollers** at the loaner bat stall. Next come pickle-shield burgers with cleavers and spoon-carrying **Little Pork Chops** who lob peas, then a pure stampede followed by a mixed **Double-Stack Bruiser** wave in the same held camera shot. The bruiser uses its palms. Avoid a decorative checkpoint cooler.
- **Baron Bratwurst:** Bait the **Bumper Run**, let a batted sausage knock him open, or counter a serving-fork swipe. Later **Banked Barrel** tells both legs of the run. When Baron goes down, the dock key is the result; escorts and the right edge are not cleanup goals. **75 / 93 / 106 / 116**, with **62 / 76 / 86 / 93** before the dock. Music: four-note trombone call and dockside second-line brass.

### 3. Greasy Griddle Diner (`greasy-griddle-diner`)

- **Route and art:** **Order Rail → Counter Stools → Plate Pass → Flat Top**. Breakfast booths, chrome and counter stools, breakfast tickets and a towering stack of plates; keep the well-lit kitchen lane readable. Mama clips a checkered napkin to the rail. Her last order says “TAKEAWAY” with a little car, pointing to the drive-thru.
- **Crew and boss:** **Ribbon Rasher Fry-Flingers** carry spatulas; dodge the narrow fry volley. **Tray Cook Guards** use baking-sheet shields and mallets; **Double-Stack Bruisers** back them up. **Chef Short Stack** wields the spatula and drops a **Falling Plate Tower**; read the falling plates and take the clear side. **59 / 72 / 85 / 98**. Music: jump-blues piano and sax; use the bell, griddle slap and plate crash as separate cues.

### 4. Drive-Thru Burger Pit (`drive-thru-burger-pit`)

- **Route and art:** **Talk Box → Switchback → Pickup Window → Soup Lift**. Ordering speaker, winding parked queue and red pickup window give this outdoor stop a different silhouette from the diner; draw the driving/standing surface continuously below them. The carton passes the pickup window and a corner of checked cloth catches in the lift grille.
- **Crew and boss:** **Order Runners** hold slings and mark tickets; **Queue Guards** use bumper shields and cleavers, warning with a jack; **Double-Stack Bruisers** drop onto a marked spot. **Double Decker** carries a mallet and uses **Patty Pop**: hit his vulnerable bottom half while the top patty is airborne. **61 / 74 / 88 / 102**. Music: retro go-go funk; wheel clicks and a spring pop.

### 5. Bubbling Stew Cellar (`bubbling-stew-cellar`)

- **Route and art:** **Pickling Shelves → Stock Kettles → Ladle Rack → Coal Hatch**. Enclosed copper-pot cellar with a dark rear structure, warm copper and open walk lane. Afterward, a freight whistle and two tied napkins outside the coal hatch lead to the train.
- **Crew and boss:** Spoon-carrying **Peppercorn Lobbers** teach the gaps; **Stockpot Guards** carry copper pot lids and spoons; **Big Meatball Tumblers** mark a bounce. **Lady Ladle** sweeps a lane and leaves her **Stuck Spoon**; move through the gap and return during the catch. **59 / 72 / 85 / 98**. Music: bassoon-led kitchen spy jazz; copper scrape and sticky ladle catch.

### 6. Smokehouse Express (`smokehouse-express`)

- **Route and art:** Five cars: **Brake Van → Dining Car → Link Wagon → Coal Tender → Whistle Cab**. One fixed running board, rail openings and separate scrolling hills. Loose napkins mark the way forward. The Conductor's waybill lists one carton transferred at the freezer dock, marked with Mama's ketchup thumbprint.
- **Crew and boss:** Hook-carrying **Ticket Slingers** teach the marked signal run, **Boiler Guards** carry boiler plates and mallets, and **Baggage Bruisers** cover the running boards. The **Link Wagon** is a roller crowd. **Conductor Kielbasa** uses **Switch and Steam**; read the switch, leave the steam line, and counter from the dry edge. **65 / 78 / 93 / 108**. Music: harmonica and railroad guitar boogie; switch click and short steam warning.

### 7. Freezer Loading Dock (`freezer-loading-dock`)

- **Route and art:** **Strip Curtains → Pallet Aisle → Ice Plant → Dispatch Ramp**. Blue-white light, insulated panels, frozen latches and crates; clear cold footing in front. Napkins are frozen against the latches. The last tag names Volcano Steakhouse; thawing napkins lead toward the orange light.
- **Crew and boss:** Hook-carrying **Frost Chops** mark the cold lane, **Ice-Pane Guards** pair the translucent shield silhouette with a cleaver, and **Big Hock Bruisers** leave traces before their skid. **Slalom Hock** uses a hook and **Skate and Crack**: leave the drawn trace before it breaks, then hit at the brake. **63 / 76 / 90 / 104**. Music: icy breakbeat and keys; a skate scratch followed by a dry ice snap.

### 8. Charcoal Volcano Steakhouse (`charcoal-volcano-steakhouse`)

- **Route and art:** **Ember Arch → Coal Bunkers → Grill Gallery → Serving Pass**. Furnace light and grill silhouettes against a subdued walk lane. Mama's carton is waiting on the serving pass. In the reunion she pops the lid, waves her last napkin, and sets a place for the whole party.
- **Crew and boss:** **Ember Tossers** sling coals, **Cast-Iron Guards** carry a grill-like shield and fork, and **Grill Bruisers** teach the cut marks and flank. Coal Bunkers is the last sausage stampede. **Giant Steak**, the same recognizable T-bone from the opening, uses a carving fork and **Cross Carve**. Cross behind the first cooled cut and get behind him as he pulls the fork free. **70 / 86 / 102 / 118**. Music: flamenco guitar and low brass; iron drag and fork catch.

These are the current signature encounters. Earlier attack names in the [Meat Hunt tuning notes](docs/meat-levels.md#the-rest-of-the-rescue) describe other moves or the pre-rebuild baseline; use the move data and playtest to check actual sequences.

## Endless Colosseum

An open, world-locked painted arena with distant parallax, a solo weapon workbench, no trail gates or story relay, and shared combat and ketchup rules. Start with a small live crowd and broaden the vegetable pool each wave, from carrot/parsnip/onion toward all ten. The role mix progresses from light to guards and mixed bruisers.

- A giant arrives at **wave × 20 cumulative kills**. Bosses rotate Carrot → Parsnip → Onion → Sprout → Broccoli → Radish → Turnip → Pepper → Eggplant → Celery, then repeat. A boss adds **five** to the displayed kill total, drops ketchup and advances the wave when its KO finishes.
- Later waves raise HP, crowd pressure, and spawn tempo. Boss and regular scaling are separate. The full counterplay and art for a Waterpark boss should follow it into this arena even without its Story scenery. The arena has its own brass-band/stadium funk cue and boss reprise.
- Save best kills and best wave on defeat; these are personal records, not a leaderboard. Workshop offers the same unlocked weapons; switching equipment is a menu decision rather than an in-fight pickup.

## Art, camera, films, and audio

### Visual language and layering

| Layer | Decision |
| --- | --- |
| **Far distance** | A muted opaque painting behind the action. Scroll it more slowly as the camera moves; keep the deck and nearby props fixed in world space, with the Express's hills also drifting while the shot is held. Indoor distance can be dim room depth rather than an exterior skyline. |
| **World plate** | One continuous theatrical watercolor/gouache panorama for near scenery, landmarks, props, and the fighting ground. Alpha through rooftops/openings reveals distance. Uniform scaling; use framing, cropping, or extended paint instead of squeezing the image. No separate floor strip, sampled wall under the boots, or visible panel join. |
| **Story clues, actors, and marks** | World-locked napkins, pickups, grounded shadows, and committed hit marks. Paint big landmarks above the play belt, then keep the ground quiet enough for warning ink, character silhouettes and red ketchup. Treat depth sorting, foot anchors, and the rear collision limit as gameplay. |
| **Cast and equipment** | Flat print-comic food cels with thin, short ink limbs and simple faces; subdued motion and clear cutouts without a white sticker rim. Paint equipment with warm variable ink, worn edges and flat spot colors. Two hands on heroes, native hands on enemies, one pot-lid shield for players. Artwork registration must preserve the existing hit and foot timing. |
| **HUD and text** | Keep interface information separate from authored scenery and geometry. Use the same screen hierarchy in both chapters, localize labels at display time, and show readiness on the fighter as well as in the HUD. |

This direction superseded the original white-edged sticker characters, thick articulated forearms, and split-floor/padded backdrops. [The Waterpark history](docs/waterpark-decisions.md#waterpark-scenery-follow-up) explains the failed overlap, matched-soil and squeezed-image trials. Use [the stage media tree](public/art/stages), [fighter atlases](public/art/fighters), [weapon atlas](public/art/equipment/weapons.webp), [stage floor](src/world/stageFloor.ts), [Waterpark painting renderer](src/world/layeredTrail.ts), and [Meat Hunt panorama](src/meat/storyPanorama.ts).

### Wordless story, sound, and music

- **Films are authored beats, not gameplay checks.** Skippable across keyboard, pad and pointer/touch. During an opening, freeze combat, hide fight UI, and on close hand off cleanly to the fight. Poolside uses the selected lead fighter; Splash Mountain's matching 1080p opening and finale are packaged, pre-rendered films starring Angry Potato. The Meat Hunt reunion uses the participating party. Movie playback/skip cannot be the transaction that saves the win.
- **Music:** Each of the 18 Story stages and the Colosseum has a distinct instrumental travel loop and boss reprise. Start with a recognizable hook, recognizable instrumentation and local rhythm; use the same musical idea in the boss arrangement with more urgency. Crossfade into the reprise at its downbeat, leaving space for combat cues. The Poolside kidnapping has a separate short score. Menu, result and game-over cues are separate. Use the shipped MP3s for the current baseline; the old local score definitions are references, not proof of which recording ships.
- **Production briefs for Waterpark:** Viking rowing horn call (Carrot); accordion dockside swing (Parsnip); lantern-cellar waltz mood (Onion); whistle and mandolin jig (Sprout); marimba funk (Broccoli); baritone-sax toy-racing ska (Radish); shamisen, clappers and taiko question-and-answer (Turnip's score remains while its pirate visuals change); stop-start fuzz rock (Pepper); medieval cornett court march (Eggplant); surf score at the slide (Celery). Colosseum uses tuba, trumpets and a snare-line rally.
- **Sound carries timing.** Keep jump and roll, wind-up, light/heavy swish, contact, clank, hurt, KO, full anger, Explosion, ketchup, revive, weapon unlock and menu feedback separate. A heavy swish is a weapon cue; hero reaction is its own sound. Regulars have species and local crew attack sounds, wordless hurt and fixed defeat cues. Retreat is not KO. Bosses use physical cues for entrance, tell, impact and KO; Meat Hunt also has separate signature-beat Foley. Use the landed weapon contact instead of repeating a boss grunt on every hit.
- **Mix for co-op.** Hero hurt and important boss marks must survive a busy crowd. Rate-limit overlapping crowd reactions; use comparable gains, gentle pitch variation and rotate real hurt takes, without consecutive repeats when alternatives exist. Keep the growl and scream in the kidnapping clear of the score. Settings separate Master, Music and Effects; media runs offline.

References: [film player](src/ui/filmStrip.ts), [Waterpark hand-offs](src/ui/stageFilm.ts), [Splash Mountain film player](src/ui/waterslideFilm.ts), [Poolside opening](src/meat/poolsideFilm.ts), [reunion](src/meat/rescueFilm.ts), [audio manifest](src/data/audioManifest.ts), [mixer](src/audio/audioManager.ts), [stage score prompts](scripts/generate-stage-music.mjs), [original score definitions](scripts/compose-stages.py), [voice/SFX prompts](scripts/generate-fighter-sounds.mjs), and [boss Foley prompts](scripts/generate-boss-sounds.mjs).

## Menus, controls, and saves

### Navigation and HUD

- **Title:** Story, Endless, Options, Credits, plus **Exit to Desktop** in the packaged app (confirmation starts on Cancel). The lower-right title build ID matches the archive names and changelog. Credits acknowledge Stratos, Dimitris and Christos and also appear at the Waterpark ending.
- **Story:** Illustrated chapter carousel with progress count → trail map with icon/portrait stops, clear marks and selection → four vertical workshop strips. Waterpark is first in the carousel. Show which stage is highlighted and how to return. Locked Waterpark stops do not enter; Meat Hunt highlights the first uncleared published stop and allows replay/selection. Preserve hardware focus and browser/pointer/touch parity.
- **Party workshop:** The device choosing a stage owns **P1**; a tap supplies the keyboard/touch seat. Add pads with a fresh Start/Confirm press, or Enter for keyboard when P1 used a pad. Each seat goes **fighter → equipment → Ready**. Last Ready launches. Back steps only the active seat back while the others choose. Map/workshop round trips retain reservations and gear. Don't replay the Confirm or a held direction that opened the screen. Dim locked gear, paint the padlock, name its unlock stage, and disable Equip. Show Power/Speed/Reach/Knockback on a five-point scale. Endless uses a solo workbench before Play.
- **Fight HUD:** One common vocabulary: fighter portrait, equipped weapon, hearts, anger/fire, two stamina bolts, input-specific Explosion cue, objective/remaining enemies, and named boss tell and recovery. Co-op puts larger numbered, seat-colored vitals in one row with the objective and boss bar beneath. Keep revival timing/help and off-screen or waiting teammates clear. The pointer disappears in active play and returns to menus.
- **Pause/result:** Waterpark and Endless support Resume, Restart, Workshop, Options, and Title; Story results can return to the trail map or continue where available. Meat Hunt's camp screen offers Resume, Retry checkpoint, Workshop, Level Map, and Story Map as appropriate. Meat Hunt results show actual play time (includes retries; excludes menus and pauses) and bowling tally when relevant; Continue carries the party, and the final reunion returns to Story Map. Use a clear disconnected/reconnected screen with a safe retry path.

### Input and settings

| Action | Keyboard | Default controller |
| --- | --- | --- |
| Move | WASD or arrows | Left stick or D-pad |
| Light / heavy | `J` or `Z` / `K` or `X` | Left / right face |
| Jump / roll | `Space` or `I` / `Shift` or `C` | Bottom face / left bumper |
| Guard / help | Hold `L` / hold `F` | Hold right bumper / hold top face |
| Explosion | `E`, `Q`, `U`, or `Enter` when ready | Right trigger on the standard layout |
| Pause | `Esc` or `P` | Start |

- **Menus** use directional navigation, focused Confirm/Back and tab cycling, with pointer/touch alternatives. One seat's menu actions should not affect other seats. **Options → Controls** has Auto/Keyboard/Gamepad/Touch device selection, controller layout, binding rows, per-controller **Swap Confirm and Back**, and reset keys. Menu swaps are separate from combat rebindings and keyed by controller/connection mode. A raw preset must not change the indices on a simultaneously connected standard pad.
- **8BitDo Ultimate 3C+ (long D-Input descriptor):** use its printed **X = Light, B = Heavy, A = Jump, Y = Explosion**. Do not assume the same menu swap is needed for 8BitDo Pro 3. Saved combat bindings apply across Story and Endless. [Actual profile mappings and collision handling](src/input/gamepadLayout.ts) are authoritative for buttons not in the standard table.
- **Touch:** Standard play uses a virtual stick and action buttons; the shield button holds guard at rest or rolls with a directional push. Co-op gets a Help control. Meat Hunt has its own accessible party touch UI using the same actions. Heavy/Explosion availability is displayed, buttons have labels, and portrait orientation can show a dismissible landscape prompt. Keep the shared gameplay meanings even where layouts differ.
- **Options tabs:** Sound (Master/Music/Effects); Video (Fullscreen); Controls; Game (Kid Mode, confirmed Reset progress); Language (English/Ελληνικά); **Debug** in development only. Easy killing is off on load, changes a valid hit to a KO through the normal aftermath, and is absent from production. It is separate from Kid Mode.
- **Language and accessibility:** English defaults for new and older saves. Apply English or Greek immediately, including story names and control prompts; stable IDs never depend on language. Ship Fira Sans Extra Condensed Black Italic for arcade headlines/bursts and M PLUS Rounded 1c for supporting text, including Greek/extended subsets. Wrap long stage names, preserve focus and readable labels, allow reduced-motion workshop stills, and allow all cutscenes to be skipped.
- **Fullscreen and saves:** Desktop starts fullscreen and remembers windowed mode; browser fullscreen is a user gesture. Switching display mode does not reset the run. Persist clears, unlocks, selected unlocked weapon, audio, language, controller preferences and Endless records in local storage, with compatibility with older saves. Reset progress preserves language/audio/input preferences; it clears unlocks, stage results and records. Desktop has a stable local origin and a separate profile from the browser.

References: [menu flow](src/ui/menuSystem.ts), [lineup](src/ui/partyLineup.ts), [camp/navigation UI](src/ui/arcadeMenu.ts), [fight HUD](src/ui/fightHud.ts), [keyboard](src/input/keyboard.ts), [party inputs](src/meat/partyInput.ts), [touch](src/ui/touchControls.ts), [Meat Hunt touch](src/meat/partyTouch.ts), [localization](src/i18n/index.ts), [persistence](src/storage/saveManager.ts), and [desktop origin](desktop/game-origin.cjs).

## Open decisions and superseded designs

| Status | Topic | What is recorded |
| --- | --- | --- |
| **Current** | Lane changing and jumping | Continuous depth movement, airborne avoidance where the hit height allows, and camera-following travel. Different enemy warnings make lane changes useful. |
| **Current** | Slaps and screams as existing content | Enemy palm shoves/slaps, impact Foley, hero wordless effort/hurt/KO, and Mama's scripted scream. Potato Explosion is the current anger-spending move. |
| **Open; no recorded design** | Player slapping or a separate scream action | No documented input, target, resource cost, or progression rule for a dedicated player action. Do not infer one from a voice clip or an enemy's palm attack. |
| **Open; no recorded design** | QTEs | No player QTE system or button sequence in the baseline. Boss warning beats and skippable cutscenes are existing systems, not QTEs. The Meat Hunt catalog does not currently implement custom puzzles even if a solo fallback is specified. |
| **Open; no recorded design** | Nitro | No nitro resource, scavenging, driving, or boost control is recorded. Dodge, weapon lunges, and enemy rushes are existing mechanics. |
| **Open; no recorded design** | Photobooth | No in-game photobooth, capture/share flow, or associated unlock. Store screenshots and illustrated result screens are separate. |
| **Proposed** | Hero XP | Stage-clear award schedule is recorded in Meat Hunt notes, but XP, hero levels and their rewards are not implemented. |
| **Follow-up** | Waterpark stage and boss refinements | An enclosed underground Onion Cellar repaint. Ideas include Parsnip rigging recovery, Onion slipping in its tears, leaf cues for Sprout bounces, a missed-haymaker opening for Broccoli, a racing shortcut for Radish, Pepper cooling routes, Eggplant portcullis recovery, and Celery's lever/dry strip/ring gag. These are concepts, not accepted replacement fights unless a later decision marks them current. |
| **Superseded** | Split scenery/floors and sticker limbs | Layer seams and stretched exports showed in motion; use continuous paint. Narrow ink limbs and drawn grips supersede sticker rims, squash-heavy motion, and added solid forearms/gloves. |
| **Superseded** | Turnip sumo and unarmed phase-two Carrot | Turnip is an eyepatched deck pirate with a parrot and grounded cutlass. Chieftain keeps his axe in both phases; old leaping claps no longer define the fight. |
| **Superseded** | Butter/popsicles/coolers, mixed Story cast, earlier Meat Hunt baseline | Shared red ketchup replaces stage healing variants. Only Celery's final escorts cross vegetable crews in Waterpark Story. Older Meat Hunt timings/routes may be historical playtest baselines; the eight current signatures above supersede their earlier designs. |
| **Port proposal** | Online multiplayer / Spawn | The shipped game is offline-capable local co-op. [The Spawn brief](docs/spawn-port.md) maps it to possible online rooms; that requires a native port and does not describe current multiplayer. |

## Maintaining this reference

**On each playtest:** record the exact title build and what players actually noticed. Update the relevant current section, mark a replaced rule **Superseded** or an untested concept **Proposed**, and add the concrete change to [the changelog](CHANGELOG.md) with the code. Keep case-specific tuning, measured times, story text, area authoring instructions and long playtest notes in their linked files. Do not treat a generated asset or passing simulation as family approval.

**On a handoff:** give a new chat/agent this file and the exact title build. Point it to the relevant code and prior decision links, and state what still needs a playtest. No private art studies, recovery copies, or credentials belong in the shared knowledge base. The working tree can contain newer changes than the last commit; verify the build ID before comparing.

| Need | Start here |
| --- | --- |
| Area or chapter authoring | [Waterpark decisions](docs/waterpark-decisions.md), [Meat Hunt catalog authoring](docs/meat-levels.md), [shared story renderer](src/meat/renderer.ts) |
| Core motion, controls, or tuning | [Waterpark engine](src/game/gameEngine.ts), [Meat Hunt simulation](src/meat/brawl.ts), [combat tests](tests/combat-balance.test.mjs), [controller tests](tests/controller.test.mjs) |
| Hero art and enemy props | [Hero rig](src/art/heroRig.ts), [ink grip](src/art/inkGrip.ts), [enemy weapon](src/art/enemyWeapon.ts), [offline art tests](tests/comic-art.test.mjs) |
| Asset licensing and release | [Media license](public/MEDIA-LICENSE.txt), [third-party notices](public/THIRD-PARTY-NOTICES.txt), [release handoff](docs/release.md), [README build and package instructions](README.md#test-and-build) |

**Playtest checklist:** Through normal menus, compare the same hero, weapon, and controller in Waterpark and Meat Hunt. Verify drawn feet and grips through steps, reversals, blocks, swings and KO; fill anger and let it stay full before firing. Test a nonlethal hit, a regular KO, the last regular at a gate, a flying sausage, and a boss KO while escorts are alive. Compare solo and couch co-op, pickup and revive, pause and disconnect/reconnect, skip and full-film flow, HUD and audio at gameplay scale, and portrait/landscape with appropriate input. Run `npm test` and `npm run build`; distinguish simulation/tests from screen checks and a real couch playtest.
