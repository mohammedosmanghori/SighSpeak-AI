import { SpeechLanguage } from '../types/signspeak';
import { LANGUAGE_META } from './translator';

// Module-level retention prevents Chromium GC from dropping SpeechSynthesisUtterance mid-speech
const activeUtterances = new Set<SpeechSynthesisUtterance>();
let pendingSpeakTimer: number | null = null;

// Neural TTS (/api/tts) playback state & LRU + persistent browser cache
let speechRequestSeq = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let neuralTtsCooldownUntil = 0;
const clientAudioCache = new Map<string, string>();
const MAX_CLIENT_AUDIO_CACHE = 120;
const PERSISTENT_AUDIO_CACHE_NAME = 'signspeak-tts-v1';

function setClientCachedAudio(key: string, dataUrl: string): void {
  if (clientAudioCache.size >= MAX_CLIENT_AUDIO_CACHE) {
    const oldest = clientAudioCache.keys().next().value;
    if (oldest) clientAudioCache.delete(oldest);
  }
  clientAudioCache.set(key, dataUrl);
}

function getPersistentCacheRequest(cacheKey: string): string {
  return `/__tts-cache__/${encodeURIComponent(cacheKey)}`;
}

async function readPersistentAudioCache(cacheKey: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(PERSISTENT_AUDIO_CACHE_NAME);
    const match = await cache.match(getPersistentCacheRequest(cacheKey));
    if (!match) return null;
    const text = await match.text();
    if (text.startsWith('data:audio/')) {
      setClientCachedAudio(cacheKey, text);
      return text;
    }
  } catch {
    // Ignore Cache API errors in restricted contexts
  }
  return null;
}

async function writePersistentAudioCache(cacheKey: string, dataUrl: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(PERSISTENT_AUDIO_CACHE_NAME);
    await cache.put(
      getPersistentCacheRequest(cacheKey),
      new Response(dataUrl, { headers: { 'Content-Type': 'text/plain' } })
    );
  } catch {
    // Ignore storage quota or Cache API errors
  }
}

export const VOICE_PRESET_EN = 'preset:en';
export const VOICE_PRESET_KN = 'preset:kn';
export const VOICE_PRESET_HI = 'preset:hi';

export function getVoicePresetLanguage(uri?: string): SpeechLanguage | null {
  if (uri === VOICE_PRESET_EN) return 'en';
  if (uri === VOICE_PRESET_KN) return 'kn';
  if (uri === VOICE_PRESET_HI) return 'hi';
  return null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function hasNativeVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  lang: SpeechLanguage
): boolean {
  const prefix = lang === 'en' ? 'en' : lang === 'kn' ? 'kn' : 'hi';
  return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
}

