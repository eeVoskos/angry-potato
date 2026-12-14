// node --env-file=.env.local scripts/generate-fighter-sounds.mjs
// Re-running fills missing recordings without spending credits on existing ones.
// Select --meat-only for the original Alley, --poolside-only for its cookout fighters,
// or --film-only for just the two character voices in the opening film.
// --vocals-only and --mix-existing apply to the selected set.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { shapeAir } from './shape-air.mjs';

const cues = {
  carrot: [
    'one quick chop into a maple chopping block, a dense woody knock with a little splinter crack',
    'a worn wooden shield falls face down on garden soil, a small puff of dirt',
    'two deliberate blows of a hardwood handle against a thick timber beam, the second heavier',
  ],
  parsnip: [
    'one fast broad sweep of stiff sailcloth past the microphone, a coarse rush of air ending abruptly',
    'a coil of hemp rope drops in a soft heap on bare deck boards',
    'a thick ship rope dragged a handspan across rough deck boards then pulled taut with a dull knock',
  ],
  onion: [
    'a heavy sack of onions landing flat on packed earth, a short low thump and papery rustle',
    'a handful of crisp dry onion skins crushed in the palm and released',
    'a full wooden produce crate set down hard on a cellar floor, short hollow clunk with loose husks settling',
  ],
  sprout: [
    'a little cabbage rolled briskly across a wooden counter, a compact leafy flutter',
    'one crisp cabbage leaf folding and snapping, tiny fragments settling',
    'a broad sweep through a thick pile of stiff leaves, a deep moving rush with a crunchy finish',
  ],
  broccoli: [
    'one boxing glove hitting a leather focus mitt, close padded smack with a soft bass impact',
    'a pair of padded leather gloves dropped in a heap on a canvas mat',
    'two heavy leather boxing gloves bumped together deliberately, close muffled leather knocks',
  ],
  radish: [
    'a single running shoe pushing off loose gravel, brisk gritty scrape and scattering grit',
    'a canvas shoe sliding to a stop on dry sand, short granular scuff',
    'a boot heel grinding a handful of coarse sand into a gritty dirt path, one short rough crunch',
  ],
  turnip: [
    'one flat palm slapping a thick cotton training pad, compact low slap with a little cloth movement',
    'a bundled canvas sandbag slumps onto a straw mat, dull and weighty',
    'a single heavy barefoot sumo stomp on packed clay, a deep blunt footfall with dust shifting',
  ],
  pepper: [
    'a quick flick of a short cotton sleeve close to the microphone, just the sharp little flap of fabric',
    'a small handful of dried chili seeds scatter on stone, a brief sandy patter',
    'a fistful of dry chili pods crushed into flakes, a dense brittle crackle',
  ],
  eggplant: [
    'a hardwood practice lance jabbing a leather shield, one firm blunt tap',
    'a wooden lance falling flat onto flagstones, two uneven woody knocks',
    'a thick leather equipment bag dropped on folded canvas, a heavy muffled whump and leather settling',
  ],
  celery: [
    'arrow feathers brushing past a bow grip at release, a short feathery swish with one small wooden click',
    'a few wooden arrow shafts spilling from a leather quiver onto planks, dry irregular taps',
    'a bundle of wooden arrows drawn briskly from a leather quiver, shafts shuffle and feathers brush',
  ],
};
// A boss's two performances share a vocal character. The third is the
// much smaller reaction from a member of its crew.
const voices = {
  carrot: ['a barrel-chested Viking snorts through his nose, then gives a warm gravelly growl', 'a low gravelly grunt pushed out in one breath', 'a small raspy nasal grunt of surprise'],
  parsnip: ['a smug old pirate gives two crooked, breathy chuckles', 'one hoarse, clipped pirate effort grunt', 'a thin raspy catch of breath'],
  onion: ['a round tearful giant takes a wobbly double sniff and exhales through a stuffy nose', 'one big nasal grunt through puffed cheeks', 'a tiny startled sniffle'],
  sprout: ['a mischievous little creature gives a quick breathy giggle, then snorts', 'a quick high, scrappy exertion squeak', 'a tiny throaty squeak of surprise'],
  broccoli: ['a heavyweight boxer draws breath through his nose and gives a deep rumbling huff', 'one guttural boxer exhale through clenched teeth', 'a short breath squeezed out of a small boxer'],
  radish: ['an eager sprinter pants twice then gives a breathy snicker', 'one short sharp exhale through pursed lips', 'a single startled pant from a small winded runner'],
  turnip: ['a massive sumo plants his feet with a very low closed-mouth grunt that trails into breath', 'one deep belly grunt from a weightlifter', 'a small low-pitched grunt of surprise'],
  pepper: ['a sly impatient ninja draws air through his teeth then lets out a raspy little snarl', 'a sharp whispered exhalation through clenched teeth', 'a brief breathy hiss from a startled little creature'],
  eggplant: ['a pompous knight gives a disapproving low nasal hum and a dismissive snort', 'one restrained baritone grunt of effort', 'a little indignant nasal huff'],
  celery: ['a scheming lanky villain gives one quiet wheezy chuckle, swelling into a smug cackle', 'one taut reedy grunt trailing into a hiss of breath', 'a short pinched gasp from a surprised lanky creature'],
};
const folder = new URL('../public/audio/sfx/', import.meta.url);
function vocal(name, performance, seconds) {
  return {
    name: `vocals/${name}`, seconds,
    text: `Isolated nonverbal character vocal for a playful family game: ${performance}. One close-miked solo performer, dry and natural. Only the throat and breath; no intelligible words, dialogue, singing, instruments, impacts or background sounds.`,
  };
}
function foley(name, performance, seconds) {
  return {
    name: `fighters/${name}`, seconds,
    text: `Close-miked practical Foley recording: ${performance}. Real materials in a quiet dry room. Immediate onset, short natural decay. No pitched effects, reverb, voices or music.`,
  };
}

