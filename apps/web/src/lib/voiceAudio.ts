/**
 * KallOS High-Fidelity Audio & Dynamic Voice Engine Controller
 * Supports dynamic TTS blob playback with request cancellation, stale-response prevention,
 * pause/resume, resource cleanup, and telecom sound effects.
 */

export interface DynamicSpeechResult {
  blob: Blob;
  provider?: string;
  language?: string;
  fallbackUsed?: boolean;
  latencyMs?: number;
}

export interface SpeakDynamicOptions {
  dedupeKey?: string;
  onLoading?: (loading: boolean) => void;
  onStart?: (meta: { provider?: string; language?: string; fallbackUsed?: boolean; latencyMs?: number }) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export class VoiceAudioManager {
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private ringAudio: HTMLAudioElement | null = null;
  private activeAbortController: AbortController | null = null;
  private activeRequestSeq = 0;
  private inFlightDedupeKey: string | null = null;

  private cleanupCurrentAudio(): void {
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  /**
   * Synthesize and play dynamic speech from an async fetcher (e.g. /api/v1/voice/tts).
   * Prevents duplicate concurrent calls, cancels superseded requests, and ignores stale responses.
   */
  async speakDynamic(
    fetcher: (signal: AbortSignal) => Promise<DynamicSpeechResult>,
    options: SpeakDynamicOptions = {}
  ): Promise<boolean> {
    if (options.dedupeKey && this.inFlightDedupeKey === options.dedupeKey) {
      return false;
    }

    this.activeRequestSeq += 1;
    const mySeq = this.activeRequestSeq;

    if (this.activeAbortController) {
      this.activeAbortController.abort();
    }
    this.cleanupCurrentAudio();

    const controller = new AbortController();
    this.activeAbortController = controller;
    this.inFlightDedupeKey = options.dedupeKey || null;
    options.onLoading?.(true);

    try {
      const result = await fetcher(controller.signal);

      if (mySeq !== this.activeRequestSeq || controller.signal.aborted) {
        return false;
      }

      if (!result.blob || result.blob.size === 0) {
        throw new Error('Received empty audio response');
      }

      const objectUrl = URL.createObjectURL(result.blob);
      this.currentObjectUrl = objectUrl;
      const audio = new Audio(objectUrl);
      this.currentAudio = audio;

      audio.onended = () => {
        if (mySeq === this.activeRequestSeq) {
          this.cleanupCurrentAudio();
          options.onEnd?.();
        }
      };

      audio.onerror = () => {
        if (mySeq === this.activeRequestSeq) {
          this.cleanupCurrentAudio();
          options.onError?.('Browser failed to decode audio stream');
          options.onEnd?.();
        }
      };

      options.onLoading?.(false);
      options.onStart?.({
        provider: result.provider,
        language: result.language,
        fallbackUsed: result.fallbackUsed,
        latencyMs: result.latencyMs,
      });

      await audio.play();
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError' || mySeq !== this.activeRequestSeq) {
        return false;
      }
      options.onLoading?.(false);
      options.onError?.(err?.message || 'Voice synthesis failed');
      options.onEnd?.();
      return false;
    } finally {
      if (mySeq === this.activeRequestSeq) {
        this.inFlightDedupeKey = null;
        this.activeAbortController = null;
      }
    }
  }

  async playAudio(audioPath: string, onEnd?: () => void): Promise<HTMLAudioElement> {
    this.stopAll();

    const audio = new Audio(audioPath);
    this.currentAudio = audio;

    audio.onended = () => {
      this.cleanupCurrentAudio();
      if (onEnd) onEnd();
    };

    audio.onerror = () => {
      this.cleanupCurrentAudio();
      if (onEnd) onEnd();
    };

    try {
      await audio.play();
    } catch {
      if (onEnd) onEnd();
    }

    return audio;
  }

  pause(): boolean {
    if (this.currentAudio && !this.currentAudio.paused) {
      this.currentAudio.pause();
      return true;
    }
    return false;
  }

  async resume(): Promise<boolean> {
    if (this.currentAudio && this.currentAudio.paused) {
      try {
        await this.currentAudio.play();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  isPaused(): boolean {
    return this.currentAudio !== null && this.currentAudio.paused;
  }

  startRinging(ringPath = '/audio/phone_ring.wav'): void {
    this.stopRinging();
    const ring = new Audio(ringPath);
    ring.loop = true;
    this.ringAudio = ring;
    ring.play().catch(() => {});
  }

  stopRinging(): void {
    if (this.ringAudio) {
      this.ringAudio.pause();
      this.ringAudio.currentTime = 0;
      this.ringAudio = null;
    }
  }

  async playPickup(clickPath = '/audio/phone_pickup.wav'): Promise<void> {
    this.stopRinging();
    try {
      const click = new Audio(clickPath);
      await click.play();
    } catch {}
  }

  stopAll(): void {
    this.activeRequestSeq += 1;
    this.inFlightDedupeKey = null;
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    this.stopRinging();
    this.cleanupCurrentAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  isPlaying(): boolean {
    return this.currentAudio !== null && !this.currentAudio.paused;
  }
}

export const voiceAudio = new VoiceAudioManager();
