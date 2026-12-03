export const VOICE_LANGUAGE_CHAIN = ['en-ZA', 'en-GB', 'en-US'] as const;

export type VoiceErrorCode =
  | 'not-supported'
  | 'not-allowed'
  | 'no-speech'
  | 'no-match'
  | 'network'
  | 'audio-capture'
  | 'aborted'
  | 'busy'
  | 'timeout'
  | 'unknown';

export interface VoiceRecognitionCallbacks {
  onStart?: (language: string) => void;
  onPartialResult?: (text: string) => void;
  onFinalTranscript: (transcript: string, languageUsed: string) => void;
  onError: (code: VoiceErrorCode, friendlyMessage: string) => void;
  onEnd?: () => void;
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onnomatch: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function mapSpeechErrorMessage(rawCode: string): {
  code: VoiceErrorCode;
  message: string;
} {
  switch (rawCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'not-allowed',
        message:
          'Microphone permission was denied. Click the lock or microphone icon in your browser address bar (or Site Settings) to allow microphone access, then try again — or keep typing your items.',
      };
    case 'no-speech':
      return {
        code: 'no-speech',
        message:
          'No speech was heard. Tap the mic to try again, or type your items above.',
      };
    case 'no-match':
    case 'nomatch':
      return {
        code: 'no-match',
        message:
          "Didn't catch any grocery items clearly. Please try again or type your items.",
      };
    case 'network':
      return {
        code: 'network',
        message:
          'Voice recognition hit a network issue. Check your connection and retry, or keep typing.',
      };
    case 'audio-capture':
      return {
        code: 'audio-capture',
        message:
          'No working microphone was found on this device. You can keep typing your list normally.',
      };
    case 'aborted':
      return {
        code: 'aborted',
        message:
          'Voice input was interrupted before finishing. Tap the mic to try again, or type your items.',
      };
    case 'busy':
      return {
        code: 'busy',
        message: 'Microphone is busy right now. Please wait a second and tap again.',
      };
    case 'not-supported':
    case 'language-not-supported':
      return {
        code: 'not-supported',
        message:
          'Voice input is not available on this device or browser. You can type your grocery list anytime.',
      };
    case 'timeout':
      return {
        code: 'timeout',
        message:
          'Listening timed out waiting for speech. Tap the mic to try again, or type your items.',
      };
    default:
      return {
        code: 'unknown',
        message:
          'Could not start voice input right now. You can retry or type your items.',
      };
  }
}

export class VoiceRecognitionController {
  private recognition: SpeechRecognitionLike | null = null;
  private langIndex = 0;
  private isListening = false;
  private isReleased = false;
  private userRequestedStop = false;
  private sawError = false;
  private noMatchTriggered = false;
  private finalSegments: string[] = [];
  private latestInterim = '';
  private silenceTimer: number | null = null;
  private maxDurationTimer: number | null = null;
  private readonly callbacks: VoiceRecognitionCallbacks;

  constructor(callbacks: VoiceRecognitionCallbacks) {
    this.callbacks = callbacks;
  }

  public get active(): boolean {
    return this.isListening;
  }

  public start(): boolean {
    if (this.isReleased) return false;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      const mapped = mapSpeechErrorMessage('not-supported');
      this.callbacks.onError(mapped.code, mapped.message);
      return false;
    }

    if (this.isListening || this.recognition) {
      return false;
    }

    this.langIndex = 0;
    this.finalSegments = [];
    this.latestInterim = '';
    this.userRequestedStop = false;
    this.sawError = false;
    this.noMatchTriggered = false;