const waterpark = [
  ...Object.entries(cues).flatMap(([kind, prompts]) =>
    ['strike', 'out', 'boss'].map((cue, i) => foley(`${kind}-${cue}`, prompts[i], i === 2 ? .9 : .55))),
  ...Object.entries(voices).flatMap(([kind, [call, effort, hurt]]) => [
    vocal(`boss-${kind}-call`, call, 1.1),
    vocal(`boss-${kind}-effort`, effort, .55),
    vocal(`mob-${kind}-hurt`, hurt, .55),
  ]),
  vocal('potato-effort', 'one light, brisk, unvoiced puff of air through the teeth on a quick fencing lunge, like blowing a speck of dust off a counter. Immediate airy hiss, no throat tone or grunt', .5),
  vocal('potato-hurt', 'a small husky grump lets out one surprised closed-mouth grunt, soft and round', .55),
  vocal('potato-ko', 'one tired adult baritone breathing out through his nose after a strenuous lift, low chest resonance fading into an unvoiced puff of air, understated and relieved', .85),
];
const alley = [
  foley('sausage-strike', 'twist a taut sausage casing fast until it squeaks against a hot skillet, ending in a single sharp grease spit', .5),
  foley('sausage-out', 'a small cooked sausage link drops, skids squeakily across an iron pan and comes to rest with a little fading sizzle', .65),
  vocal('mob-sausage-hurt', 'one very high clipped startled yip from a wiry little sausage cook, a pinched squeal cut off by a catch of breath', .5),
  foley('burger-strike', 'a thick stack of burger patties slaps down hard on a cast iron griddle, a dense low smack immediately followed by a floppy cheese slice slapping the top', .55),
  foley('burger-out', 'a piled burger topples sideways on a wooden cutting board, two uneven patty thuds and a soft damp lettuce flap as the bun settles', .7),
  vocal('mob-burger-hurt', 'one blunt muffled grunt from a stocky cook with puffed cheeks, a short round low note stopped at the lips', .5),
  foley('baron-boss', 'a huge smokehouse chef plants a heavy oak barrel upright on flagstones, then clamps a loose iron lid onto the rim with a short resonant clank', .95),
  foley('baron-strike', 'a heavy oak barrel makes one fast committed roll across rough boards, staves knocking in quick succession, ending with a huge flat iron lid thump', .8),
  foley('baron-out', 'a laden barrel topples, strikes the floor with a deep hollow crash and bursts apart in a brief scatter of wooden staves and one bouncing iron hoop', 1.05),
  vocal('boss-baron-call', 'an immense broad-chested smokehouse chef issues a booming low gravelly chest growl swelling out of a nasal snort, then cuts it off', 1.05),
  vocal('boss-baron-effort', 'an immense broad-chested smokehouse chef drives out one short forceful bass growl through gritted teeth while heaving a barrel, ending in a rough puff', .55),
  vocal('boss-baron-hurt', 'an immense broad-chested smokehouse chef suddenly loses his breath; one surprised low gravelly bark folds into a descending hoarse exhale', .65),
];
const poolside = [
  foley('chicken-strike', 'flick two crunchy breaded wings past the mic in a fast flutter, then kick a wooden chopping board with one sharp claw tap; tiny crust crumbs rattle loose', .55),
  foley('chicken-out', 'one little fried chicken wing tumbles onto a metal picnic tray; papery feather flap, brittle crust crack and a few crumbs pattering to rest', .7),
  vocal('mob-chicken-hurt', 'a tiny startled chick gives one very short breathy, peepy squawk with a scratchy little catch at the end, like a real bird in the palm of your hand', .5),
  foley('colonel-boss', 'three crisp marching snare strokes answered by one enormous padded bass drum thump, the strutting entrance of a heavy parade marshal; just those four dry physical hits', 1.0),
  foley('colonel-strike', 'a fast drag across a taut snare skin, then a stuffed canvas sack belly-slams onto pool deck boards; a broad low drumhead whump with a sharp wooden edge', .8),
  foley('colonel-out', 'a heavy marching bass drum falls on its side with a huge blunt crash; the rim rattles twice and a dropped drumstick rolls off across wood', 1.05),
  vocal('boss-colonel-call', 'a puffed-up rooster parade colonel draws a breath and announces himself with two pompous resonant chest clucks, the second held just a little longer; low, throaty, imperious and birdlike', 1.1),
  vocal('boss-colonel-effort', 'a puffed-up rooster parade colonel heaves out one clipped forceful chest cluck through his beak as he jumps, deep and dry with a raspy attack', .55),
  vocal('boss-colonel-hurt', 'a puffed-up rooster parade colonel lets out one affronted gravelly squawk that collapses into a flustered breathy cluck; a big bird caught off guard', .65),
];
const film = [
  vocal('giant-steak-growl', 'a swaggering storybook steak giant rolls one low bass growl up through his chest, ending with a smug snort. Mischievous and theatrical', 1.05),
  vocal('mama-scream', 'a warm adult mother at a puppet-show picnic gasps, opening into one bright rising then falling scream of surprise. Playful theatrical yelp, never pained', .85),
];
const flags = new Set(process.argv.slice(2));
const cousins = [
  vocal('fries-effort', 'a cocky lanky diner cook gives two syncopated, reedy chest chuckles, the second a clipped upward whoop', .65),
  vocal('fries-hurt', 'that same wiry tenor cook gives a surprised nasal hiccup through his moustache', .5),
  vocal('fries-ko', 'a wiry tenor cook lets out a deflated, two-note descending sigh through his moustache', .75),
  vocal('crisp-effort', 'a tiny round cartoon chip makes a bright bubbling double coo ending in a delighted little squeak', .6),
  vocal('crisp-hurt', 'a tiny cartoon chip gives a soft startled high pip with a hiccupping intake of breath', .5),
  vocal('crisp-ko', 'a sleepy little cartoon chip trills a soft falsetto coo that descends into a little puff', .8),
];
const pilot = [
  foley('raid-horn', 'a single short low rustic hollow horn blast blown from a wooden longship, a brassy buzzing onset and a clean abrupt stop', .85),
  foley('raid-ready', 'a wooden haft knocked once against a round oak shield, with a crisp rattle from one metal rivet', .5),
  foley('raid-block', 'one hard knock on a thick convex oak shield with a split-second loose board rattle; deep instant attack and almost no tail', .5),
  foley('raid-throw', 'a small spinning wooden paddle passing the microphone twice in rapid succession, a soft brush of air followed by a short sharp one', .5),
  foley('raid-stick', 'a sharp axe bites into a stump with one resinous wooden crack, a dull low thock and little loose bark ticking down', .6),
  foley('raid-clap-tell', 'two slow close dry bare feet planting in soil, a soft scuff first and a heavy plant second', .65),
  foley('raid-clap', 'two broad cupped palms make one thick cartoon hand clap, very fast bright slap with a low hollow pop', .5),
  foley('chop-ready', 'a little stainless dessert spoon taps a tin jar lid twice, a bright delicate tink-tink with a tiny gap', .5),
  foley('chop-strike', 'a small wooden spoon snaps forward and launches one dry pea, a short springy clack followed by one pea ticking onto a plank', .5),
  foley('chop-out', 'a dropped teaspoon skips three uneven times on a market stall, then settles on a folded napkin', .65),
  foley('pickle-block', 'slap a thick ridged pickle flat against a chopping board, one sharp damp slap with a crunchy wooden rim; no long splash', .5),
  foley('stacker-ready', 'two big bare palms rub quickly together, ending in a compact fleshy clap', .5),
  foley('stacker-strike', 'two bare hands land at once on thick leather pads, broad low double whump with a short dry slap', .55),
  foley('stacker-out', 'two thick beanbags tumble onto a wooden deck one after the other, with a quick crisp paper rustle', .7),
  foley('baron-crash', 'a big oak barrel hits a pallet edge and stops dead, one deep hollow crash followed by the bright clatter of its metal lid bouncing away', .82),
  foley('baron-fork', 'one fast swipe of a massive metal serving fork across the rim of a cast iron skillet, short sharp scrape and two ringing tines', .62),
  vocal('sweet-effort', 'a bright warm alto gives one confident open breath, then clips it off decisively, like pushing a heavy cupboard', .5),
  vocal('sweet-hurt', 'a bright warm alto gives one surprised open rounded gasp that leaps up then down; playful and clear', .5),
  vocal('sweet-hurt-2', 'a bright warm alto gives a single startled open gasp that catches and lifts at the end', .5),
  vocal('sweet-hurt-3', 'a bright warm alto begins with a little breath and pops out one quick rounded descending gasp', .5),
  vocal('sweet-ko', 'a warm alto exhales slowly with one theatrical lilting downward sigh, softly settling into breath', .78),
  vocal('potato-hurt-2', 'a husky small baritone grump makes a single abrupt closed-mouth grunt with a breathy catch at the end', .5),
  vocal('potato-hurt-3', 'a husky small baritone grump breathes out one short descending closed-mouth grunt, dry and chesty', .5),
  vocal('mob-carrot-hurt-2', 'a little Viking with a raspy nose makes one affronted nasal grunt that bends upward briefly', .5),
  vocal('mob-carrot-hurt-3', 'a little Viking gives a quick low raspy snort with a pinched whuff of breath', .5),
  vocal('mob-chop-hurt', 'a tiny meat-market rascal gives an indignant high two-note squeak, the second note very clipped', .5),
  vocal('mob-chop-hurt-2', 'a tiny meat-market rascal gives a two-note high squeak with a quick breath between notes', .5),
  vocal('mob-chop-hurt-3', 'a tiny meat-market rascal lets out two little indignant high pips, the first lower and the second shorter', .5),
  vocal('mob-stacker-hurt', 'a huge soft round burger gives one low, rounded baffled groan through inflated cheeks, ending abruptly', .55),
];
// Stage bosses have their own prop and a recognizable wordless delivery.
const lateBosses = [
  ['shortorder', 'a steel diner spatula', 'two dry taps on a service bell', 'a spatula slapped flat on a griddle', 'a sliding clatter of steel spatulas', 'a fast, brassy-nosed short-order cook'],
  ['doubledeck', 'a drive-through serving trolley', 'a bicycle horn honk and a trolley wheel click', 'rubber trolley wheels skidding on tile', 'a tower of cafeteria trays wobbling down', 'a pompous deep-voiced burger stack'],
  ['ladle', 'a copper soup ladle', 'a ladle circling the lip of a stockpot', 'a thick splash in a steaming soup kettle', 'a copper pot lid spinning down', 'a round contralto dumpling chef with a burbling laugh'],
  ['conductor', 'a train whistle', 'one short steam whistle and a ticket punch', 'two sharp locomotive chuffs', 'a conductor cap falling onto a ringing brass bell', 'a clipped raspy railway conductor'],
  ['hock', 'a pair of ice skates', 'steel skate blades catching on ice', 'a fast skating scrape gliding to a stop', 'a sliding ice block cracking into chips', 'a breathy low ham skater with chattering teeth'],
  ['steak', 'a heavy iron grill', 'a charcoal grate rattling as the giant plants a boot', 'a broad charcoal grate slammed onto stone', 'a heavy steak landing on a board as charcoal scatters', 'a swaggering Giant Steak with a low bass rumble and smug snort'],
];
const rescue = lateBosses.flatMap(([id, prop, enter, hit, out, voice]) => [
  foley(`${id}-boss`, enter, .85), foley(`${id}-strike`, `${hit}; the sound of ${prop}`, .6),
  foley(`${id}-out`, out, .85),
  vocal(`boss-${id}-call`, `${voice} announces himself with a short musical huff`, .9),
  vocal(`boss-${id}-effort`, `${voice} gives a single emphatic exhale`, .5),
  vocal(`boss-${id}-hurt`, `${voice} gives one surprised grunt`, .5),
]);
rescue.push(
  foley('rasher-strike', 'a flexible strip of crispy bacon snapping against a chopping board', .5),
  foley('rasher-out', 'a brittle strip crumbling onto a breakfast plate', .6),
  vocal('mob-rasher-hurt', 'a skinny breakfast cook gives a scratchy nasal squeak', .5),
  foley('meatball-strike', 'a soft meatball bouncing once into thick sauce', .5),
  foley('meatball-out', 'a little breadcrumb dumpling rolling apart on a wooden tray', .6),
  vocal('mob-meatball-hurt', 'a round little dumpling gives a surprised bubbly gulp', .5),
);
const sets = { '--meat-only': alley, '--poolside-only': poolside, '--film-only': film, '--cousins-only': cousins,
  '--rescue-only': rescue, '--pilot-only': pilot };