export function sortSpeechVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const rank = (lang: string): number => {
    const l = lang.toLowerCase();
    if (l.startsWith('kn')) return 0;
    if (l.startsWith('en-in')) return 1;
    if (l.startsWith('en')) return 2;
    if (l.startsWith('hi')) return 3;
    return 4;
  };
  return [...voices].sort((a, b) => {
    const diff = rank(a.lang) - rank(b.lang);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function formatVoiceOptionLabel(v: SpeechSynthesisVoice): string {
  const l = v.lang.toLowerCase();
  const tag = l.startsWith('kn')
    ? 'Kannada'
    : l.startsWith('hi')
    ? 'Hindi'
    : l.startsWith('en')
    ? 'English'
    : v.lang;
  return `[${tag}] ${v.name} (${v.lang})`;
}

export function findBestVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  lang: SpeechLanguage,
  preferredUri?: string,
  preferIndianEnglish = false
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (preferredUri && !getVoicePresetLanguage(preferredUri)) {
    const exactPreferred = voices.find((v) => v.voiceURI === preferredUri);
    if (exactPreferred && exactPreferred.lang.toLowerCase().startsWith(lang)) {
      return exactPreferred;
    }
  }

  const targetPrefix = lang === 'en' ? 'en' : lang === 'kn' ? 'kn' : 'hi';
  const targetExact = LANGUAGE_META[lang].bcp47.toLowerCase();

  // Prefer localService voices first because remote cloud voices can stall in sandboxed iframes
  const localVoices = voices.filter((v) => v.localService);
  const pools = localVoices.length > 0 ? [localVoices, voices] : [voices];

  for (const pool of pools) {
    if (lang === 'en' && preferIndianEnglish) {
      const enIn = pool.find((v) => v.lang.toLowerCase() === 'en-in');
      if (enIn) return enIn;
    }

    const exact = pool.find((v) => v.lang.toLowerCase() === targetExact);
    if (exact) return exact;

    const prefixMatch = pool.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
    if (prefixMatch) return prefixMatch;
  }

  return null;
}

const KANNADA_SCRIPT_TO_TTS: Record<string, string> = {
  'ನಮಸ್ಕಾರ': 'nuhmas kaara',
  'ನೀವು': 'neevoo',
  'ಹೇಗಿದ್ದೀರಾ': 'hay ghiddeeraa',
  'ಹೇಗಿದ್ದೀರಿ': 'hay ghiddeeri',
  'ಧನ್ಯವಾದಗಳು': 'dhunyah vaadah galoo',
  'ದಯವಿಟ್ಟು': 'duhyuh vittoo',
  'ಕ್ಷಮಿಸಿ': 'kshameesee',
  'ಹೌದು': 'howdoo',
  'ಇಲ್ಲ': 'illah',
  'ತುಂಬಾ': 'toombaa',
  'ಚೆನ್ನಾಗಿದೆ': 'chennaa ghiday',
  'ಚೆನ್ನಾಗಿದ್ದೇನೆ': 'chennaa ghiddaynay',
  'ಚೆನ್ನಾಗಿಲ್ಲ': 'chennaa ghillah',
  'ಒಳ್ಳೆಯದು': 'ollay yuhdoo',
  'ಕೆಟ್ಟದು': 'kettuhdoo',
  'ನಾನು': 'naanoo',
  'ನನಗೆ': 'nuhnahgay',
  'ನನ್ನ': 'nunnah',
  'ನನ್ನನ್ನು': 'nunnunnoo',
  'ನಿನ್ನನ್ನು': 'ninnunnoo',
  'ನಿಮಗೆ': 'nimuhgay',
  'ನಿಮ್ಮ': 'nimmah',
  'ನಿಮ್ಮನ್ನು': 'nimmunnoo',
  'ಪ್ರೀತಿಸುತ್ತೇನೆ': 'preetisoot taynay',
  'ಶಾಂತಿ': 'shaantee',
  'ಸರಿ': 'suhree',
  'ಸಹಾಯ': 'sahaayah',
  'ಮಾಡಿ': 'maadee',
  'ಮಾಡುತ್ತೇನೆ': 'maadoot taynay',
  'ನಿಲ್ಲಿಸಿ': 'nillisee',
  'ನಿಲ್ಲಿಸುತ್ತಿದ್ದೇನೆ': 'nillisoot tiddaynay',
  'ನೀರು': 'neeroo',
  'ಕೊಡಿ': 'kodee',
  'ಕೊಟ್ಟಿದ್ದಕ್ಕೆ': 'kottiddukkay',
  'ಬೇಕು': 'baykoo',
  'ಬೇಡ': 'baydah',
  'ಕರೆ': 'kahray',
  'ಲೋಟ': 'lotah',
  'ಒಂದು': 'ondoo',
  'ಎರಡು': 'ehruhdoo',
  'ಮೂರು': 'mooroo',
  'ನಾಲ್ಕು': 'naalkoo',
  'ಎಲ್ಲವೂ': 'elluhvoo',
  'ಪರಿಸ್ಥಿತಿ': 'paristhitee',
  'ಆರೋಗ್ಯ': 'aarogyah',
  'ಒಪ್ಪುತ್ತೇನೆ': 'oppoot taynay',
  'ಒಪ್ಪಿಗೆ': 'oppigay',
  'ಇದೆ': 'iday',
  'ಈಗ': 'eegah',
  'ಶುಭೋದಯ': 'shoobhodayah',
  'ಶುಭ': 'shoobhah',
  'ಮುಂಜಾನೆ': 'moonjaanay',
  'ಮಧ್ಯಾಹ್ನ': 'mudhyaahnah',
  'ಸಂಜೆ': 'sunjay',
  'ರಾತ್ರಿ': 'raatree',
  'ಹೆಸರು': 'hesaroo',
  'ಏನು': 'aynoo',
  'ಭೇಟಿಯಾಗಿ': 'bhaytiyaa ghee',
  'ಸಂತೋಷವಾಯಿತು': 'santoshavaa yitoo',
  'ನಿಧಾನವಾಗಿ': 'nidhaanavaa ghee',
  'ಮಾತನಾಡಿ': 'maatanaadee',
  'ಅರ್ಥವಾಗಲಿಲ್ಲ': 'arthavaagha lillah',
  'ಕೇಳಿ': 'kaylee',
  'ನಿಮಿಷ': 'nimishah',
  'ಕಾಯಿರಿ': 'kaayiree',
  'ಆಸ್ಪತ್ರೆ': 'aaspatray',
  'ಎಲ್ಲಿದೆ': 'elliday',
  'ವೈದ್ಯರ': 'vaidyarah',
  'ಹೃತ್ಪೂರ್ವಕ': 'hrutpoorvakah',
  'ಸ್ವಾಗತ': 'swaagatah',
  'ಹೋಗಿ': 'hoghee',
  'ಬರುತ್ತೇನೆ': 'baroot taynay',
  'ಜಾಗರೂಕರಾಗಿರಿ': 'jaagarookaraa ghiree',
  'ಸಿದ್ಧವಾಗಿದೆ': 'siddhavaa ghiday',
  'ಸೈನ್': 'sign',
  'ಸ್ಪೀಕ್': 'speak',
  'ಎಐ': 'A I',
  'ಎ': 'A',
  'ಎಲ್': 'L',
  'ಸಿ': 'C',
  'ವೈ': 'Y',
};

const KANNADA_IND_VOWELS: Record<string, string> = {
  'ಅ': 'uh',
  'ಆ': 'aa',
  'ಇ': 'i',
  'ಈ': 'ee',
  'ಉ': 'u',
  'ಊ': 'oo',
  'ಋ': 'ru',
  'ಎ': 'eh',
  'ಏ': 'ay',
  'ಐ': 'ai',
  'ಒ': 'oh',
  'ಓ': 'o',
  'ಔ': 'ow',
};

const KANNADA_CONSONANTS: Record<string, string> = {
  'ಕ': 'k',
  'ಖ': 'kh',
  'ಗ': 'g',
  'ಘ': 'gh',
  'ಙ': 'ng',
  'ಚ': 'ch',
  'ಛ': 'chh',
  'ಜ': 'j',
  'ಝ': 'jh',
  'ಞ': 'ny',
  'ಟ': 't',
  'ಠ': 'th',
  'ಡ': 'd',
  'ಢ': 'dh',
  'ಣ': 'n',
  'ತ': 't',
  'ಥ': 'th',
  'ದ': 'd',
  'ಧ': 'dh',
  'ನ': 'n',
  'ಪ': 'p',
  'ಫ': 'ph',
  'ಬ': 'b',
  'ಭ': 'bh',
  'ಮ': 'm',
  'ಯ': 'y',
  'ರ': 'r',
  'ಲ': 'l',
  'ವ': 'v',
  'ಶ': 'sh',
  'ಷ': 'sh',
  'ಸ': 's',
  'ಹ': 'h',
  'ಳ': 'l',
};

const KANNADA_MATRAS: Record<string, string> = {
  'ಾ': 'aa',
  'ಿ': 'i',
  'ೀ': 'ee',
  'ು': 'oo',
  'ೂ': 'oo',
  'ೃ': 'ru',
  'ೆ': 'eh',
  'ೇ': 'ay',
  'ೈ': 'ai',
  'ೊ': 'oh',
  'ೋ': 'o',
  'ೌ': 'ow',
};

function transliterateKannadaWord(word: string): string {
  const exact = KANNADA_SCRIPT_TO_TTS[word];
  if (exact) return exact;

  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (KANNADA_IND_VOWELS[ch]) {
      out += KANNADA_IND_VOWELS[ch];
      continue;
    }
    const cons = KANNADA_CONSONANTS[ch];
    if (cons) {
      const next = chars[i + 1];
      if (next === '್') {
        out += cons;
        i += 1;
      } else if (next && KANNADA_MATRAS[next]) {
        const matra = KANNADA_MATRAS[next];
        const isWordEnd = i + 1 === chars.length - 1;
        // Prevent English TTS soft-g before e/i and -ti/-mi ambiguities
        if (cons === 'g' && (matra === 'i' || matra === 'ee' || matra === 'eh' || matra === 'ay')) {
          out += `gh${isWordEnd && matra === 'i' ? 'ee' : matra}`;
        } else if (isWordEnd && matra === 'i') {
          out += `${cons}ee`;
        } else {
          out += cons + matra;
        }
        i += 1;
      } else {
        const isWordEnd = i === chars.length - 1;
        out += cons + (isWordEnd ? 'ah' : 'uh');
      }
      continue;
    }
    if (ch === 'ಂ') {
      out += 'm';
    } else if (ch === 'ಃ') {
      out += 'ha';
    } else {
      out += ch;
    }
  }
  return out;
}

