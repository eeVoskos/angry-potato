// node --env-file=.env.local scripts/generate-fighter-sounds.mjs
// Re-running fills missing recordings without spending credits on existing ones.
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
const vocalJobs = [];
function addVocal(name, performance, seconds) {
  vocalJobs.push({
    name: `vocals/${name}`, seconds,
    text: `Isolated nonverbal character vocal for a playful family game: ${performance}. One close-miked solo performer, dry and natural. Only the throat and breath; no intelligible words, dialogue, singing, instruments, impacts or background sounds.`,
  });
}
for (const [kind, [call, effort, hurt]] of Object.entries(voices)) {
  addVocal(`boss-${kind}-call`, call, 1.1);
  addVocal(`boss-${kind}-effort`, effort, .55);
  addVocal(`mob-${kind}-hurt`, hurt, .55);
}
addVocal('potato-effort', 'one light, brisk, unvoiced puff of air through the teeth on a quick fencing lunge, like blowing a speck of dust off a counter. Immediate airy hiss, no throat tone or grunt', .5);
addVocal('potato-hurt', 'a small husky grump lets out one surprised closed-mouth grunt, soft and round', .55);
addVocal('potato-ko', 'one tired adult baritone breathing out through his nose after a strenuous lift, low chest resonance fading into an unvoiced puff of air, understated and relieved', .85);

const jobs = process.argv.includes('--vocals-only') ? [] : Object.entries(cues).flatMap(([kind, prompts]) =>
  ['strike', 'out', 'boss'].map((cue, i) => ({
    name: `fighters/${kind}-${cue}`, seconds: i === 2 ? .9 : .55,
    text: `Close-miked practical Foley recording: ${prompts[i]}. Real materials in a quiet dry room. Immediate onset, short natural decay. No pitched effects, reverb, voices or music.`,
  })),
);
jobs.push(...vocalJobs);
const key = process.env.ELEVENLABS_API_KEY;
const mixExisting = process.argv.includes('--mix-existing');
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
  if (!response.ok) throw new Error(`${name}: ElevenLabs ${response.status}: ${await response.text()}`);
  if (!response.headers.get('content-type')?.startsWith('audio/')) throw new Error(`Expected audio for ${name}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1500) throw new Error(`Incomplete ${name}`);
  const mixed = name === 'vocals/potato-effort' ? shapeAir(bytes, true) : master(bytes, isVocal);
  if (mixed.length < 1500) throw new Error(`Empty mastered cue: ${name}`);
  await writeFile(part, mixed);
  await rename(part, path);
  console.log(name);
}
