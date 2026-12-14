// Generate private stage masters. Pass stage IDs to regenerate selected cues
// after moving the existing masters aside. No public files are changed here.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';

const rebuild = process.argv.includes('--meat-rebuild');
const directory = new URL(rebuild ? '../release/meat-hunt-music-masters/' : '../release/elevenlabs-stage-masters/', import.meta.url);
const scores = {
  pantry: [24000, '120 BPM, 4/4', 'bawdy dockside swing', 'button accordion, brushes and slap bass',
    'Stab a two-note accordion pickup into a jaunty rising hook; answer each phrase with offbeat muted trombone.',
    'Let the trombone seize the accordion hook, with galley stomps and snare rolls behind it.'],
  meadow: [24000, '120 BPM, 6/8', 'bright acoustic country jig', 'tin whistle, mandolin and bodhrán',
    'Start with a tumbling tin-whistle turn that skips upward on the second beat; pluck a mandolin answer.',
    'Bring back the whistle tune in twin fiddles with a lively bodhrán gallop and room for each phrase to land.'],
  forest: [24000, '120 BPM, 4/4', 'woodland marimba funk', 'marimba, dry traps, bass guitar and handclaps',
    'Trade a short descending marimba riff with a slap-bass answer; put the weight on the dancing offbeats.',
    'Double the marimba riff an octave down and add a boxing-gym breakbeat, with tight handclap stops.'],
  backyard: [24000, '140 BPM, 4/4', 'brisk toy-racing ska', 'baritone sax, clipped clean guitar and bright snare',
    'Lead with a tightly syncopated baritone sax figure, three clipped honks and a long low note; answer with guitar chops.',
    'Bring the same sax figure back over double-time upstrokes and a short start-flag drum fill.'],
  greenhouse: [24000, '120 BPM, 4/4', 'playful festival percussion', 'shamisen, wooden clappers and taiko',
    'Open with a clipped shamisen question and two widely spaced woody drum answers, then repeat with a higher ending.',
    'Keep the question-and-answer tune; trade the drum answers between two sizes of taiko, leaving a conspicuous rest each time.'],
  volcano: [24000, '140 BPM, 4/4', 'stop-start garage hard rock', 'fuzz guitar, dry acoustic kit and electric bass',
    'Start with a crooked one-bar fuzz riff: three palm-muted notes, a stop, then a bent high answer.',
    'Drive the exact guitar riff over a harder kick pattern, with short drum fills in the riff’s rests.'],
  castle: [24000, '100 BPM, 4/4', 'swaggering medieval court march', 'cornett, tenor drum and plucked lute',
    'Give the cornett a proud rising fanfare that ends one note too low, over a clipped lute ostinato.',
    'Trade the crooked fanfare between low and high brass in answer phrases over a tighter marching tenor drum.'],
  colosseum: [24000, '130 BPM, 4/4', 'brass-band stadium funk', 'tuba, trumpets, snare line and handclaps',
    'Open with three short unison brass hits and a tuba break. Build a catchy call and answer around that pattern.',
    'Make the brass hits a fierce crowd-free rallying call, with marching snares and tuba fills in the gaps.'],
  'poolside-bbq-ambush': [24000, '120 BPM, 4/4', 'sunny calypso cookout groove', 'steel pan, congas, guitar chops and upright bass',
    'Start with a four-note steel-pan call followed by two clipped guitar chords. Let the congas answer the second phrase.',
    'Play the original steel-pan tune against a miniature parade snare and sharply accented trombone responses.'],
  'sausage-alley': [24000, '130 BPM, 4/4', 'brisk street-market second line', 'trombone, clarinet, sousaphone and dry snare',
    'Lead with a four-note rising-and-dipping trombone hook; let the clarinet twist a quick answer over a walking sousaphone.',
    'Keep the trombone call and reply, with barked brass stabs and heavier syncopation over a barrel-tumbling snare pattern.'],
  'greasy-griddle-diner': [24000, '140 BPM, 4/4', 'jump-blues diner combo', 'honky-tonk piano, tenor sax and walking upright bass',
    'Open with a hammered piano turnaround and a cheeky sax answer; use the same swinging figure as the refrain.',
    'Hand the piano figure to the sax with quick stop-time breaks and a snappy kit, like a cook ringing out rush orders.'],
  'drive-thru-burger-pit': [24000, '120 BPM, 4/4', 'instrumental retro go-go funk', 'muted wah guitar, clavinet, tambourine and electric bass',
    'Open with a cartoonishly elastic one-bar bass riff. Answer it with two clipped wah guitar pulses and a clavinet slide.',
    'Keep the bass riff as the hook while high clavinet and tiny brass stabs trade places on the offbeats.'],
  'bubbling-stew-cellar': [24000, '100 BPM, 4/4', 'bubbling kitchen spy jazz', 'contrabass, bassoon, vibraphone and brushed kit',
    'Use a walking bass line with an abrupt stop; the bassoon answers with a climbing hiccup figure and a bright vibes ping.',
    'Repeat the bassoon figure over a busier bass line and floor-tom bubbles, maintaining the suspense and the comic stop.'],
  'smokehouse-express': [24000, '140 BPM, 4/4', 'railroad boogie', 'harmonica, flatpicked guitar, upright bass and snare brushes',
    'Make a harmonica whistle hook over a chugging acoustic guitar figure. Answer with two little railroad syncopations.',
    'Keep the harmonica whistle hook; let a second harmonica and rattling snare answer in train-wheel time.'],
  'freezer-loading-dock': [24000, '120 BPM, 4/4', 'crisp ice-rink breakbeat', 'analog keys, tuned glass, bass guitar and real breakbeat drums',
    'Bring a staccato three-note icy glass motif in immediately, with a warm offbeat bass response and brushed snare.',
    'Repeat the glass motif in octaves against a sharper syncopated kick-and-snare break, leaving space after each motif.'],
  'charcoal-volcano-steakhouse': [24000, '120 BPM, 4/4', 'fiery fast flamenco-rock instrumental', 'nylon guitar, low brass, handclaps and cajón',
    'Open on a sharp descending flamenco guitar pattern with a two-clap reply and a short silence before it repeats.',
    'Double the falling guitar hook in low brass and add a harder cajón push. Keep the handclap reply distinct.'],
};