function toKannadaTtsPhonetics(text: string): string {
  // Collapse redundant "ಎ (A)" -> "A" etc. before word mapping
  const preCleaned = text
    .replace(/ಎ\s*\(A\)/g, 'Letter A')
    .replace(/ಎಲ್\s*\(L\)/g, 'Letter L')
    .replace(/ಸಿ\s*\(C\)/g, 'Letter C')
    .replace(/ವೈ\s*\(Y\)/g, 'Letter Y');

  return preCleaned.replace(/[\u0C80-\u0CFF]+/g, (knWord) => transliterateKannadaWord(knWord));
}

function normalizePhoneticForTts(input: string): string {
  return input
    .replace(/ā/g, 'aa')
    .replace(/Ā/g, 'Aa')
    .replace(/ī/g, 'ee')
    .replace(/Ī/g, 'Ee')
    .replace(/ū/g, 'oo')
    .replace(/Ū/g, 'Oo')
    .replace(/ṭ/g, 't')
    .replace(/Ṭ/g, 'T')
    .replace(/ḍ/g, 'd')
    .replace(/Ḍ/g, 'D')
    .replace(/ḷ/g, 'l')
    .replace(/Ḷ/g, 'L')
    .replace(/ṇ/g, 'n')
    .replace(/Ṇ/g, 'N')
    .replace(/ṣ/g, 'sh')
    .replace(/Ṣ/g, 'Sh')
    .replace(/ś/g, 'sh')
    .replace(/Ś/g, 'Sh')
    .replace(/ṛ/g, 'ri')
    .replace(/Ṛ/g, 'Ri');
}

