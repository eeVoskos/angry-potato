// Generate private boss Foley masters (entrance, attack tell, impact, KO).
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const descriptions = {
  carrot: ['a short two-blast wooden war horn', 'an axe haft taps a round oak shield', 'a padded wooden shield hits the ground with a thick thock', 'a shield drops and wobbles on packed earth'],
  parsnip: ['a shipboard bell rings once, then two boots plant on deck', 'a rope pulls taut through a wooden block with two creaks', 'a hardwood belaying pin lands flat across a deck board', 'a rope coil and a wooden pulley spill onto the deck'],
  onion: ['a cellar winch ratchets twice and drops its latch', 'a small barrel rocks on wood with a hollow double knock', 'a butter churn hits flagstones, one broad hollow wooden hit', 'a wooden barrel falls on its side and its hoops rattle to a stop'],
  sprout: ['three hollow wooden toy blocks trip over each other with a jaunty rhythm', 'a stiff cabbage leaf folds with two sharp ticks', 'a padded basket lands upside down on dry leaves', 'a small wicker basket collapses into a soft rustling pile of leaves'],
  broccoli: ['a brass boxing bell rings once, then two gloves bump', 'two leather boxing gloves touch with a quick padded double tap', 'a hard boxing glove hits a padded leather mitt with a short low smack', 'a thick body-sized canvas training bag slumps onto a sprung boxing mat'],
  radish: ['a tiny spring-wound toy racer clicks down a starting rail', 'a starting gate ratchets and a shoe scuffs the grit', 'a rubber racing tire grabs and skids past close on dry gravel', 'a wooden toy car slides out and spills its wheels across bare boards'],
  turnip: ['a sparse wooden clapper strike and one big bare foot planting on clay', 'two deliberate bamboo clapper knocks with a short gap', 'two broad bare palms strike a firm straw-wrapped pad together', 'a heavy straw practice bale drops on its side with a resonant earthy thump'],
  pepper: ['a brazen metal brazier door slides shut and a few coals crackle', 'a flint scrapes once, then three tiny charcoal crackles', 'a fast dry burst from a small brazier, with a clay rim knock', 'a clay coal pot tips over and dry coals clatter briefly over stone'],
  eggplant: ['a training lance taps a stone guard post, then one tight suit-of-armor step', 'two quick clicks of a lance head passing a hinged steel guard', 'a wooden tournament lance strikes a shallow steel shield with a short scrape', 'a single heavy suit of plate armor settles in a brief clatter on flagstone'],
  celery: ['a pool referee whistle chirps twice and a small wave hits the deck', 'two taut bowstring ticks with a tiny rising whistle', 'a dense short pool wave slaps a wooden bridge, ending sharply', 'a big waterlogged inflatable drops into a pool and deflates into a short rush of bubbles'],
  colonel: ['a tight parade snare triplet followed by one low bass drum', 'a quick rising snare drag that cuts off cleanly', 'one close hard marching bass drum strike with a little wooden rim knock', 'a parade drum drops flat and a loose drumstick bounces twice'],
  baron: ['a deep barrel lid clacks onto its rim and an iron hoop ticks once', 'a loose barrel hoop rattles twice over a deep wooden creak', 'an oak barrel hits a pallet with a compact wooden thump', 'a full oak barrel topples, bursting into short woody cracks and a bouncing hoop'],
  shortorder: ['a countertop diner service bell rings twice', 'a steel spatula taps the griddle twice, the second tap lower', 'a broad steel spatula lands flat on a cast iron griddle with one brief bright slap', 'a short falling clatter of pans and steel spatulas onto a rubber floor mat'],
  doubledeck: ['one squeeze-bulb trolley horn and a serving-cart caster lock', 'a metal serving cart wheel jamb clicks twice and the rubber squeaks', 'a heavy stack of serving trays bumps a rubber trolley bumper', 'a wobbling stack of thin cafeteria trays slides and crashes down on tile'],
  ladle: ['a copper soup ladle taps the rim of a large stockpot and broth gives one low bubble', 'a big ladle scrapes twice against the rim of a copper pot', 'a thick scoop of broth splashes hard in a metal stockpot and strikes the rim', 'a copper pot lid spins down and comes to rest on a stone counter'],
  conductor: ['a miniature steam whistle peeps and a railway ticket punch clicks', 'two tight mechanical railway chuffs like a valve about to open', 'a short compressed steam release ends on a steel coupling knock', 'a wooden brake handle falls and knocks a single brass railway bell'],
  hock: ['a steel skate blade rings against a rail before catching ice', 'two precise skate-edge scratches separated by a pause', 'a sharp skate stop throws a very short spray of ice crystals', 'a sliding block of lake ice cracks and settles into a few bright chips'],
  steak: ['one heavy boot plants beside a charcoal grate, rattling it twice', 'iron grill teeth rack forward with a low metallic ratchet', 'a heavy iron grill hits stone with one blunt clang and a pinch of coals', 'a heavy cast-iron grate falls with a deep crash as charcoal scatters'],
};