// Keep the eight musical identities while leaving the fight's own Foley in
// charge of telling the player when a move starts, lands and becomes safe.
const meatScores = {
  'poolside-bbq-ambush': [30000, '128 BPM, 4/4', 'poolside calypso with a tight parade reprise', 'steel pan, upright bass, congas and muted trombone',
    'Lead with a playful rising four-note steel-pan hook. Answer with lightly strummed guitar, and keep the congas spare.',
    'Give the steel-pan hook to muted trombone over a steady march bass. Do not use a snare roll, drum pickup or isolated drum hit.'],
  'sausage-alley': [30000, '132 BPM, 4/4', 'animated dockside street-band second line', 'trombone, clarinet, sousaphone and brushed kit',
    'Start with a bouncy four-note trombone call dipping at the end. Let clarinet skips answer it while the bass walks.',
    'Use the same trombone melody with clipped offbeats and a busier bass line. Keep the midrange clear and leave a bar for rests.'],
  'greasy-griddle-diner': [30000, '140 BPM, 4/4', 'fast diner jump blues', 'honky-tonk piano, tenor sax and walking bass',
    'Start on a punchy piano turnaround followed by a climbing sax reply. Keep the first phrase short enough to hum back.',
    'Play the piano turnaround on sax over stop-time piano chords. No service bell, crockery sound or cymbal crashes.'],
  'drive-thru-burger-pit': [30000, '120 BPM, 4/4', 'retro go-go funk instrumental', 'electric bass, clipped wah guitar and clavinet',
    'Start with a rubbery descending bass riff and two dry upward guitar chords. Let the clavinet answer without crowding the riff.',
    'Lead with the exact bass riff and give it a higher clavinet response, with short breaks for the bass. No beeps or horns.'],
  'bubbling-stew-cellar': [30000, '100 BPM, 4/4', 'understated kitchen spy jazz', 'low pizzicato bass, bassoon, vibraphone and brushes',
    'Begin with a low creeping bass figure and a short rising bassoon answer. Leave a pocket of silence before it repeats.',
    'Repeat the bassoon hook with livelier bass and sparse vibes. No swooshes, metallic scrapes or liquid Foley in the music.'],
  'smokehouse-express': [30000, '136 BPM, 4/4', 'acoustic railroad boogie', 'upright bass, flatpicked guitar and piano',
    'Lead with a bouncing offbeat guitar riff, answered by a short low piano lick. Use train-wheel rhythm, no train sounds.',
    'Pick up the guitar riff an octave lower and add an urgent walking bass. No whistle, chuff, bell or isolated cue-like hit.'],
  'freezer-loading-dock': [30000, '116 BPM, 4/4', 'ice-rink breakbeat instrumental', 'electric piano, round electric bass and real kit',
    'Start with three clipped electric piano notes and a bouncy offbeat bass answer. Keep the piano dry and the beat relaxed.',
    'Repeat the piano hook with a stronger syncopated bass break. No glass, cracking sounds or long reverberant tails.'],
  'charcoal-volcano-steakhouse': [30000, '126 BPM, 4/4', 'bold flamenco rock finale', 'nylon guitar, gritty electric bass, muted brass and cajon',
    'Open with a galloping downward nylon guitar phrase, a contrasting low brass answer, and a short rest.',
    'Bring back the falling guitar motif over harder bass and a driving low cajon pulse. Keep room for the carving sounds.'],
};
const collection = rebuild ? meatScores : scores;
const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('ELEVENLABS_API_KEY is required');
const requested = process.argv.slice(2).filter(arg => arg !== '--meat-rebuild');
for (const stage of requested) if (!Object.hasOwn(collection, stage)) throw new Error(`Unknown stage: ${stage}`);
await mkdir(directory, { recursive: true });