export interface SpeakOptions {
  text: string;
  fallbackPhoneticText?: string;
  language: SpeechLanguage;
  voiceUri?: string;
  rate?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onInfo?: (info: string) => void;
  onError?: (err: string) => void;
}

function buildUtterance(options: SpeakOptions, voices: SpeechSynthesisVoice[]): {
  utterance: SpeechSynthesisUtterance;
  usedPhoneticFallback: boolean;
} {
  const matchedVoice = findBestVoiceForLanguage(voices, options.language, options.voiceUri);
  const hasKannadaScript = /[\u0C80-\u0CFF]/.test(options.text);
  const needsPhoneticFallback =
    options.language !== 'en' &&
    !matchedVoice &&
    (options.language === 'kn' ? hasKannadaScript || Boolean(options.fallbackPhoneticText?.trim()) : Boolean(options.fallbackPhoneticText?.trim()));

  let spokenText = options.text.trim();
  if (needsPhoneticFallback) {
    if (options.language === 'kn' && hasKannadaScript) {
      spokenText = toKannadaTtsPhonetics(options.text.trim());
    } else if (options.fallbackPhoneticText?.trim()) {
      spokenText = normalizePhoneticForTts(options.fallbackPhoneticText.trim());
    }
  }

  const utterance = new SpeechSynthesisUtterance(spokenText);

  if (matchedVoice) {
    utterance.voice = matchedVoice;
    utterance.lang = matchedVoice.lang;
  } else if (needsPhoneticFallback || options.language === 'en') {
    const enVoice =
      findBestVoiceForLanguage(voices, 'en', options.voiceUri, needsPhoneticFallback) ||
      voices.find((v) => v.localService && v.default) ||
      voices.find((v) => v.default) ||
      voices[0];

    if (enVoice) {
      utterance.voice = enVoice;
      utterance.lang = enVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }
  } else {
    utterance.lang = LANGUAGE_META[options.language].bcp47;
  }

  utterance.rate = Math.max(0.5, Math.min(2.0, options.rate ?? 1));
  utterance.volume = Math.max(0, Math.min(1, options.volume ?? 1));
  return { utterance, usedPhoneticFallback: needsPhoneticFallback };
}

function scheduleSpeechQueue(action: () => void): void {
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }

  const synth = window.speechSynthesis;
  const needsCancelDelay = synth.speaking || synth.pending;

  if (needsCancelDelay) {
    synth.cancel();
    // Chrome/Chromium silently drops speak() if called synchronously in the same tick as cancel()
    pendingSpeakTimer = window.setTimeout(() => {
      pendingSpeakTimer = null;
      if (synth.paused) synth.resume();
      action();
    }, 80);
  } else {
    if (synth.paused) synth.resume();
    action();
  }
}

