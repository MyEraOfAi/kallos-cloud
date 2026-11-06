/**
 * KallOS High-Fidelity Audio & Voice Engine Controller
 * Replaces robotic browser window.speechSynthesis with studio-grade neural voice clips
 * and telecom sound effects (ringing, connect click, regional Indian accents).
 */

class VoiceAudioManager {
  private currentAudio: HTMLAudioElement | null = null;
  private ringAudio: HTMLAudioElement | null = null;

  /**
   * Play a studio-grade neural audio file from /audio/ directory
   */
  async playAudio(audioPath: string, onEnd?: () => void): Promise<HTMLAudioElement> {
    this.stopAll();

    const audio = new Audio(audioPath);
    this.currentAudio = audio;

    audio.onended = () => {
      this.currentAudio = null;
      if (onEnd) onEnd();
    };

    audio.onerror = (e) => {
      console.warn(`[VoiceAudio] Failed to load ${audioPath}:`, e);
      this.currentAudio = null;
      if (onEnd) onEnd();
    };

    try {
      await audio.play();
    } catch (err) {
      console.warn('[VoiceAudio] Audio play blocked or failed:', err);
      if (onEnd) onEnd();
    }

    return audio;
  }

  /**
   * Play standard telecom ringback tone (repeats while dialing)
   */
  startRinging(ringPath = '/audio/phone_ring.wav'): void {
    this.stopRinging();
    const ring = new Audio(ringPath);
    ring.loop = true;
    this.ringAudio = ring;
    ring.play().catch(() => {});
  }

  /**
   * Stop ringing
   */
  stopRinging(): void {
    if (this.ringAudio) {
      this.ringAudio.pause();
      this.ringAudio.currentTime = 0;
      this.ringAudio = null;
    }
  }

  /**
   * Play pickup click sound when call connects
   */
  async playPickup(clickPath = '/audio/phone_pickup.wav'): Promise<void> {
    this.stopRinging();
    try {
      const click = new Audio(clickPath);
      await click.play();
    } catch (e) {}
  }

  /**
   * Stop any currently active speech audio
   */
  stopAll(): void {
    this.stopRinging();
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  /**
   * Check if any audio is currently speaking
   */
  isPlaying(): boolean {
    return this.currentAudio !== null && !this.currentAudio.paused;
  }
}

export const voiceAudio = new VoiceAudioManager();
