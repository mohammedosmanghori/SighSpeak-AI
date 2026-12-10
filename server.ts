import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata & speechConfig require v1beta)
const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const DISK_CACHE_DIR = '/tmp/signspeak-tts-cache';

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Non-fatal if temp directory creation fails
}

interface CachedAudio {
  audioBase64: string;
  mimeType: string;
}

interface QuotaCooldown {
  until: number;
  scope: 'minute' | 'day';
}

const ttsCache = new Map<string, CachedAudio>();
const MAX_CACHE_ENTRIES = 200;
const inflightTts = new Map<string, Promise<CachedAudio>>();
const modelCooldowns = new Map<string, QuotaCooldown>();

function getDiskCachePath(cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(DISK_CACHE_DIR, `${hash}.json`);
}

function getCachedTts(cacheKey: string): CachedAudio | null {
  const mem = ttsCache.get(cacheKey);
  if (mem) return mem;

  try {
    const filePath = getDiskCachePath(cacheKey);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<CachedAudio>;
      if (parsed.audioBase64 && parsed.mimeType) {
        const entry: CachedAudio = {
          audioBase64: parsed.audioBase64,
          mimeType: parsed.mimeType,
        };
        setCachedTts(cacheKey, entry, false);
        return entry;
      }
    }
  } catch {
    // Ignore corrupted cache read
  }
  return null;
}

function setCachedTts(cacheKey: string, value: CachedAudio, writeDisk = true): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(cacheKey, value);

  if (writeDisk) {
    try {
      fs.writeFileSync(getDiskCachePath(cacheKey), JSON.stringify(value), 'utf8');
    } catch {
      // Ignore disk write failure
    }
  }
}

function parseQuotaInfo(err: unknown): { isQuota: boolean; retryAfterMs: number; scope: 'minute' | 'day' } {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status: unknown }).status) : 0;
  const isQuota =
    status === 429 ||
    msg.includes('"code":429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota exceeded');

  if (!isQuota) {
    return { isQuota: false, retryAfterMs: 0, scope: 'minute' };
  }

  const isDaily = msg.includes('PerDay') || msg.includes('per day');
  let retryAfterMs = isDaily ? 15 * 60 * 1000 : 60 * 1000;

  const retryMatch = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) || msg.match(/Please retry in (\d+(?:\.\d+)?)s/i);
  if (retryMatch && retryMatch[1]) {
    const parsedSec = Math.ceil(parseFloat(retryMatch[1]));
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      retryAfterMs = parsedSec * 1000;
    }
  }

  return {
    isQuota: true,
    retryAfterMs,
    scope: isDaily ? 'day' : 'minute',
  };
}

function getSpeechStyle(language: 'en' | 'kn' | 'hi'): { style: string; voiceName: string } {
  if (language === 'kn') {
    return {
      style:
        'Speak in authentic, natural, crystal-clear native Kannada (kn-IN) pronunciation with accurate syllable stress and a warm, helpful tone. Read only the provided text.',
      voiceName: 'Kore',
    };
  }
  if (language === 'hi') {
    return {
      style:
        'Speak in authentic, natural, clear native Hindi (hi-IN) pronunciation with a warm, helpful tone. Read only the provided text.',
      voiceName: 'Kore',
    };
  }
  return {
    style:
      'Speak in clear, natural English pronunciation with a warm, helpful tone. Read only the provided text.',
    voiceName: 'Kore',
  };
}

async function synthesizeWithAvailableModel(
  rawText: string,
  language: 'en' | 'kn' | 'hi'
): Promise<{ result?: CachedAudio; quotaExhausted?: { retryAfterMs: number; scope: 'minute' | 'day' }; error?: string }> {
  if (!ttsAi) {
    return { error: 'GEMINI_API_KEY is not configured on the server.' };
  }

  const { style, voiceName } = getSpeechStyle(language);
  const now = Date.now();
  let shortestCooldown: QuotaCooldown | null = null;
  let lastErrorMessage = 'Speech generation failed.';

  for (const model of TTS_MODELS) {
    const activeCooldown = modelCooldowns.get(model);
    if (activeCooldown && activeCooldown.until > now) {
      if (!shortestCooldown || activeCooldown.until < shortestCooldown.until) {
        shortestCooldown = activeCooldown;
      }
      continue;
    }

    try {
      const response = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const audioBase64 = inlineData?.data;
      const mimeType = inlineData?.mimeType || 'audio/wav';

      if (audioBase64) {
        modelCooldowns.delete(model);
        return { result: { audioBase64, mimeType } };
      }

      lastErrorMessage = 'TTS model returned no audio data.';
    } catch (err) {
      const quota = parseQuotaInfo(err);
      if (quota.isQuota) {
        const until = Date.now() + quota.retryAfterMs;
        const cooldown: QuotaCooldown = { until, scope: quota.scope };
        modelCooldowns.set(model, cooldown);
        if (!shortestCooldown || until < shortestCooldown.until) {
          shortestCooldown = cooldown;
        }
        continue;
      }

      lastErrorMessage = err instanceof Error ? err.message : 'Speech generation failed.';
      console.warn(`Gemini TTS warning (${model}):`, lastErrorMessage);
    }
  }

  if (shortestCooldown) {
    return {
      quotaExhausted: {
        retryAfterMs: Math.max(5000, shortestCooldown.until - Date.now()),
        scope: shortestCooldown.scope,
      },
    };
  }

  return { error: lastErrorMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const lang = req.body?.language;
    const language: 'en' | 'kn' | 'hi' = lang === 'kn' || lang === 'hi' ? lang : 'en';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    if (rawText.length > 600) {
      res.status(400).json({ error: 'Text exceeds the 600-character TTS limit.' });
      return;
    }

    if (!ttsAi) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const cacheKey = `${language}:${rawText}`;
    const cached = getCachedTts(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const existingPromise = inflightTts.get(cacheKey);
    if (existingPromise) {
      try {
        const shared = await existingPromise;
        res.json(shared);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'TTS request unavailable.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    const synthPromise = synthesizeWithAvailableModel(rawText, language).then((outcome) => {
      if (outcome.result) {
        setCachedTts(cacheKey, outcome.result);
        return outcome.result;
      }
      throw outcome;
    });

    inflightTts.set(cacheKey, synthPromise);

    try {
      const audio = await synthPromise;
      res.json(audio);
    } catch (outcome) {
      const typed = outcome as {
        quotaExhausted?: { retryAfterMs: number; scope: 'minute' | 'day' };
        error?: string;
      };
      if (typed?.quotaExhausted) {
        const retrySec = Math.ceil(typed.quotaExhausted.retryAfterMs / 1000);
        res.setHeader('Retry-After', String(retrySec));
        res.status(429).json({
          quotaExceeded: true,
          scope: typed.quotaExhausted.scope,
          retryAfterMs: typed.quotaExhausted.retryAfterMs,
          error:
            typed.quotaExhausted.scope === 'day'
              ? 'Gemini TTS free-tier daily quota reached; using browser pronunciation fallback.'
              : 'Gemini TTS free-tier rate limit reached; using browser pronunciation fallback.',
        });
        return;
      }

      res.status(502).json({ error: typed?.error || 'Speech generation failed.' });
    } finally {
      inflightTts.delete(cacheKey);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SignSpeak AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
