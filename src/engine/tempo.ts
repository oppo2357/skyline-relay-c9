import type { TempoProfile } from './types';

export const BUILTIN_TEMPO_PROFILES: TempoProfile[] = [
  {
    id: 'booth-blitz-60',
    name: 'Booth Blitz 60s',
    subtitle: 'Balanced Cloud9 LAN Kiosk Pace',
    bpm: 128,
    durationSec: 60,
    spawnIntervalOpeningSec: 0.9375, // 2 beats @ 128 BPM
    spawnIntervalRotationSec: 0.7031, // 1.5 beats @ 128 BPM
    spawnIntervalOvertimeSec: 0.46875, // 1 beat @ 128 BPM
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
    spawnIntervalOpeningSec: 1.0169, // 2 beats @ 118 BPM
    spawnIntervalRotationSec: 0.7627, // 1.5 beats @ 118 BPM
    spawnIntervalOvertimeSec: 0.5085, // 1 beat @ 118 BPM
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
    spawnIntervalOpeningSec: 0.845, // 2 beats @ 142 BPM
    spawnIntervalRotationSec: 0.6338, // 1.5 beats @ 142 BPM
    spawnIntervalOvertimeSec: 0.4225, // 1 beat @ 142 BPM
    baseSpeed: 0.40,
    decoyChance: 0.18,
    armorChance: 0.20,
    clutchChance: 0.20,
  },
];

function stableSlug(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  if (ascii.length >= 2) return `custom-${ascii}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `custom-${h.toString(36)}`;
}

export function parseTempoProfileJson(
  raw: string,
): { ok: true; profile: TempoProfile } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    const name =
      typeof parsed.name === 'string' && parsed.name.trim().length > 0
        ? parsed.name.trim().slice(0, 32)
        : 'Custom Match Tempo';
    const subtitle =
      typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 48) : 'Imported Operator Tempo JSON';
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

    let decoyChance = clamp(parsed.decoyChance, 0.16, 0, 0.45);
    let armorChance = clamp(parsed.armorChance, 0.20, 0, 0.45);
    let clutchChance = clamp(parsed.clutchChance, 0.14, 0, 0.4);

    // Ensure overtime clutch multiplier (1.65x) never starves normal packets (>= 25% standard packets guaranteed)
    const weightedSum = decoyChance + armorChance + clutchChance * 1.65;
    if (weightedSum > 0.75) {
      const scale = 0.75 / weightedSum;
      decoyChance = Number((decoyChance * scale).toFixed(4));
      armorChance = Number((armorChance * scale).toFixed(4));
      clutchChance = Number((clutchChance * scale).toFixed(4));
    }

    return {
      ok: true,
      profile: {
        id: stableSlug(name),
        name,
        subtitle,
        bpm: Math.round(bpm),
        durationSec: Math.round(durationSec),
        spawnIntervalOpeningSec: clamp(parsed.spawnIntervalOpeningSec, 0.88, 0.35, 1.8),
        spawnIntervalRotationSec: clamp(parsed.spawnIntervalRotationSec, 0.64, 0.28, 1.5),
        spawnIntervalOvertimeSec: clamp(parsed.spawnIntervalOvertimeSec, 0.45, 0.22, 1.2),
        baseSpeed,
        decoyChance,
        armorChance,
        clutchChance,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax.' };
  }
}