for (const flag of flags) {
  if (!Object.hasOwn(sets, flag) && !['--vocals-only', '--mix-existing'].includes(flag)) throw new Error(`Unknown option: ${flag}`);
}
const selected = Object.keys(sets).filter(flag => flags.has(flag));
if (selected.length > 1) throw new Error('Select one fighter set at a time');
const chapter = selected.length ? sets[selected[0]] : waterpark;
const jobs = chapter.filter(({ name }) => !flags.has('--vocals-only') || name.startsWith('vocals/'));
const key = process.env.ELEVENLABS_API_KEY;
const mixExisting = flags.has('--mix-existing');
if (!mixExisting && !key) throw new Error('ELEVENLABS_API_KEY is required');

// Match the loudest 50ms, rather than making a decaying bell much louder
// than a sustained horn just because the end of its recording is quiet.
function master(bytes, vocal) {
  const pcm = execFileSync('ffmpeg', ['-v','error','-i','pipe:0','-ar','24000','-ac','1','-f','f32le','pipe:1'], { input: bytes });
  let loudest = 0;
  for (let start = 0; start + 4800 <= pcm.length; start += 2400) {
    let energy = 0;
    for (let pos = start; pos < start + 4800; pos += 4) energy += pcm.readFloatLE(pos) ** 2;
    loudest = Math.max(loudest, Math.sqrt(energy / 1200));
  }
  if (loudest < .001) throw new Error('Empty fighter cue');
  const gain = .20 / loudest;
  const trimBreath = 'aformat=channel_layouts=mono,highpass=f=55,silenceremove=start_periods=1:start_duration=0.006:start_threshold=-46dB:start_silence=0.012,';
  return execFileSync('ffmpeg', ['-v','error','-i','pipe:0','-af',`${vocal ? trimBreath : ''}volume=${gain},alimiter=limit=0.88:level=0:latency=1`,
    '-c:a','libmp3lame','-b:a','128k','-f','mp3','pipe:1'], { input: bytes });
}

for (const { name, seconds, text } of jobs) {
  const path = new URL(`${name}.mp3`, folder);
  const part = new URL(`${name}.pending`, folder);
  await mkdir(new URL('.', path), { recursive: true });
  const isVocal = name.startsWith('vocals/');
  if (mixExisting) {
    if (existsSync(path)) {
      await writeFile(part, master(await readFile(path), isVocal));
      await rename(part, path);
    }
    continue;
  }
  if (existsSync(path)) continue;
  const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_text_to_sound_v2', duration_seconds: seconds, prompt_influence: .85 }),
  });
  if (!response.ok) throw new Error(`${name}: ElevenLabs HTTP ${response.status}`);
  if (!response.headers.get('content-type')?.startsWith('audio/')) throw new Error(`Expected audio for ${name}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1500) throw new Error(`Incomplete ${name}`);
  const mixed = name === 'vocals/potato-effort' ? shapeAir(bytes, true) : master(bytes, isVocal);
  if (mixed.length < 1500) throw new Error(`Empty mastered cue: ${name}`);
  await writeFile(part, mixed);
  await rename(part, path);
  console.log(name);
}
