export type SectorId = 0 | 1 | 2 | 3; // 0: North, 1: East, 2: South, 3: West

export type TargetKind = 'packet' | 'armor' | 'decoy' | 'clutch';

export type MatchPhase = 'opening' | 'rotation' | 'overtime';

export type GameMode = 'attract' | 'playing' | 'results';

export type Grade = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface TempoProfile {
  id: string;
  name: string;
  subtitle: string;
  bpm: number;
  durationSec: number;
  spawnIntervalOpeningSec: number;
  spawnIntervalRotationSec: number;
  spawnIntervalOvertimeSec: number;
  baseSpeed: number;
  decoyChance: number;
  armorChance: number;
  clutchChance: number;
}

export interface TargetEntity {
  id: number;
  sector: SectorId;
  kind: TargetKind;
  /** Normalized distance from outer rim (1.0) toward core (0.0). */
  dist: number;
  speed: number;
  hp: number;
  maxHp: number;
  spawnedAtMs: number;
  /** Slight angular offset within sector in radians for visual variety. */
  laneOffsetRad: number;
  /** Whether the target entered the intercept ring yet. */
  enteredRingAtMs: number | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

export type AudioCue =
  | 'perfect'
  | 'good'
  | 'armor_crack'
  | 'decoy_hit'
  | 'miss'
  | 'discipline'
  | 'overdrive_start'
  | 'overdrive_ready'
  | 'countdown'
  | 'finish';

export interface MatchStats {
  score: number;
  combo: number;
  peakCombo: number;
  perfectHits: number;
  goodHits: number;
  misses: number;
  decoyHits: number;
  decoyDisciplines: number;
  overdriveActivations: number;
  reactionTimesMs: number[];
}

export interface MatchState {
  mode: GameMode;
  profile: TempoProfile;
  elapsedMs: number;
  remainingMs: number;
  phase: MatchPhase;
  activeSector: SectorId;
  /** Smoothed turret angle in radians (0 = East, -PI/2 = North). */
  aimAngleRad: number;
  targets: TargetEntity[];
  nextTargetId: number;
  spawnAccumulatorSec: number;
  coreShield: number; // 0..100
  overdriveCharge: number; // 0..100
  overdriveRemainingMs: number;
  hitstopMs: number;
  shakeIntensity: number;
  beatPhase: number; // 0..1 sawtooth synced to BPM
  lastCountdownSec: number;
  rngState: number;
  stats: MatchStats;
  particles: Particle[];
  shockwaves: Shockwave[];
  callouts: FloatingCallout[];
  pendingAudio: AudioCue[];
  lastHitLabel: string;
  lastHitTone: 'gold' | 'cyan' | 'crimson' | 'navy';
}

export interface LeaderboardEntry {
  initials: string;
  score: number;
  grade: Grade;
  medianReactionMs: number;
  peakCombo: number;
  profileId: string;
  isBenchmark?: boolean;
  timestampIso: string;
}