let failed = false;
let stop = false;
const stages = (requested.length ? requested : Object.keys(collection))
  .filter(stage => !existsSync(new URL(`${stage}.mp3`, directory)));
async function worker() {
  while (!stop && stages.length) {
    const stage = stages.shift();
    const [length, meter, style, instruments, trail, boss] = collection[stage];
    const chunks = [['Traversal', trail], ['Boss reprise', boss]].map(([section, direction]) => ({
      text: `[${section}]\n{${direction}}\n{Instrumental only. Start on the beat, keep the pulse, no ending fade.}`,
      duration_ms: length,
      positive_styles: [meter, style, instruments, 'short memorable melody', 'lively performance', 'instrumental only'],
      negative_styles: ['vocals', 'speech', 'cinematic drones', 'long intro'],
      context_adherence: 'high',
    }));
    try {
      const response = await fetch('https://api.elevenlabs.io/v1/music', {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model_id: 'music_v2_5', composition_plan: { chunks } }),
        signal: AbortSignal.timeout(150_000),
      });
      if (!response.ok) {
        stop = [401, 402, 403, 429].includes(response.status);
        throw new Error(`HTTP ${response.status}: ${(await response.text()).replaceAll(key, '[redacted]').slice(0, 500)}`);
      }
      const audio = Buffer.from(await response.arrayBuffer());
      if (!response.headers.get('content-type')?.startsWith('audio/') || audio.length < 100_000) {
        throw new Error('Expected a full stereo master');
      }
      await writeFile(new URL(`${stage}.mp3`, directory), audio, { flag: 'wx' });
      console.log(`${stage}: ${audio.length} bytes`);
    } catch (error) {
      console.error(`${stage}: ${error.message}`);
      failed = true;
    }
  }
}

await Promise.all([worker(), worker()]);
if (failed) process.exitCode = 1;
