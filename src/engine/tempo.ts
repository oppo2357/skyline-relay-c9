import type { TempoProfile } from './types';

export const BUILTIN_TEMPO_PROFILES: TempoProfile[] = [
  {
    id: 'booth-blitz-60',
    name: 'Booth Blitz 60s',
    subtitle: 'Balanced Cloud9 LAN Kiosk Pace',
    bpm: 128,
    durationSec: 60,
    spawnIntervalOpeningSec: 0.92,
    spawnIntervalRotationSec: 0.66,
    spawnIntervalOvertimeSec: 0.46,
    baseSpeed: 0.34,
    decoyChance: 0.16,
    armorChance: 0.18,
    clutchChance: 0.14,
  },
  {
    id: 'lcs-macro-tempo',
    name: 'Macro Rotation',
    subtitle: 'Methodical Double-Tap & Decoy Discipline',
    bpm: 118,
    durationSec: 60,
    spawnIntervalOpeningSec: 0.98,
    spawnIntervalRotationSec: 0.72,
    spawnIntervalOvertimeSec: 0.52,
    baseSpeed: 0.31,
    decoyChance: 0.24,
    armorChance: 0.28,
    clutchChance: 0.12,
  },
  {
    id: 'vct-clutch-surge',
    name: 'Clutch Surge',
    subtitle: 'High-BPM Pro Reaction Benchmark',
    bpm: 142,
    durationSec: 60,
    spawnIntervalOpeningSec: 0.78,
    spawnIntervalRotationSec: 0.56,
    spawnIntervalOvertimeSec: 0.40,
    baseSpeed: 0.40,
    decoyChance: 0.18,
    armorChance: 0.20,
    clutchChance: 0.20,
  },
];

export function parseTempoProfileJson(raw: string): { ok: true; profile: TempoProfile } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    const name = typeof parsed.name === 'string' && parsed.name.trim().length > 0 ? parsed.name.trim().slice(0, 32) : 'Custom Match Tempo';
    const subtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 48) : 'Imported Operator Tempo JSON';
    const bpm = Number(parsed.bpm);
    const durationSec = Number(parsed.durationSec ?? 60);
    const baseSpeed = Number(parsed.baseSpeed ?? 0.35);

    if (!Number.isFinite(bpm) || bpm < 80 || bpm > 200) {
      return { ok: false, error: 'bpm must be a number between 80 and 200.' };
    }
    if (!Number.isFinite(durationSec) || durationSec < 15 || durationSec > 180) {
      return { ok: false, error: 'durationSec must be between 15 and 180.' };
    }
    if (!Number.isFinite(baseSpeed) || baseSpeed < 0.18 || baseSpeed > 0.65) {
      return { ok: false, error: 'baseSpeed must be between 0.18 and 0.65.' };
    }

    const clamp = (val: unknown, fallback: number, min: number, max: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };

    return {
      ok: true,
      profile: {
        id: `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`,
        name,
        subtitle,
        bpm: Math.round(bpm),
        durationSec: Math.round(durationSec),
        spawnIntervalOpeningSec: clamp(parsed.spawnIntervalOpeningSec, 0.88, 0.35, 1.8),
        spawnIntervalRotationSec: clamp(parsed.spawnIntervalRotationSec, 0.64, 0.28, 1.5),
        spawnIntervalOvertimeSec: clamp(parsed.spawnIntervalOvertimeSec, 0.45, 0.22, 1.2),
        baseSpeed,
        decoyChance: clamp(parsed.decoyChance, 0.16, 0, 0.45),
        armorChance: clamp(parsed.armorChance, 0.20, 0, 0.45),
        clutchChance: clamp(parsed.clutchChance, 0.14, 0, 0.4),
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax.' };
  }
}
