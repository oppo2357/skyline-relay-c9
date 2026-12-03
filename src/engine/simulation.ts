import type {
  Grade,
  MatchPhase,
  MatchState,
  SectorId,
  TargetEntity,
  TargetKind,
  TempoProfile,
} from './types';

export const INTERCEPT_RING_OUTER = 0.56;
export const PERFECT_RING_OUTER = 0.37;
export const PERFECT_RING_INNER = 0.21;
export const CORE_BREACH_DIST = 0.11;
export const OVERDRIVE_DURATION_MS = 3600;
export const OVERDRIVE_SLOWMO_FACTOR = 0.48;

export const SECTOR_ANGLES: Record<SectorId, number> = {
  0: -Math.PI / 2, // North
  1: 0,            // East
  2: Math.PI / 2,  // South
  3: Math.PI,      // West
};

export const SECTOR_LABELS: Record<SectorId, string> = {
  0: 'NORTH [W]',
  1: 'EAST [D]',
  2: 'SOUTH [S]',
  3: 'WEST [A]',
};

/** Deterministic mulberry32 step for reproducible tests & smooth wave cadence. */
export function nextRandom(state: MatchState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function sectorFromAngle(angleRad: number): SectorId {
  // Normalize to [-PI, PI]
  let a = angleRad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  if (a >= -Math.PI * 0.75 && a < -Math.PI * 0.25) return 0; // North
  if (a >= -Math.PI * 0.25 && a < Math.PI * 0.25) return 1;  // East
  if (a >= Math.PI * 0.25 && a < Math.PI * 0.75) return 2;   // South
  return 3;                                                   // West
}

export function createMatchState(profile: TempoProfile, seed = 20260909, mode: MatchState['mode'] = 'attract'): MatchState {
  return {
    mode,
    profile,
    elapsedMs: 0,
    remainingMs: profile.durationSec * 1000,
    phase: 'opening',
    activeSector: 0,
    aimAngleRad: SECTOR_ANGLES[0],
    targets: [],
    nextTargetId: 1,
    spawnAccumulatorSec: 0.35,
    coreShield: 100,
    overdriveCharge: 0,
    overdriveRemainingMs: 0,
    hitstopMs: 0,
    shakeIntensity: 0,
    beatPhase: 0,
    lastCountdownSec: 6,
    rngState: seed | 0,
    stats: {
      score: 0,
      combo: 0,
      peakCombo: 0,
      perfectHits: 0,
      goodHits: 0,
      misses: 0,
      decoyHits: 0,
      decoyDisciplines: 0,
      overdriveActivations: 0,
      reactionTimesMs: [],
    },
    particles: [],
    shockwaves: [],
    callouts: [],
    pendingAudio: [],
    lastHitLabel: 'READY',
    lastHitTone: 'cyan',
  };
}

export function startNewMatch(profile: TempoProfile, seed = Date.now() & 0x7fffffff): MatchState {
  const s = createMatchState(profile, seed, 'playing');
  // Spawn one immediate opening target in North so first second has instant clarity
  spawnTarget(s, 0, 'packet');
  return s;
}

export function getPhaseForElapsed(elapsedMs: number, durationMs: number): MatchPhase {
  const ratio = elapsedMs / Math.max(1, durationMs);
  if (ratio < 0.33) return 'opening';
  if (ratio < 0.75) return 'rotation';
  return 'overtime';
}

export function pickTargetKind(state: MatchState): TargetKind {
  const r = nextRandom(state);
  if (state.phase === 'opening') {
    return r < 0.14 ? 'armor' : 'packet';
  }
  const { decoyChance, armorChance, clutchChance } = state.profile;
  const effClutch = state.phase === 'overtime' ? Math.min(0.32, clutchChance * 1.65) : clutchChance * 0.5;
  if (r < effClutch) return 'clutch';
  if (r < effClutch + decoyChance) return 'decoy';
  if (r < effClutch + decoyChance + armorChance) return 'armor';
  return 'packet';
}

export function spawnTarget(state: MatchState, forcedSector?: SectorId, forcedKind?: TargetKind): TargetEntity {
  const sector: SectorId = forcedSector ?? (Math.floor(nextRandom(state) * 4) as SectorId);
  const kind: TargetKind = forcedKind ?? pickTargetKind(state);
  const phaseSpeedMul = state.phase === 'opening' ? 0.92 : state.phase === 'rotation' ? 1.08 : 1.24;
  const kindSpeedMul = kind === 'clutch' ? 1.24 : kind === 'armor' ? 0.84 : kind === 'decoy' ? 1.02 : 1.0;
  const laneOffsetRad = (nextRandom(state) - 0.5) * 0.24;

  const entity: TargetEntity = {
    id: state.nextTargetId++,
    sector,
    kind,
    dist: 1.0,
    speed: state.profile.baseSpeed * phaseSpeedMul * kindSpeedMul,
    hp: kind === 'armor' ? 2 : 1,
    maxHp: kind === 'armor' ? 2 : 1,
    spawnedAtMs: state.elapsedMs,
    laneOffsetRad,
    enteredRingAtMs: null,
  };
  state.targets.push(entity);
  return entity;
}

function addBurst(state: MatchState, x: number, y: number, color: string, count: number): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + nextRandom(state) * 0.35;
    const speed = 90 + nextRandom(state) * 210;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.38 + nextRandom(state) * 0.22,
      maxLife: 0.6,
      size: 2.5 + nextRandom(state) * 4.5,
      color,
    });
  }
}

