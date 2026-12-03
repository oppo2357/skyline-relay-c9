import type { Grade, LeaderboardEntry } from '../engine/types';

const STORAGE_KEY = 'c9_skyline_relay_kiosk_lb_v1';
const VALID_GRADES = new Set<Grade>(['S+', 'S', 'A', 'B', 'C']);

export const BENCHMARK_ENTRIES: LeaderboardEntry[] = [
  {
    initials: 'C9X',
    score: 26400,
    grade: 'S',
    medianReactionMs: 218,
    peakCombo: 29,
    profileId: 'booth-blitz-60',
    isBenchmark: true,
    timestampIso: '2026-12-01T00:00:00Z',
  },
  {
    initials: 'SKY',
    score: 21250,
    grade: 'S',
    medianReactionMs: 244,
    peakCombo: 23,
    profileId: 'booth-blitz-60',
    isBenchmark: true,
    timestampIso: '2026-12-01T00:00:00Z',
  },
  {
    initials: 'JTB',
    score: 16800,
    grade: 'A',
    medianReactionMs: 278,
    peakCombo: 18,
    profileId: 'booth-blitz-60',
    isBenchmark: true,
    timestampIso: '2026-12-01T00:00:00Z',
  },
  {
    initials: 'KIA',
    score: 12100,
    grade: 'B',
    medianReactionMs: 312,
    peakCombo: 14,
    profileId: 'booth-blitz-60',
    isBenchmark: true,
    timestampIso: '2026-12-01T00:00:00Z',
  },
];

function isValidEntry(raw: unknown): raw is LeaderboardEntry {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Record<string, unknown>;
  return (
    typeof e.initials === 'string' &&
    /^[A-Z0-9_]{3}$/.test(e.initials) &&
    typeof e.score === 'number' &&
    Number.isFinite(e.score) &&
    e.score >= 0 &&
    e.score < 1_000_000 &&
    typeof e.grade === 'string' &&
    VALID_GRADES.has(e.grade as Grade) &&
    typeof e.peakCombo === 'number' &&
    Number.isFinite(e.peakCombo) &&
    e.peakCombo >= 0 &&
    typeof e.medianReactionMs === 'number' &&
    Number.isFinite(e.medianReactionMs) &&
    e.medianReactionMs >= 0 &&
    typeof e.profileId === 'string' &&
    e.profileId.length > 0 &&
    typeof e.timestampIso === 'string'
  );
}

export function loadLeaderboard(profileId?: string): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return profileId
        ? BENCHMARK_ENTRIES.filter((e) => e.profileId === profileId)
        : [...BENCHMARK_ENTRIES];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...BENCHMARK_ENTRIES];
    const clean = parsed.filter(isValidEntry);
    if (clean.length === 0) return [...BENCHMARK_ENTRIES];
    const filtered = profileId ? clean.filter((e) => e.profileId === profileId) : clean;
    const base = filtered.length > 0 ? filtered : BENCHMARK_ENTRIES;
    return [...base].sort((a, b) => b.score - a.score).slice(0, 10);
  } catch {
    return [...BENCHMARK_ENTRIES];
  }
}

export function saveScoreEntry(entry: Omit<LeaderboardEntry, 'timestampIso'>): LeaderboardEntry[] {
  // Reject custom operator profiles from polluting official 60s booth leaderboards
  if (entry.profileId.startsWith('custom-')) {
    return loadLeaderboard();
  }
  const safeGrade: Grade = VALID_GRADES.has(entry.grade) ? entry.grade : 'C';
  const safeScore = Number.isFinite(entry.score) ? Math.max(0, Math.min(999_999, Math.round(entry.score))) : 0;
  const safeReaction = Number.isFinite(entry.medianReactionMs) ? Math.max(0, Math.round(entry.medianReactionMs)) : 0;
  const safeCombo = Number.isFinite(entry.peakCombo) ? Math.max(0, Math.round(entry.peakCombo)) : 0;

  const sanitized: LeaderboardEntry = {
    initials: (entry.initials.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PRO').padEnd(3, '_').slice(0, 3),
    score: safeScore,
    grade: safeGrade,
    medianReactionMs: safeReaction,
    peakCombo: safeCombo,
    profileId: entry.profileId,
    isBenchmark: false,
    timestampIso: new Date().toISOString(),
  };
  const current = loadLeaderboard();
  const next = [...current, sanitized].sort((a, b) => b.score - a.score).slice(0, 10);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
  return next;
}

export function resetLeaderboard(): LeaderboardEntry[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return [...BENCHMARK_ENTRIES];
}

export function renderMatchCardPng(opts: {
  initials: string;
  score: number;
  grade: Grade;
  medianReactionMs: number;
  peakCombo: number;
  precisionPct: number;
  profileName: string;
}): string {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 600;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#F4F9FD';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#081C38';
  ctx.fillRect(0, 0, c.width, 108);
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(0, 108, c.width, 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('CLOUD9 : SKYLINE RELAY', 48, 62);
  ctx.fillStyle = '#7CE0FF';
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`OFFICIAL BOOTH MATCH RECEIPT  ·  ${opts.profileName.toUpperCase()}`, 48, 90);

  ctx.fillStyle = opts.grade.startsWith('S') ? '#FFB800' : '#00AEEF';
  ctx.fillRect(880, 152, 152, 152);
  ctx.fillStyle = '#081C38';
  ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(opts.grade, 956, 256);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#4B6484';
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`PLAYER ${opts.initials}`, 48, 186);

  ctx.fillStyle = '#081C38';
  ctx.font = '900 96px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(opts.score.toLocaleString('en-US'), 48, 286);

  const tiles = [
    { label: 'MEDIAN REACTION', value: opts.medianReactionMs > 0 ? `${opts.medianReactionMs} ms` : '--' },
    { label: 'PEAK COMBO', value: `${opts.peakCombo}x` },
    { label: 'PRECISION', value: `${opts.precisionPct}%` },
  ];
  tiles.forEach((tile, idx) => {
    const x = 48 + idx * 336;
    const y = 356;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, 312, 168);
    ctx.strokeStyle = '#C9DFEE';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 312, 168);
    ctx.fillStyle = '#4B6484';
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(tile.label, x + 24, y + 48);
    ctx.fillStyle = '#0052A5';
    ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(tile.value, x + 24, y + 124);
  });

  ctx.fillStyle = '#5B7494';
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("BUILT FOR CLOUD9 x JETBRAINS: SKY'S THE LIMIT HACKATHON", 48, 568);

  return c.toDataURL('image/png');
}