    return this.startWithCurrentLanguage(Ctor);
  }

  private startWithCurrentLanguage(Ctor: SpeechRecognitionCtor): boolean {
    if (this.isReleased) return false;
    this.clearTimers();

    const language =
      VOICE_LANGUAGE_CHAIN[this.langIndex] || VOICE_LANGUAGE_CHAIN[0];

    try {
      const rec = new Ctor();
      rec.lang = language;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (this.isReleased) {
          try {
            rec.abort();
          } catch {
            // ignore
          }
          return;
        }
        this.isListening = true;
        this.armTimers();
        this.callbacks.onStart?.(language);
      };

      rec.onresult = (event) => {
        if (this.isReleased) return;
        this.armTimers();

        const finals: string[] = [];
        let interim = '';

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result?.[0]?.transcript?.trim() || '';
          if (!text) continue;
          if (result.isFinal) {
            finals.push(text);
          } else {
            interim = interim ? `${interim} ${text}` : text;
          }
        }

        if (finals.length > 0) {
          this.finalSegments = finals;
        }
        this.latestInterim = interim;

        const combinedLive = [...this.finalSegments, this.latestInterim]
          .filter(Boolean)
          .join(' ')
          .trim();
        this.callbacks.onPartialResult?.(combinedLive);
      };

      rec.onnomatch = () => {
        if (this.isReleased) return;
        this.noMatchTriggered = true;
      };

      rec.onerror = (event) => {
        if (this.isReleased) return;
        const errCode = event?.error || 'unknown';

        // Automatic fallback: en-ZA -> en-GB -> en-US when device lacks language pack
        if (
          errCode === 'language-not-supported' &&
          this.langIndex + 1 < VOICE_LANGUAGE_CHAIN.length
        ) {
          this.langIndex += 1;
          this.detachListeners(rec);
          try {
            rec.abort();
          } catch {
            // ignore
          }
          this.startWithCurrentLanguage(Ctor);
          return;
        }

        if (errCode === 'aborted' && this.userRequestedStop) {
          return;
        }

        this.sawError = true;
        this.isListening = false;
        this.clearTimers();
        const mapped = mapSpeechErrorMessage(errCode);
        this.callbacks.onError(mapped.code, mapped.message);
      };

      rec.onend = () => {
        this.clearTimers();
        const wasListening = this.isListening;
        this.isListening = false;
        this.detachListeners(rec);
        if (this.recognition === rec) {
          this.recognition = null;
        }

        if (this.isReleased) return;

        const transcript = [...this.finalSegments, this.latestInterim]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (!this.sawError) {
          if (transcript) {
            this.callbacks.onFinalTranscript(transcript, language);
          } else if (this.noMatchTriggered) {
            const mapped = mapSpeechErrorMessage('no-match');
            this.callbacks.onError(mapped.code, mapped.message);
          } else if (wasListening) {
            const mapped = mapSpeechErrorMessage('no-speech');
            this.callbacks.onError(mapped.code, mapped.message);
          }
        }

        this.callbacks.onEnd?.();
      };

      this.recognition = rec;
      this.isListening = true;
      rec.start();
      return true;
    } catch (err) {
      this.isListening = false;
      this.clearTimers();
      this.recognition = null;
      const errName = err instanceof Error ? err.name : '';
      const mapped = mapSpeechErrorMessage(
        errName === 'InvalidStateError' ? 'busy' : 'unknown'
      );
      this.callbacks.onError(mapped.code, mapped.message);
      return false;
    }
  }

  public stop(): void {
    this.userRequestedStop = true;
    this.clearTimers();
    if (!this.recognition) {
      this.isListening = false;
      return;
    }
    try {
      this.recognition.stop();
    } catch {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.isListening = false;
    }
  }

  public release(): void {
    this.isReleased = true;
    this.userRequestedStop = true;
    this.clearTimers();
    if (this.recognition) {
      this.detachListeners(this.recognition);
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.isListening = false;
  }

  private detachListeners(rec: SpeechRecognitionLike): void {
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onnomatch = null;
    rec.onend = null;
  }

  private armTimers(): void {
    this.clearTimers();

    // If user stays completely silent for 12s, close cleanly with timeout / no-speech
    this.silenceTimer = window.setTimeout(() => {
      if (!this.isListening || this.isReleased) return;
      const hasAnyText = Boolean(
        [...this.finalSegments, this.latestInterim].join('').trim()
      );
      if (!hasAnyText) {
        this.sawError = true;
        this.userRequestedStop = true;
        try {
          this.recognition?.abort();
        } catch {
          // ignore
        }
        this.isListening = false;
        const mapped = mapSpeechErrorMessage('timeout');
        this.callbacks.onError(mapped.code, mapped.message);
        this.callbacks.onEnd?.();
      } else {
        this.stop();
      }
    }, 12000);

    // Hard session ceiling (45s) so Android mic hardware is never left open indefinitely
    this.maxDurationTimer = window.setTimeout(() => {
      if (this.isListening && !this.isReleased) {
        this.stop();
      }
    }, 45000);
  }

  private clearTimers(): void {
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.maxDurationTimer !== null) {
      window.clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }
  }
}