const parts = [['entrance', .95], ['tell', .5], ['impact', .55], ['out', .9]];
const rebuild = process.argv.includes('--meat-rebuild');
const directory = new URL(rebuild ? '../release/meat-hunt-foley-masters/' : '../release/elevenlabs-boss-masters/', import.meta.url);
const patterns = {
  'boss-colonel-beat': 'one tight dry snare-stick rim tap, very short and sharply defined, no following hit',
  'boss-baron-beat': 'one very quick wooden barrel bumper strike with a taut metal spring twang immediately attached',
  'boss-shortorder-beat': 'a single ceramic plate smacks the tile and breaks in a crisp burst',
  'boss-doubledeck-beat': 'a taut soft spring quickly uncoils, with one round rubbery pop',
  'boss-ladle-beat': 'a metal ladle scrapes once and sticks with a sticky glop in a pot of thick stew',
  'boss-conductor-beat': 'a mechanical railway switch lever locks into its notch, a crisp double click',
  'boss-hock-beat': 'a hairline crack in lake ice spreads with a fast, thin dry snap',
  'boss-steak-beat': 'iron carving fork tines ring as they catch on a cast iron serving plate, short and bright',
};
const crews = {
  'poolside-bbq-ambush': ['corn kernels scatter from a paper cup onto a wooden deck', 'a picnic tray swings with a hollow wooden clack', 'two wings flap sharply into one dense padded thump'],
  'sausage-alley': ['a wooden spoon snaps and a single dry pea ticks on a market plank', 'a pickle shield slaps onto a cutting board with a woody rim', 'two padded palms hit together in a compact, low double slap'],
  'greasy-griddle-diner': ['a small wire fry basket snaps forward and dry fries brush a counter', 'a metal sheet pan slaps a towel-covered counter once', 'two broad oven mitts hit the sides of a diner griddle'],
  'drive-thru-burger-pit': ['a paper order ticket snaps like a stiff playing card', 'a rubber bumper hits a metal delivery shelf with a short spring bounce', 'two heavy burger patties land one after the other on a paper tray'],
  'bubbling-stew-cellar': ['a few dry peppercorns skip across a copper lid', 'a heavy copper stockpot lid thunks into its rim', 'a round stuffed sack bumps softly into thick stew'],
  'smokehouse-express': ['a hand ticket punch clicks over a tiny short steam valve puff', 'a compact riveted boiler plate clangs once', 'a thick canvas luggage sack hits the inside of a wooden freight car'],
  'freezer-loading-dock': ['a frozen scoop cracks against a hard rim and ice chips patter', 'the edge of an ice pane taps a rubber stop', 'one quick skate scrape with a short dry grain of ice'],
  'charcoal-volcano-steakhouse': ['a few dry charcoal embers crackle as they scatter onto slate', 'a cast-iron grill plate drops flat on thick cloth', 'tongs skip tightly across a dry iron grate and settle with a blunt tap'],
};
const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('ELEVENLABS_API_KEY is required');
const requested = process.argv.slice(2).filter(arg => arg !== '--meat-rebuild');
const jobsByName = rebuild ? {
  ...patterns,
  ...Object.fromEntries(Object.entries(crews).flatMap(([stage, cues]) =>
    ['light', 'guard', 'bruiser'].map((role, i) => [`crew-${stage}-${role}`, cues[i]]))),
} : Object.fromEntries(Object.entries(descriptions).flatMap(([id, cues]) =>
  parts.map(([cue], index) => [`${id}-${cue}`, cues[index]])));
const jobs = (requested.length ? requested.flatMap(id => Object.keys(jobsByName).filter(name => name === id || name.startsWith(`${id}-`))) :
  Object.keys(jobsByName)).map(name => ({
  name, seconds: rebuild ? .52 : parts.find(([cue]) => name.endsWith(`-${cue}`))[1], action: jobsByName[name],
})).filter(job => !existsSync(new URL(`${job.name}.mp3`, directory)));
for (const id of requested) {
  if (!Object.keys(jobsByName).some(name => name === id || name.startsWith(`${id}-`))) throw new Error(`Unknown cue: ${id}`);
}
await mkdir(directory, { recursive: true });

async function generate(job) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_id: 'eleven_text_to_sound_v3',
        duration_seconds: job.seconds,
        prompt_influence: .85,
        text: `One close-miked practical sound cue: ${job.action}. Immediate onset, short controlled decay and a dry room. The sound of the described object only. No speech, voice, grunts, animals, background music, narration or synthesized sci-fi effects.`,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.ok) {
      const audio = Buffer.from(await response.arrayBuffer());
      if (!response.headers.get('content-type')?.startsWith('audio/') || audio.length < 1500) {
        throw new Error('Expected a complete audio cue');
      }
      await writeFile(new URL(`${job.name}.mp3`, directory), audio, { flag: 'wx' });
      console.log(job.name);
      return;
    }
    const detail = (await response.text()).replaceAll(key, '[redacted]');
    if (response.status === 429 && /concurren/i.test(detail) && attempt < 6) {
      await delay(5_000);
      continue;
    }
    throw new Error(`HTTP ${response.status}: ${detail.slice(0, 350)}`);
  }
}

let failed = false;
async function worker() {
  while (!failed && jobs.length) {
    const job = jobs.shift();
    try {
      await generate(job);
    } catch (error) {
      console.error(`${job.name}: ${error.message}`);
      failed = true;
    }
  }
}

await Promise.all([worker(), worker()]);
if (failed) process.exitCode = 1;