export function targetWorldPosition(target: TargetEntity, arenaRadius: number): { x: number; y: number } {
  const angle = SECTOR_ANGLES[target.sector] + target.laneOffsetRad;
  const r = target.dist * arenaRadius;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

export function fireIntercept(state: MatchState, sectorOverride?: SectorId, arenaRadius = 260): {
  hit: boolean;
  quality: 'perfect' | 'good' | 'armor_crack' | 'decoy' | 'whiff';
  pointsDelta: number;
} {
  if (state.mode !== 'playing') {
    return { hit: false, quality: 'whiff', pointsDelta: 0 };
  }
  const sector = sectorOverride ?? state.activeSector;
  state.activeSector = sector;

  // Find closest target in this sector within interceptable distance (dist <= INTERCEPT_RING_OUTER + 0.26)
  const candidates = state.targets
    .filter((t) => t.sector === sector && t.dist <= INTERCEPT_RING_OUTER + 0.28)
    .sort((a, b) => a.dist - b.dist);

  if (candidates.length === 0) {
    const incomingInLane = state.targets.some((t) => t.sector === sector && t.dist > INTERCEPT_RING_OUTER + 0.28);
    state.stats.misses += 1;
    if (!incomingInLane) {
      state.stats.combo = 0;
    }
    state.shakeIntensity = Math.max(state.shakeIntensity, 4);
    state.lastHitLabel = incomingInLane ? 'TOO EARLY' : 'MISS';
    state.lastHitTone = 'navy';
    state.pendingAudio.push('miss');
    const angle = SECTOR_ANGLES[sector];
    state.callouts.push({
      x: Math.cos(angle) * arenaRadius * 0.36,
      y: Math.sin(angle) * arenaRadius * 0.36,
      vy: -36,
      text: incomingInLane ? 'TOO EARLY' : 'EMPTY LANE',
      color: '#5C708A',
      life: 0.5,
      maxLife: 0.5,
    });
    return { hit: false, quality: 'whiff', pointsDelta: 0 };
  }

  const target = candidates[0];
  const pos = targetWorldPosition(target, arenaRadius);

  // Decoy bait hit penalty!
  if (target.kind === 'decoy') {
    state.targets = state.targets.filter((t) => t.id !== target.id);
    state.stats.decoyHits += 1;
    state.stats.combo = 0;
    state.coreShield = Math.max(0, state.coreShield - 12);
    state.shakeIntensity = Math.max(state.shakeIntensity, 12);
    state.lastHitLabel = 'DECOY BAIT!';
    state.lastHitTone = 'crimson';
    state.pendingAudio.push('decoy_hit');
    addBurst(state, pos.x, pos.y, '#E52E4D', 14);
    state.shockwaves.push({
      x: pos.x,
      y: pos.y,
      radius: 10,
      maxRadius: 72,
      life: 0.35,
      maxLife: 0.35,
      color: '#E52E4D',
      lineWidth: 3.5,
    });
    state.callouts.push({
      x: pos.x,
      y: pos.y - 10,
      vy: -42,
      text: 'DECOY -COMBO',
      subtext: 'LET RED PASS',
      color: '#E52E4D',
      life: 0.85,
      maxLife: 0.85,
    });
    return { hit: true, quality: 'decoy', pointsDelta: 0 };
  }

  // Armored first hit cracks shield (do not double-count reaction time or pull target closer!)
  if (target.hp > 1) {
    target.hp -= 1;
    target.dist = Math.max(target.dist, Math.min(0.82, target.dist + 0.08)); // safe outward knockback
    const pts = 120 * (state.overdriveRemainingMs > 0 ? 2 : 1);
    state.stats.score += pts;
    state.shakeIntensity = Math.max(state.shakeIntensity, 5);
    state.lastHitLabel = 'SHIELD CRACK';
    state.lastHitTone = 'cyan';
    state.pendingAudio.push('armor_crack');
    addBurst(state, pos.x, pos.y, '#0052A5', 10);
    state.callouts.push({
      x: pos.x,
      y: pos.y - 10,
      vy: -40,
      text: `+${pts} CRACK`,
      subtext: 'HIT AGAIN',
      color: '#0052A5',
      life: 0.65,
      maxLife: 0.65,
    });
    return { hit: true, quality: 'armor_crack', pointsDelta: pts };
  }

  // Record accurate reaction time only once target entered the intercept ring
  const reactionMs =
    target.enteredRingAtMs !== null ? Math.max(60, Math.round(state.elapsedMs - target.enteredRingAtMs)) : null;
  if (reactionMs !== null) {
    state.stats.reactionTimesMs.push(reactionMs);
  }

  // Full intercept!
  state.targets = state.targets.filter((t) => t.id !== target.id);
  const isPerfect = target.dist <= PERFECT_RING_OUTER && target.dist >= PERFECT_RING_INNER - 0.04;
  state.stats.combo += 1;
  if (state.stats.combo > state.stats.peakCombo) {
    state.stats.peakCombo = state.stats.combo;
  }

  const comboMul = 1 + Math.min(3.0, Math.floor(state.stats.combo / 4) * 0.25);
  const overdriveMul = state.overdriveRemainingMs > 0 ? 2 : 1;
  const basePts = target.kind === 'clutch' ? 500 : target.kind === 'armor' ? 280 : 180;
  const precisionMul = isPerfect ? 1.5 : 1.0;
  const points = Math.round(basePts * precisionMul * comboMul * overdriveMul);

  state.stats.score += points;
  if (isPerfect) {
    state.stats.perfectHits += 1;
  } else {
    state.stats.goodHits += 1;
  }

  // Charge Overdrive gauge
  const prevReady = state.overdriveCharge >= 100;
  if (state.overdriveRemainingMs <= 0) {
    const gain = target.kind === 'clutch' ? 35 : isPerfect ? 16 : 9;
    state.overdriveCharge = Math.min(100, state.overdriveCharge + gain);
    if (!prevReady && state.overdriveCharge >= 100) {
      state.pendingAudio.push('overdrive_ready');
    }
  }

  const toneColor = target.kind === 'clutch' || isPerfect ? '#FFB800' : '#00AEEF';
  state.lastHitLabel = target.kind === 'clutch' ? `CLUTCH +${points}` : isPerfect ? `PERFECT +${points}` : `LOCK +${points}`;
  state.lastHitTone = target.kind === 'clutch' || isPerfect ? 'gold' : 'cyan';
  state.pendingAudio.push(isPerfect || target.kind === 'clutch' ? 'perfect' : 'good');
  state.hitstopMs = isPerfect || target.kind === 'clutch' ? 36 : 16;
  state.shakeIntensity = Math.max(state.shakeIntensity, isPerfect || target.kind === 'clutch' ? 8 : 4);

  addBurst(state, pos.x, pos.y, toneColor, isPerfect ? 18 : 11);
  state.shockwaves.push({
    x: pos.x,
    y: pos.y,
    radius: 8,
    maxRadius: isPerfect ? 86 : 56,
    life: 0.34,
    maxLife: 0.34,
    color: toneColor,
    lineWidth: isPerfect ? 3.5 : 2.5,
  });
  state.callouts.push({
    x: pos.x,
    y: pos.y - 12,
    vy: -48,
    text: `+${points}`,
    subtext:
      reactionMs !== null
        ? isPerfect
          ? `PERFECT · ${reactionMs}ms`
          : `${reactionMs}ms`
        : isPerfect
        ? 'PERFECT SNAP'
        : 'EARLY LOCK',
    color: target.kind === 'clutch' || isPerfect ? '#C98A00' : '#0077B6',
    life: 0.78,
    maxLife: 0.78,
  });

  return { hit: true, quality: isPerfect ? 'perfect' : 'good', pointsDelta: points };
}

export function triggerOverdrive(state: MatchState): boolean {
  if (state.mode !== 'playing' || state.overdriveCharge < 100 || state.overdriveRemainingMs > 0) {
    return false;
  }
  state.overdriveCharge = 0;
  state.overdriveRemainingMs = OVERDRIVE_DURATION_MS;
  state.stats.overdriveActivations += 1;
  state.shakeIntensity = Math.max(state.shakeIntensity, 10);
  state.lastHitLabel = 'SKYLINE OVERDRIVE 2X';
  state.lastHitTone = 'gold';
  state.pendingAudio.push('overdrive_start');
  state.shockwaves.push({
    x: 0,
    y: 0,
    radius: 30,
    maxRadius: 290,
    life: 0.55,
    maxLife: 0.55,
    color: '#00AEEF',
    lineWidth: 5,
  });
  return true;
}

export function stepMatch(state: MatchState, dtSec: number, arenaRadius = 260): void {
  const clampedDt = Math.min(0.05, Math.max(0, dtSec));
  const dtMs = clampedDt * 1000;

  // Beat phase always ticks cleanly (used for attract + playing pulse)
  const beatsPerSec = state.profile.bpm / 60;
  state.beatPhase = (state.beatPhase + clampedDt * beatsPerSec) % 1;

  // Smooth turret rotation toward activeSector
  const targetAngle = SECTOR_ANGLES[state.activeSector];
  let diff = targetAngle - state.aimAngleRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  state.aimAngleRad += diff * Math.min(1, clampedDt * 22);

  // Decay screen shake & visual FX even during hitstop
  state.shakeIntensity = Math.max(0, state.shakeIntensity - clampedDt * 32);
  for (const p of state.particles) {
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= clampedDt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  for (const sw of state.shockwaves) {
    const progress = 1 - sw.life / sw.maxLife;
    sw.radius = sw.maxRadius * (0.15 + 0.85 * Math.pow(progress, 0.55));
    sw.life -= clampedDt;
  }
  state.shockwaves = state.shockwaves.filter((sw) => sw.life > 0);

  for (const c of state.callouts) {
    c.y += c.vy * clampedDt;
    c.life -= clampedDt;
  }
  state.callouts = state.callouts.filter((c) => c.life > 0);

  if (state.mode !== 'playing') {
    return;
  }

  // Hitstop pauses simulation entities briefly for crisp arcade impact feel
  if (state.hitstopMs > 0) {
    state.hitstopMs = Math.max(0, state.hitstopMs - dtMs);
    return;
  }

  const totalDurationMs = state.profile.durationSec * 1000;
  state.elapsedMs += dtMs;
  state.remainingMs = Math.max(0, totalDurationMs - state.elapsedMs);
  state.phase = getPhaseForElapsed(state.elapsedMs, totalDurationMs);

  // Final 5-second countdown ticks
  const secLeft = Math.ceil(state.remainingMs / 1000);
  if (secLeft <= 5 && secLeft >= 1 && secLeft < state.lastCountdownSec) {
    state.lastCountdownSec = secLeft;
    state.pendingAudio.push('countdown');
  }

  if (state.overdriveRemainingMs > 0) {
    state.overdriveRemainingMs = Math.max(0, state.overdriveRemainingMs - dtMs);
  }

  const simDt = state.overdriveRemainingMs > 0 ? clampedDt * OVERDRIVE_SLOWMO_FACTOR : clampedDt;

  // Spawn cadence
  const spawnInterval =
    state.phase === 'opening'
      ? state.profile.spawnIntervalOpeningSec
      : state.phase === 'rotation'
        ? state.profile.spawnIntervalRotationSec
        : state.profile.spawnIntervalOvertimeSec;

  state.spawnAccumulatorSec += simDt;
  if (state.spawnAccumulatorSec >= spawnInterval && state.targets.length < 10) {
    state.spawnAccumulatorSec -= spawnInterval;
    spawnTarget(state);
  }

  // Advance targets inward
  const survivors: TargetEntity[] = [];
  for (const t of state.targets) {
    t.dist -= t.speed * simDt;
    if (t.enteredRingAtMs === null && t.dist <= INTERCEPT_RING_OUTER) {
      t.enteredRingAtMs = state.elapsedMs;
    }

    if (t.dist <= CORE_BREACH_DIST) {
      const pos = targetWorldPosition(t, arenaRadius);
      if (t.kind === 'decoy') {
        // Correctly ignored decoy!
        const bonus = 150 * (state.overdriveRemainingMs > 0 ? 2 : 1);
        state.stats.score += bonus;
        state.stats.decoyDisciplines += 1;
        state.pendingAudio.push('discipline');
        state.callouts.push({
          x: pos.x,
          y: pos.y - 10,
          vy: -36,
          text: `+${bonus} DISCIPLINE`,
          color: '#00875A',
          life: 0.72,
          maxLife: 0.72,
        });
      } else {
        // Core breach
        state.stats.misses += 1;
        state.stats.combo = 0;
        state.coreShield = Math.max(0, state.coreShield - 10);
        state.shakeIntensity = Math.max(state.shakeIntensity, 9);
        state.lastHitLabel = 'CORE BREACH';
        state.lastHitTone = 'crimson';
        state.pendingAudio.push('miss');
        addBurst(state, pos.x, pos.y, '#E52E4D', 10);
      }
      continue;
    }
    survivors.push(t);
  }
  state.targets = survivors;

  // End match when timer reaches 0 (coreShield hitting 0 gives a shield-reset penalty instead of abruptly killing a 60s booth session so fans always get a full 60s!)
  if (state.coreShield <= 0) {
    state.coreShield = 50;
    state.stats.score = Math.max(0, state.stats.score - 250);
    state.callouts.push({
      x: 0,
      y: -30,
      vy: -30,
      text: 'SHIELD REBOOT -250',
      color: '#E52E4D',
      life: 1.0,
      maxLife: 1.0,
    });
  }

  if (state.remainingMs <= 0) {
    state.mode = 'results';
    state.pendingAudio.push('finish');
  }
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function computePrecisionPct(stats: MatchState['stats']): number {
  const total = stats.perfectHits + stats.goodHits + stats.misses + stats.decoyHits;
  if (total === 0) return 0;
  return Math.round(((stats.perfectHits + stats.goodHits) / total) * 100);
}

export function computeGrade(score: number): Grade {
  if (score >= 28000) return 'S+';
  if (score >= 20000) return 'S';
  if (score >= 13000) return 'A';
  if (score >= 7000) return 'B';
  return 'C';
}
