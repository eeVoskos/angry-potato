import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shapeAir } from './shape-air.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const AUDIO_ROOT = join(PROJECT_ROOT, 'public', 'audio');

const forceRegenerate = process.argv.includes('--force');

const client = new ElevenLabsClient();

async function streamToBuffer(stream) {
  if (!stream) throw new Error('Empty audio stream returned');
  if (Buffer.isBuffer(stream)) return stream;
  if (stream instanceof Uint8Array) return Buffer.from(stream);

  const chunks = [];
  if (typeof stream.getReader === 'function') {
    const reader = stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function saveIfNeeded(relPath, generator) {
  const fullPath = join(AUDIO_ROOT, relPath);
  if (!forceRegenerate && existsSync(fullPath)) {
    console.log(`[skip] ${relPath} (already exists)`);
    return { status: 'skipped', relPath };
  }
  await mkdir(dirname(fullPath), { recursive: true });
  console.log(`[gen ] ${relPath} ...`);
  const audioStream = await generator();
  const buffer = await streamToBuffer(audioStream);
  const recording = relPath === 'sfx/swing_heavy.mp3' ? shapeAir(buffer) : buffer;
  await writeFile(fullPath, recording);
  console.log(`[done] ${relPath} (${(recording.length / 1024).toFixed(1)} KB)`);
  return { status: 'generated', relPath };
}

const MUSIC_JOBS = [
  {
    file: 'music/menu_theme.mp3',
    lengthMs: 30000,
    prompt:
      'Upbeat bouncy cartoon comedy adventure video game title screen music, quirky acoustic guitar, playful pizzicato strings, cheerful brass stabs, brisk happy drums, whimsical medieval arcade charm, instrumental loopable vibe',
  },
  {
    file: 'music/victory_fanfare.mp3',
    lengthMs: 9000,
    prompt:
      'Short joyful triumphant cartoon arcade victory fanfare jingle with bright celebration trumpets, bouncy xylophone flourish, happy drum roll, and big sparkling cymbal finish, instrumental',
  },
  {
    file: 'music/game_over.mp3',
    lengthMs: 7500,
    prompt:
      'Short comical cartoon arcade game over jingle with descending sad trombone wah-wah-wah-waaaah, goofy tuba bass note, and playful silly xylophone tumble finish, classic kid-friendly video game defeat music, instrumental',
  },
];

const SFX_JOBS = [
  {
    file: 'sfx/swing_light.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.75,
    text: 'Fast crisp cartoon melee sword whoosh swing sound effect, clean punchy air swish',
  },
  {
    file: 'sfx/swing_heavy.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.85,
    text: 'Close-miked practical Foley, one broad wooden paddle swung fast past a microphone. A single crisp rush of air with a sharp leading edge and a short soft tail, as if a heavy object just missed. Only air displacement; no human breath, grunt, voice, impact, musical tone or reverb.',
  },
  {
    file: 'sfx/hit_slice.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.8,
    text: 'Punchy crunchy cartoon vegetable chop and comic smack impact sound effect',
  },
  {
    file: 'sfx/hit_heavy.mp3',
    durationSeconds: 0.75,
    promptInfluence: 0.8,
    text: 'Close-miked Foley: a heavy wooden mallet strikes a dense canvas sandbag once. Deep short thud with a little grain movement. Dry recording, no metallic ring, electronic effects, speech or music.',
  },
  {
    file: 'sfx/hit_bat.mp3',
    durationSeconds: 0.6,
    promptInfluence: 0.85,
    text: 'Close-miked Foley: the barrel of a wooden baseball bat hits a tightly wrapped leather practice ball once. Brief sharp wooden crack, damped tail. Dry recording, no whistles, electronic effects, speech or music.',
  },
  {
    file: 'sfx/player_hurt.mp3',
    durationSeconds: 0.6,
    promptInfluence: 0.8,
    text: 'Close-miked Foley: a canvas sack of potatoes takes a single padded hit. Soft earthy bump, a moment of cloth rustle. Dry and gentle, no voice, pitched effect or music.',
  },
  {
    file: 'sfx/player_ko.mp3',
    durationSeconds: 1.2,
    promptInfluence: 0.85,
    text: 'Dramatic comical cartoon knockout spin fall whistle ending in a squishy splat thud with dizzy stars chime',
  },
  {
    file: 'sfx/shield_block.mp3',
    durationSeconds: 0.55,
    promptInfluence: 0.85,
    text: 'Metallic cartoon cooking pot lid clang deflecting a blow, bright resonant ring',
  },
  {
    file: 'sfx/jump.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.85,
    text: 'Playful bouncy cartoon spring hop jump boing sound effect',
  },
  {
    file: 'sfx/dodge.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.8,
    text: 'Quick nimble cartoon dash roll swoosh zip sound effect',
  },
  {
    file: 'sfx/anger_full.mp3',
    durationSeconds: 1.2,
    promptInfluence: 0.8,
    text: 'Comical cartoon tea kettle steam whistle rising pressure sizzle powerup ready sound',
  },
  {
    file: 'sfx/potato_explosion.mp3',
    durationSeconds: 2.0,
    promptInfluence: 0.8,
    text: 'Massive hilarious cartoon fiery super explosion boom with sizzling mash shockwave blast',
  },
  {
    file: 'sfx/pickup_heal.mp3',
    durationSeconds: 0.8,
    promptInfluence: 0.85,
    text: 'Sparkly cheerful arcade magic healing item pickup chime',
  },
  {
    file: 'sfx/ui_move.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.85,
    text: 'Crisp short playful wooden cartoon menu cursor blip tick sound',
  },
  {
    file: 'sfx/ui_select.mp3',
    durationSeconds: 0.6,
    promptInfluence: 0.85,
    text: 'Cheerful bright cartoon menu button confirm pop chime sound',
  },
  {
    file: 'sfx/ui_back.mp3',
    durationSeconds: 0.5,
    promptInfluence: 0.85,
    text: 'Soft playful descending cartoon menu back button pop sound',
  },
  {
    file: 'sfx/weapon_unlock.mp3',
    durationSeconds: 1.8,
    promptInfluence: 0.8,
    text: 'Magical sparkling cartoon video game treasure chest new weapon unlocked fanfare chime',
  },
];

async function generateMusic(prompt, musicLengthMs) {
  try {
    return await client.music.compose({
      prompt,
      musicLengthMs,
      modelId: 'music_v2_5',
      forceInstrumental: true,
    });
  } catch (err) {
    console.warn(`music_v2_5 failed (${err?.statusCode || err?.message}), retrying with music_v1...`);
    return await client.music.compose({
      prompt,
      musicLengthMs,
      modelId: 'music_v1',
      forceInstrumental: true,
    });
  }
}

async function generateSfx(job) {
  try {
    return await client.textToSoundEffects.convert({
      text: job.text,
      modelId: 'eleven_text_to_sound_v3',
      durationSeconds: job.durationSeconds,
      promptInfluence: job.promptInfluence,
    });
  } catch (err) {
    console.warn(`SFX v3 failed (${err?.statusCode || err?.message}), retrying with eleven_text_to_sound_v2...`);
    return await client.textToSoundEffects.convert({
      text: job.text,
      modelId: 'eleven_text_to_sound_v2',
      durationSeconds: job.durationSeconds,
      promptInfluence: job.promptInfluence,
    });
  }
}

async function runBatch(items, concurrency, fn) {
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = items[idx++];
      try {
        results.push(await fn(current));
      } catch (err) {
        console.error(`[FAIL] ${current.file}:`, err?.message || err);
        results.push({ status: 'failed', relPath: current.file, error: String(err?.message || err) });
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

async function main() {
  console.log('=== Angry Potato ElevenLabs Audio Asset Generator ===');
  console.log(`Generating ${SFX_JOBS.length} sound effects`);
  const sfxRes = await runBatch(SFX_JOBS, 3, (job) =>
    saveIfNeeded(job.file, () => generateSfx(job))
  );

  console.log(`Generating ${MUSIC_JOBS.length} instrumental tracks`);
  const musicRes = await runBatch(MUSIC_JOBS, 2, (job) =>
    saveIfNeeded(job.file, () => generateMusic(job.prompt, job.lengthMs))
  );

  const all = [...sfxRes, ...musicRes];
  const generated = all.filter((r) => r.status === 'generated').length;
  const skipped = all.filter((r) => r.status === 'skipped').length;
  const failed = all.filter((r) => r.status === 'failed');

  console.log(`\n=== Summary: ${generated} generated, ${skipped} skipped, ${failed.length} failed ===`);
  if (failed.length > 0) {
    console.log('Failed items:', failed);
  }
}

main().catch((err) => {
  console.error('Fatal audio generation error:', err);
  process.exitCode = 1;
});