function stopActiveAudioOnly(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  activeUtterances.clear();
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

function shouldUseNeuralTts(
  language: SpeechLanguage,
  voices: SpeechSynthesisVoice[],
  voiceUri?: string
): boolean {
  if (voiceUri && !getVoicePresetLanguage(voiceUri)) {
    const explicit = voices.find((v) => v.voiceURI === voiceUri);
    if (explicit && explicit.lang.toLowerCase().startsWith(language)) {
      return false;
    }
  }
  // Always prefer neural native Kannada when available on server (unless user picked a native kn-IN OS voice)
  if (language === 'kn') return true;
  // Use neural Hindi when no native hi-IN OS voice is installed
  if (language === 'hi' && !hasNativeVoiceForLanguage(voices, 'hi')) return true;
  // Use neural English only if browser reports 0 OS voices
  if (language === 'en' && voices.length === 0) return true;
  return false;
}

async function tryPlayNeuralTts(options: SpeakOptions, seq: number): Promise<boolean> {
  const clean = options.text.trim();
  const cacheKey = `${options.language}:${clean}`;
  let dataUrl = clientAudioCache.get(cacheKey) ?? (await readPersistentAudioCache(cacheKey)) ?? undefined;

  if (seq !== speechRequestSeq) return true;

  if (!dataUrl) {
    // Respect server rate-limit / daily-quota cooldown before attempting a network TTS request
    if (Date.now() < neuralTtsCooldownUntil) {
      return false;
    }

    const controller = new AbortController();
    activeAbortController = controller;
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, language: options.language }),
        signal: controller.signal,
      });

      if (seq !== speechRequestSeq) return true; // superseded
      if (!res.ok) {
        if (res.status === 429 || res.status === 503) {
          let retryMs = res.status === 429 ? 60_000 : 120_000;
          try {
            const errBody = (await res.json()) as {
              retryAfterMs?: number;
              scope?: 'minute' | 'day';
              error?: string;
            };
            if (typeof errBody.retryAfterMs === 'number' && errBody.retryAfterMs > 0) {
              const capMs = errBody.scope === 'day' ? 15 * 60 * 1000 : 120 * 1000;
              retryMs = Math.min(capMs, Math.max(10_000, errBody.retryAfterMs));
            }
            if (errBody.error) {
              options.onInfo?.(errBody.error);
            }
          } catch {
            // ignore JSON parse failure
          }
          neuralTtsCooldownUntil = Date.now() + retryMs;
        }
        return false;
      }

      const payload = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!payload.audioBase64) return false;

      dataUrl = `data:${payload.mimeType || 'audio/wav'};base64,${payload.audioBase64}`;
      setClientCachedAudio(cacheKey, dataUrl);
      void writePersistentAudioCache(cacheKey, dataUrl);
    } catch {
      if (controller.signal.aborted || seq !== speechRequestSeq) {
        return true;
      }
      return false;
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  if (seq !== speechRequestSeq) return true;

  return new Promise<boolean>((resolve) => {
    const audio = new Audio(dataUrl);
    audio.playbackRate = Math.max(0.5, Math.min(2.0, options.rate ?? 1));
    audio.volume = Math.max(0, Math.min(1, options.volume ?? 1));
    activeAudioEl = audio;

    let started = false;
    audio.onplay = () => {
      if (seq !== speechRequestSeq) return;
      if (!started) {
        started = true;
        options.onStart?.();
      }
    };

    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (seq === speechRequestSeq) {
        options.onEnd?.();
      }
      resolve(true);
    };

    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (!started) {
        resolve(false);
      } else {
        if (seq === speechRequestSeq) options.onEnd?.();
        resolve(true);
      }
    };

    audio.play().catch(() => {
      if (activeAudioEl === audio) activeAudioEl = null;
      resolve(false);
    });
  });
}

