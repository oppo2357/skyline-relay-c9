import type { AudioCue } from '../engine/types';

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class BoothSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public play(cue: AudioCue, combo = 0): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const tone = (
      freq: number,
      endFreq: number,
      duration: number,
      type: OscillatorType,
      gainPeak: number,
      delay = 0,
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    const noteIdx = Math.min(PENTATONIC_HZ.length - 1, Math.floor(combo / 2));
    const baseHz = PENTATONIC_HZ[noteIdx];

    switch (cue) {
      case 'perfect':
        tone(baseHz, baseHz * 1.25, 0.12, 'triangle', 0.16);
        tone(baseHz * 1.5, baseHz * 2.0, 0.16, 'sine', 0.1, 0.035);
        break;
      case 'good':
        tone(baseHz * 0.85, baseHz, 0.09, 'triangle', 0.12);
        break;
      case 'armor_crack':
        tone(280, 180, 0.1, 'sawtooth', 0.12);
        tone(540, 420, 0.07, 'square', 0.06, 0.02);
        break;
      case 'decoy_hit':
        tone(175, 92, 0.24, 'sawtooth', 0.18);
        tone(138, 74, 0.22, 'square', 0.1, 0.04);
        break;
      case 'miss':
        tone(160, 110, 0.11, 'sine', 0.1);
        break;
      case 'discipline':
        tone(660, 880, 0.11, 'sine', 0.09);
        break;
      case 'overdrive_ready':
        tone(523.25, 659.25, 0.14, 'triangle', 0.13);
        tone(783.99, 1046.5, 0.18, 'triangle', 0.13, 0.08);
        break;
      case 'overdrive_start':
        tone(110, 55, 0.36, 'sawtooth', 0.18);
        tone(440, 880, 0.28, 'triangle', 0.15, 0.03);
        tone(659.25, 1318.5, 0.32, 'sine', 0.12, 0.08);
        break;
      case 'countdown':
        tone(880, 880, 0.06, 'sine', 0.11);
        break;
      case 'finish':
        tone(523.25, 523.25, 0.18, 'triangle', 0.14, 0);
        tone(659.25, 659.25, 0.18, 'triangle', 0.14, 0.1);
        tone(783.99, 783.99, 0.22, 'triangle', 0.15, 0.2);
        tone(1046.5, 1046.5, 0.42, 'sine', 0.18, 0.3);
        break;
    }
  }
}
