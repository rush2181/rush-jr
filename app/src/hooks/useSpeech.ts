/**
 * VOICE ENGINE (web): speech-to-text with the browser's SpeechRecognition and
 * text-to-speech with speechSynthesis. Both are feature-detected: Safari exposes
 * webkitSpeechRecognition, but in a Home Screen web app on iOS it is known to be
 * unreliable (WebKit bug 321436), so callers must handle `recognitionSupported`
 * being false or a 'service-not-allowed' error and fall back to typing / keyboard dictation.
 * On the native iOS/Android build neither API exists yet (planned: expo-speech + native STT).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal typings: the Web Speech API is not in TypeScript's DOM lib for every target.
interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  const g = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null;
}

function synth(): SpeechSynthesis | null {
  return typeof globalThis.speechSynthesis === 'undefined' ? null : globalThis.speechSynthesis;
}

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': 'Microphone access was denied. Allow it in your browser settings.',
  'service-not-allowed': "Speech recognition isn't available here. Use the keyboard's dictation mic below.",
  'no-speech': "I didn't hear anything. Tap and try again.",
  'audio-capture': 'No microphone found.',
  network: 'Speech recognition needs a network connection.',
};

export type ListenResult = { transcript: string } | { error: string; code: string };

export function useSpeech(lang: string) {
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [synthesisSupported, setSynthesisSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState('');
  const recRef = useRef<Recognition | null>(null);

  // Detect after mount so the pre-rendered web page and the first client render match.
  useEffect(() => {
    setRecognitionSupported(recognitionCtor() !== null);
    setSynthesisSupported(synth() !== null);
    return () => {
      recRef.current?.abort();
      synth()?.cancel();
    };
  }, []);

  /** Listens for one utterance. Resolves with the final transcript or an error. */
  const listen = useCallback(
    () =>
      new Promise<ListenResult>((resolve) => {
        const Ctor = recognitionCtor();
        if (!Ctor) {
          resolve({ code: 'unsupported', error: ERROR_TEXT['service-not-allowed']! });
          return;
        }
        synth()?.cancel();
        const rec = new Ctor();
        rec.lang = lang;
        rec.continuous = false;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        let finalText = '';
        let failure: { code: string; error: string } | null = null;

        rec.onresult = (e) => {
          let live = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i]!;
            if (r.isFinal) finalText += r[0].transcript;
            else live += r[0].transcript;
          }
          setInterim((finalText + live).trim());
        };
        rec.onerror = (e) => {
          if (e.error === 'aborted') return;
          failure = { code: e.error, error: ERROR_TEXT[e.error] ?? `Speech recognition failed (${e.error}).` };
        };
        rec.onend = () => {
          recRef.current = null;
          setListening(false);
          setInterim('');
          const text = finalText.trim();
          if (text) resolve({ transcript: text });
          else resolve(failure ?? { code: 'no-speech', error: ERROR_TEXT['no-speech']! });
        };

        recRef.current = rec;
        setInterim('');
        setListening(true);
        try {
          rec.start();
        } catch {
          recRef.current = null;
          setListening(false);
          resolve({ code: 'start-failed', error: 'Could not start the microphone.' });
        }
      }),
    [lang],
  );

  /** Stops listening early; whatever was heard so far is still delivered. */
  const stopListening = useCallback(() => recRef.current?.stop(), []);

  const speak = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        const s = synth();
        if (!s || !text.trim()) {
          resolve();
          return;
        }
        s.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        const base = lang.split('-')[0];
        const voice = s.getVoices().find((v) => v.lang === lang) ?? s.getVoices().find((v) => v.lang.startsWith(base ?? ''));
        if (voice) u.voice = voice;
        u.onend = u.onerror = () => {
          setSpeaking(false);
          resolve();
        };
        setSpeaking(true);
        s.speak(u);
      }),
    [lang],
  );

  /** Interrupts RUSH JR. mid-sentence. */
  const stopSpeaking = useCallback(() => {
    synth()?.cancel();
    setSpeaking(false);
  }, []);

  /**
   * iOS only plays speech that starts from a user gesture. Call this inside the tap
   * handler so later replies (which arrive after a network request) can be spoken.
   */
  const unlockAudio = useCallback(() => {
    const s = synth();
    if (!s || s.speaking) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    s.speak(u);
  }, []);

  return { recognitionSupported, synthesisSupported, listening, speaking, interim, listen, stopListening, speak, stopSpeaking, unlockAudio };
}