function speakViaWebSpeech(options: SpeakOptions, seq: number): boolean {
  if (!isSpeechSynthesisSupported()) {
    options.onError?.('Speech synthesis is not supported in this browser.');
    options.onEnd?.();
    return false;
  }

  scheduleSpeechQueue(() => {
    if (seq !== speechRequestSeq) return;
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const { utterance, usedPhoneticFallback } = buildUtterance(options, voices);

    activeUtterances.add(utterance);
    let started = false;

    if (usedPhoneticFallback) {
      options.onInfo?.(
        `Playing phonetic ${LANGUAGE_META[options.language].label} pronunciation via browser voice.`
      );
    }

    const watchdog = window.setTimeout(() => {
      if (!started && !synth.speaking && seq === speechRequestSeq) {
        activeUtterances.delete(utterance);
        if (voices.length === 0) {
          options.onError?.(
            'Speech engine reported 0 available OS voices in this browser environment.'
          );
        } else {
          options.onError?.(
            'Browser speech engine did not start audio playback. Check that tab/device audio is unmuted and click Speak again.'
          );
        }
        options.onEnd?.();
      }
    }, 1800);

    utterance.onstart = () => {
      started = true;
      window.clearTimeout(watchdog);
      if (seq === speechRequestSeq) options.onStart?.();
    };

    utterance.onend = () => {
      window.clearTimeout(watchdog);
      activeUtterances.delete(utterance);
      if (seq === speechRequestSeq) options.onEnd?.();
    };

    utterance.onerror = (ev) => {
      window.clearTimeout(watchdog);
      activeUtterances.delete(utterance);
      if (ev.error !== 'interrupted' && ev.error !== 'canceled' && seq === speechRequestSeq) {
        options.onError?.(`Speech output error (${ev.error}).`);
      }
      if (seq === speechRequestSeq) options.onEnd?.();
    };

    synth.speak(utterance);
  });

  return true;
}

export function speakText(options: SpeakOptions): boolean {
  const clean = options.text.trim();
  if (!clean) {
    options.onError?.('No text available to speak.');
    return false;
  }

  speechRequestSeq += 1;
  const mySeq = speechRequestSeq;
  stopActiveAudioOnly();

  const voices = getAvailableVoices();
  if (shouldUseNeuralTts(options.language, voices, options.voiceUri)) {
    void (async () => {
      const ok = await tryPlayNeuralTts(options, mySeq);
      if (!ok && mySeq === speechRequestSeq) {
        speakViaWebSpeech(options, mySeq);
      }
    })();
    return true;
  }

  return speakViaWebSpeech(options, mySeq);
}

export function speakTrilingualSequence(
  items: Array<{
    text: string;
    fallbackPhoneticText?: string;
    language: SpeechLanguage;
  }>,
  config: {
    voiceUri?: string;
    rate?: number;
    volume?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onInfo?: (info: string) => void;
    onError?: (err: string) => void;
  }
): boolean {
  const valid = items.filter((item) => item.text.trim().length > 0);
  if (valid.length === 0) return false;

  speechRequestSeq += 1;
  const mySeq = speechRequestSeq;
  stopActiveAudioOnly();

  void (async () => {
    for (let idx = 0; idx < valid.length; idx += 1) {
      if (mySeq !== speechRequestSeq) return;
      const item = valid[idx];

      await new Promise<void>((resolve) => {
        const voices = getAvailableVoices();
        const itemOpts: SpeakOptions = {
          text: item.text,
          fallbackPhoneticText: item.fallbackPhoneticText,
          language: item.language,
          voiceUri: config.voiceUri,
          rate: config.rate,
          volume: config.volume,
          onStart: () => {
            if (idx === 0 && mySeq === speechRequestSeq) {
              config.onStart?.();
            }
          },
          onInfo: (info) => {
            if (mySeq === speechRequestSeq) config.onInfo?.(info);
          },
          onError: (err) => {
            if (mySeq === speechRequestSeq) config.onError?.(err);
          },
          onEnd: () => resolve(),
        };

        if (shouldUseNeuralTts(item.language, voices, config.voiceUri)) {
          void (async () => {
            const ok = await tryPlayNeuralTts(itemOpts, mySeq);
            if (!ok && mySeq === speechRequestSeq) {
              speakViaWebSpeech(itemOpts, mySeq);
            }
          })();
        } else {
          speakViaWebSpeech(itemOpts, mySeq);
        }
      });
    }

    if (mySeq === speechRequestSeq) {
      config.onEnd?.();
    }
  })();

  return true;
}

export function pauseSpeech(): void {
  if (activeAudioEl && !activeAudioEl.paused) {
    activeAudioEl.pause();
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.pause();
  }
}

export function resumeSpeech(): void {
  if (activeAudioEl && activeAudioEl.paused) {
    void activeAudioEl.play().catch(() => {});
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.resume();
  }
}

export function stopSpeech(): void {
  speechRequestSeq += 1;
  stopActiveAudioOnly();
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string; confidence: number };
    };
  };
}

export function createSpeechRecognizer(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  return new Ctor();
}
