import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Mic, MicOff, Volume2 } from 'lucide-react';
import { AppSettings, SignDefinition, SpeechLanguage } from '../types/signspeak';
import { CONVERSATIONAL_PHRASES, LANGUAGE_META, matchSpeechToSigns } from '../utils/translator';
import {
  createSpeechRecognizer,
  speakText,
  speakTrilingualSequence,
  SpeechRecognitionLike,
  stopSpeech,
} from '../utils/speech';
import { SignPoseSVG } from './SignPoseSVG';

interface ReverseSpeechModuleProps {
  vocabulary: SignDefinition[];
  settings: AppSettings;
}

const SAMPLE_PROMPTS: Record<SpeechLanguage, string[]> = {
  en: ['Hello please help', 'I am fine', 'Thank you good', 'Water please', 'Good morning'],
  kn: ['ನಮಸ್ಕಾರ, ದಯವಿಟ್ಟು ಸಹಾಯ ಮಾಡಿ', 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ', 'ಧನ್ಯವಾದಗಳು, ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ', 'ದಯವಿಟ್ಟು ನೀರು ಕೊಡಿ', 'ನೀವು ಹೇಗಿದ್ದೀರಾ?'],
  hi: ['नमस्ते कृपया मदद', 'मैं ठीक हूँ', 'धन्यवाद अच्छा', 'कृपया पानी', 'आप कैसे हैं?'],
};

export const ReverseSpeechModule: React.FC<ReverseSpeechModuleProps> = ({
  vocabulary,
  settings,
}) => {
  const [spokenLang, setSpokenLang] = useState<SpeechLanguage>(settings.outputLanguage);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechInfo, setSpeechInfo] = useState<string | null>(null);
  const recognizerRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = useMemo(() => createSpeechRecognizer() !== null, []);

  useEffect(() => {
    return () => {
      try {
        recognizerRef.current?.stop();
      } catch {
        // ignore
      }
      stopSpeech();
    };
  }, []);

  const startListening = () => {
    setSpeechError(null);
    const recognizer = createSpeechRecognizer();
    if (!recognizer) {
      setSpeechError(
        'Browser Speech Recognition is unavailable here (supported in Chrome/Edge). Type or click a sample phrase below to translate across English, Kannada, and Hindi.'
      );
      return;
    }

    recognizer.lang = LANGUAGE_META[spokenLang].recognitionBcp47;
    recognizer.continuous = true;
    recognizer.interimResults = true;

    recognizer.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const item = event.results[i];
        if (item.isFinal) {
          finalChunk += `${item[0].transcript} `;
        } else {
          interimChunk += item[0].transcript;
        }
      }
      if (finalChunk) {
        setTranscript((prev) => `${prev} ${finalChunk}`.trim());
      }
      setInterimText(interimChunk);
    };

    recognizer.onerror = (ev) => {
      if (ev.error === 'not-allowed') {
        setSpeechError('Microphone permission was denied. Enable mic access in browser settings.');
      } else if (ev.error !== 'aborted') {
        setSpeechError(`Speech recognition error (${ev.error}). You can also type directly below.`);
      }
      setListening(false);
    };

    recognizer.onend = () => {
      setListening(false);
      setInterimText('');
    };

    recognizerRef.current = recognizer;
    try {
      recognizer.start();
      setListening(true);
    } catch (err) {
      setSpeechError(err instanceof Error ? err.message : 'Unable to start microphone.');
      setListening(false);
    }
  };

  const stopListening = () => {
    try {
      recognizerRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
    setInterimText('');
  };

  const combinedInput = `${transcript} ${interimText}`.trim();
  const matchResult = useMemo(
    () => matchSpeechToSigns(combinedInput, vocabulary, spokenLang),
    [combinedInput, vocabulary, spokenLang]
  );

  // Use conversational match if present, otherwise sign-matched trilingual summary
  const activeTranslation = matchResult.conversationalMatch ?? (
    matchResult.matchedTokens.length > 0 ? matchResult.translatedSummary : null
  );

  const speakTranslated = (lang: SpeechLanguage) => {
    if (!activeTranslation) return;
    setSpeechInfo(null);
    speakText({
      text:
        lang === 'kn'
          ? activeTranslation.kn
          : lang === 'hi'
          ? activeTranslation.hi
          : activeTranslation.en,
      fallbackPhoneticText:
        lang === 'kn'
          ? activeTranslation.knRoman
          : lang === 'hi'
          ? activeTranslation.hiRoman
          : undefined,
      language: lang,
      voiceUri: settings.speechVoiceUri,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      onInfo: (msg) => setSpeechInfo(msg),
      onError: (err) => setSpeechError(err),
    });
  };

  const speakAllThree = () => {
    if (!activeTranslation) return;
    setSpeechInfo(null);
    speakTrilingualSequence(
      [
        { text: activeTranslation.en, language: 'en' },
        { text: activeTranslation.kn, fallbackPhoneticText: activeTranslation.knRoman, language: 'kn' },
        { text: activeTranslation.hi, fallbackPhoneticText: activeTranslation.hiRoman, language: 'hi' },
      ],
      {
        voiceUri: settings.speechVoiceUri,
        rate: settings.speechRate,
        volume: settings.speechVolume,
        onInfo: (msg) => setSpeechInfo(msg),
        onError: (err) => setSpeechError(err),
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Speech Translation & Reverse Sign Mode
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Speak or type in English, Kannada, or Hindi to translate across all three languages and view matching sign-language guides.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => {
                if (listening) stopListening();
                setSpokenLang(lang);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                spokenLang === lang
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {LANGUAGE_META[lang].label} ({LANGUAGE_META[lang].nativeLabel})
            </button>
          ))}
        </div>
      </div>

      {/* Microphone & Input Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Voice / Text Input ({LANGUAGE_META[spokenLang].nativeLabel})
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {LANGUAGE_META[spokenLang].recognitionBcp47}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!listening ? (
              <button
                type="button"
                onClick={startListening}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>Start Microphone ({LANGUAGE_META[spokenLang].nativeLabel})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                <MicOff className="w-4 h-4" />
                <span>Stop Listening</span>
              </button>
            )}

            {transcript && (
              <button
                type="button"
                onClick={() => {
                  setTranscript('');
                  setInterimText('');
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {!speechSupported && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Web Speech Recognition API is not supported in this browser. Type phrases below or click a quick sample to translate across English, Kannada, and Hindi.
              </span>
            </div>
          )}

          {speechError && (
            <p className="text-xs text-rose-500 dark:text-rose-400">{speechError}</p>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Recognized or Typed Phrase
            </label>
            <textarea
              rows={3}
              value={combinedInput}
              onChange={(e) => {
                setInterimText('');
                setTranscript(e.target.value);
              }}
              placeholder={`Speak or type in ${LANGUAGE_META[spokenLang].label}...`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">Quick sample phrases:</p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS[spokenLang].map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    setInterimText('');
                    setTranscript(phrase);
                  }}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 hover:border-blue-500/50 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          {/* Trilingual Speech Translation Output */}
          {activeTranslation && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  English · ಕನ್ನಡ · हिन्दी Speech Translation
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => speakTranslated(l)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-200/70 dark:bg-slate-800 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-blue-600 hover:text-white cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{LANGUAGE_META[l].nativeLabel}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={speakAllThree}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-[11px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>All 3</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">English: </span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {activeTranslation.en}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Kannada: </span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300">
                    {activeTranslation.kn}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                    ({activeTranslation.knRoman})
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Hindi: </span>
                  <span className="font-semibold text-violet-700 dark:text-violet-300">
                    {activeTranslation.hi}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                    ({activeTranslation.hiRoman})
                  </span>
                </div>
              </div>

              {speechInfo && (
                <p className="text-[11px] text-blue-600 dark:text-blue-300 leading-relaxed">
                  {speechInfo}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Visual Sign Sequence Output & Phrasebook */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Visual Sign Guide Sequence
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {matchResult.matchedTokens.length} matched
              </span>
            </div>

            {matchResult.matchedTokens.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {matchResult.conversationalMatch
                    ? 'Conversational speech translation ready (no direct sign cards for these words)'
                    : 'Waiting for supported vocabulary input'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Visual sign cards render only for words mapped in our {vocabulary.length}-sign vocabulary. Unmapped words are explicitly flagged below.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {matchResult.matchedTokens.map((item, idx) => (
                  <div
                    key={`${item.sign.id}-${idx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 flex items-center gap-4"
                  >
                    <div className="shrink-0 rounded-xl bg-slate-900 border border-slate-800 p-2">
                      <SignPoseSVG
                        visual={item.sign.visual}
                        label={item.sign.name}
                        className="w-20 h-20"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Step {idx + 1} · Spoken: “{item.spokenWord}”
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {item.sign.name}
                      </h3>
                      <p className="text-xs text-blue-600 dark:text-blue-300">
                        {item.sign.translations.kn} · {item.sign.translations.hi}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.sign.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {matchResult.unmatchedWords.length > 0 && !matchResult.conversationalMatch && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                <span className="font-semibold">Not in supported sign vocabulary: </span>
                <span>{matchResult.unmatchedWords.join(', ')}</span>
              </div>
            )}
          </div>

          {/* Everyday Trilingual Speech Phrasebook */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Quick Speech Phrasebook (English · ಕನ್ನಡ · हिन्दी)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CONVERSATIONAL_PHRASES.slice(0, 6).map((p) => (
                <button
                  key={p.en}
                  type="button"
                  onClick={() => {
                    setInterimText('');
                    setTranscript(
                      spokenLang === 'kn' ? p.kn : spokenLang === 'hi' ? p.hi : p.en
                    );
                  }}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-blue-500/50 p-3 space-y-0.5 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {p.en}
                  </p>
                  <p className="text-xs text-blue-600 dark:text-blue-300">
                    {p.kn} · {p.hi}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
