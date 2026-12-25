/**
 * Echoes of Christmas — Dev-Time AI Santa Voice Generator
 *
 * Generates one consistent set of MP3 voice clips for every Santa dialogue line
 * directly from `src/presentation/santa.js` (`SANTA_SCRIPTS` + `SANTA_VOICE_FILES`).
 *
 * Security:
 *   - Runs strictly during development/offline on Node.js.
 *   - NEVER embeds or reads any `VITE_*` browser environment variable.
 *   - Never invents API keys.
 *   - Preserves the user's real `public/audio/santa/ho-ho-ho.mp3` recording.
 *
 * Usage:
 *   node scripts/generate-santa-voices.mjs --dry-run
 *   OPENAI_API_KEY=... node scripts/generate-santa-voices.mjs --provider=openai
 *   ELEVENLABS_API_KEY=... ELEVENLABS_VOICE_ID=... node scripts/generate-santa-voices.mjs --provider=elevenlabs
 *
 * Optional flags:
 *   --dry-run            List clips, status, character counts, and cost estimate.
 *   --provider=openai    Provider: openai | elevenlabs (auto-detects from env).
 *   --voice=onyx         OpenAI voice name (default: onyx).
 *   --model=gpt-4o-mini-tts   OpenAI TTS model (or tts-1-hd).
 *   --force              Regenerate clips even if the MP3 already exists.
 *   --only=<clipKey>     Generate only a single matching clip key.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SANTA_SCRIPTS, SANTA_VOICE_FILES } from '../src/presentation/santa.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'audio', 'santa');
const PROTECTED_CLIPS = new Set(['greeting:ho-ho-ho']);

const BASE_SANTA_DIRECTION =
  'Speak as a warm, deep, friendly, jolly grandfatherly Santa Claus. '
  + 'Use clear, natural English storytelling with gentle pacing and natural pauses between sentences. '
  + 'Never sound robotic or rushed.';

const MOOD_DIRECTIONS = {
  title: 'Sound slightly worried about the dark village, yet warm, inviting, and hopeful at the end.',
  intro: 'Sound welcoming, cozy, and curious as you introduce the puzzle clearly.',
  hint: 'Sound patient, reassuring, and helpful, like a kind mentor guiding a friend.',
  encouragement: 'Sound delighted, proud, and gently playful.',
  reset: 'Sound warm, amused, and encouraging — never disappointed or harsh.',
  victory: 'Sound genuinely joyful, excited, and celebratory with a smile in your voice!',
  campaignVictory: 'Sound moved, glowing with Christmas wonder, warm, joyful, and triumphant.',
};

function parseArgs(argv) {
  const args = {
    dryRun: false,
    force: false,
    provider: '',
    voice: process.env.OPENAI_TTS_VOICE || 'onyx',
    model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
    elevenModel: process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2',
    only: '',
  };
  for (const raw of argv) {
    if (raw === '--dry-run' || raw === '--status') args.dryRun = true;
    else if (raw === '--force') args.force = true;
    else if (raw.startsWith('--provider=')) args.provider = raw.slice('--provider='.length).trim().toLowerCase();
    else if (raw.startsWith('--voice=')) args.voice = raw.slice('--voice='.length).trim();
    else if (raw.startsWith('--model=')) args.model = raw.slice('--model='.length).trim();
    else if (raw.startsWith('--only=')) args.only = raw.slice('--only='.length).trim();
  }
  return args;
}

function resolveMood(clipKey) {
  if (clipKey === 'title:intro') return 'title';
  if (clipKey === 'campaignVictory:victory') return 'campaignVictory';
  if (clipKey.includes('progressMelodyReset')) return 'reset';
  if (clipKey.startsWith('victory:')) return 'victory';
  if (clipKey.startsWith('hint:')) return 'hint';
  if (clipKey.startsWith('encouragement:')) return 'encouragement';
  return 'intro';
}

function collectDialogueEntries() {
  const entries = [];
  const pushEntry = (clipKey, text) => {
    const fileName = SANTA_VOICE_FILES[clipKey];
    if (!fileName || PROTECTED_CLIPS.has(clipKey)) return;
    if (typeof text !== 'string' || !text.trim()) return;
    const mood = resolveMood(clipKey);
    entries.push({
      clipKey,
      fileName,
      outPath: path.join(OUT_DIR, fileName),
      text: text.trim(),
      mood,
      instructions: `${BASE_SANTA_DIRECTION} ${MOOD_DIRECTIONS[mood] || ''}`.trim(),
    });
  };

  pushEntry('title:intro', SANTA_SCRIPTS.title?.intro);
  for (const [levelId, script] of Object.entries(SANTA_SCRIPTS)) {
    if (levelId === 'title' || levelId === 'victory') continue;
    pushEntry(`intro:${levelId}`, script.intro);
    pushEntry(`hint:${levelId}`, script.hint);
    for (const [tag, line] of Object.entries(script)) {
      if (tag.startsWith('progress')) {
        pushEntry(`encouragement:${levelId}:${tag}`, line);
      }
    }
    pushEntry(`victory:${levelId}`, script.victory);
  }
  pushEntry('campaignVictory:victory', SANTA_SCRIPTS.victory?.victory);
  return entries;
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

async function synthesizeOpenAI(entry, args) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('Missing OPENAI_API_KEY in environment.');

  const body = {
    model: args.model,
    voice: args.voice,
    input: entry.text,
    response_format: 'mp3',
  };
  if (args.model === 'gpt-4o-mini-tts') {
    body.instructions = entry.instructions;
  }

  const resp = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    throw new Error(`OpenAI TTS HTTP ${resp.status}: ${detail.slice(0, 200)}`);
  }
  return Buffer.from(await resp.arrayBuffer());
}

async function synthesizeElevenLabs(entry, args) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey) throw new Error('Missing ELEVENLABS_API_KEY in environment.');
  if (!voiceId) throw new Error('Missing ELEVENLABS_VOICE_ID in environment.');

  const stability = entry.mood === 'victory' || entry.mood === 'campaignVictory' ? 0.42 : 0.56;
  const style = entry.mood === 'victory' || entry.mood === 'campaignVictory' ? 0.48 : 0.30;

  const resp = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: entry.text,
        model_id: args.elevenModel,
        voice_settings: {
          stability,
          similarity_boost: 0.78,
          style,
          use_speaker_boost: true,
        },
      }),
    }
  );
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs TTS HTTP ${resp.status}: ${detail.slice(0, 200)}`);
  }
  return Buffer.from(await resp.arrayBuffer());
}

function detectProvider(requested) {
  if (requested === 'openai' || requested === 'elevenlabs') return requested;
  if (process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID) return 'elevenlabs';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return '';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let entries = collectDialogueEntries();
  if (args.only) {
    entries = entries.filter((e) => e.clipKey === args.only || e.fileName === args.only);
    if (entries.length === 0) {
      console.error(`No dialogue clip matched --only=${args.only}`);
      process.exitCode = 1;
      return;
    }
  }

  let totalChars = 0;
  let existingCount = 0;
  let missingCount = 0;

  const rows = [];
  for (const entry of entries) {
    const exists = await fileExists(entry.outPath);
    if (exists) existingCount += 1;
    else missingCount += 1;
    totalChars += entry.text.length;
    rows.push({ ...entry, exists });
  }

  console.log(`Echoes of Christmas — Santa Voice Generator`);
  console.log(`Output folder: ${OUT_DIR}`);
  console.log(`Protected real recording kept untouched: ho-ho-ho.mp3`);
  console.log(`Dialogue clips: ${rows.length} (${existingCount} present, ${missingCount} missing)`);
  console.log(`Total characters: ${totalChars}`);
  console.log(`Approx OpenAI tts-1-hd cost (~$0.03/1k chars): $${((totalChars / 1000) * 0.03).toFixed(2)}`);
  console.log('');

  if (args.dryRun) {
    for (const row of rows) {
      const flag = row.exists ? '[OK]' : '[MISSING]';
      console.log(`${flag.padEnd(10)} ${row.fileName.padEnd(36)} (${row.mood}, ${row.text.length} chars)`);
    }
    return;
  }

  const provider = detectProvider(args.provider);
  if (!provider) {
    console.error('No TTS provider credentials configured in environment.');
    console.error('Set OPENAI_API_KEY (for OpenAI TTS) OR ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID (for ElevenLabs).');
    console.error('Run with --dry-run to inspect all dialogue lines without calling an API.');
    process.exitCode = 1;
    return;
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  console.log(`Using provider: ${provider}`);

  let generated = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.exists && !args.force) {
      skipped += 1;
      console.log(`[SKIP] ${row.fileName} (already exists)`);
      continue;
    }
    const audioBuffer = provider === 'elevenlabs'
      ? await synthesizeElevenLabs(row, args)
      : await synthesizeOpenAI(row, args);
    await fs.writeFile(row.outPath, audioBuffer);
    generated += 1;
    console.log(`[SAVED] ${row.fileName} (${audioBuffer.length} bytes)`);
  }

  console.log(`\nDone. Generated: ${generated}, Skipped: ${skipped}.`);
}

main().catch((err) => {
  console.error('Santa voice generation failed:', err.message);
  process.exitCode = 1;
});
