import { describe, expect, it } from 'vitest';
import {
  CORE_BREACH_DIST,
  PERFECT_RING_INNER,
  PERFECT_RING_OUTER,
  computeGrade,
  computeMedian,
  computePrecisionPct,
  createMatchState,
  fireIntercept,
  getPhaseForElapsed,
  sectorFromAngle,
  spawnTarget,
  startNewMatch,
  stepMatch,
  triggerOverdrive,
} from '../src/engine/simulation';
import { BUILTIN_TEMPO_PROFILES, parseTempoProfileJson } from '../src/engine/tempo';

describe('Cloud9: Skyline Relay deterministic engine', () => {
  const profile = BUILTIN_TEMPO_PROFILES[0];

  it('maps pointer angles accurately into N/E/S/W sectors', () => {
    expect(sectorFromAngle(-Math.PI / 2)).toBe(0);
    expect(sectorFromAngle(0)).toBe(1);
    expect(sectorFromAngle(Math.PI / 2)).toBe(2);
    expect(sectorFromAngle(Math.PI)).toBe(3);
    expect(sectorFromAngle(-Math.PI)).toBe(3);
  });

  it('awards PERFECT hit bonus and charges overdrive inside the gold ring', () => {
    const s = startNewMatch(profile, 42);
    s.targets = [];
    const t = spawnTarget(s, 1, 'packet');
    t.dist = (PERFECT_RING_OUTER + PERFECT_RING_INNER) / 2;
    t.enteredRingAtMs = 0;
    s.elapsedMs = 210;

    const res = fireIntercept(s, 1);
    expect(res.hit).toBe(true);
    expect(res.quality).toBe('perfect');
    expect(res.pointsDelta).toBeGreaterThan(200);
    expect(s.stats.perfectHits).toBe(1);
    expect(s.stats.combo).toBe(1);
    expect(s.overdriveCharge).toBe(16);
    expect(s.stats.reactionTimesMs).toEqual([210]);
  });

  it('requires two hits to shatter an armored relay target', () => {
    const s = startNewMatch(profile, 7);
    s.targets = [];
    const t = spawnTarget(s, 0, 'armor');
    t.dist = 0.35;

    const first = fireIntercept(s, 0);
    expect(first.quality).toBe('armor_crack');
    expect(s.targets.length).toBe(1);
    expect(s.targets[0].hp).toBe(1);

    s.targets[0].dist = 0.3;
    const second = fireIntercept(s, 0);
    expect(second.hit).toBe(true);
    expect(s.targets.length).toBe(0);
    expect(s.stats.combo).toBe(1);
  });

  it('penalizes hitting a red decoy bait and resets combo', () => {
    const s = startNewMatch(profile, 11);
    s.stats.combo = 9;
    s.targets = [];
    const decoy = spawnTarget(s, 2, 'decoy');
    decoy.dist = 0.32;

    const res = fireIntercept(s, 2);
    expect(res.quality).toBe('decoy');
    expect(s.stats.combo).toBe(0);
    expect(s.stats.decoyHits).toBe(1);
    expect(s.coreShield).toBe(88);
  });

  it('rewards discipline bonus when red decoy safely passes core', () => {
    const s = startNewMatch(profile, 12);
    s.targets = [];
    const decoy = spawnTarget(s, 3, 'decoy');
    decoy.dist = CORE_BREACH_DIST + 0.005;

    stepMatch(s, 0.04);
    expect(s.targets.length).toBe(0);
    expect(s.stats.decoyDisciplines).toBe(1);
    expect(s.stats.score).toBe(150);
  });

  it('activates overdrive only at 100% charge and doubles intercept score', () => {
    const s = startNewMatch(profile, 15);
    expect(triggerOverdrive(s)).toBe(false);

    s.overdriveCharge = 100;
    expect(triggerOverdrive(s)).toBe(true);
    expect(s.overdriveRemainingMs).toBeGreaterThan(3000);
    expect(s.stats.overdriveActivations).toBe(1);

    s.targets = [];
    const t = spawnTarget(s, 0, 'clutch');
    t.dist = 0.3;
    const res = fireIntercept(s, 0);
    expect(res.pointsDelta).toBe(1500); // 500 * 1.5 perfect * 2x overdrive
  });

  it('transitions cleanly through opening, rotation, overtime, and results at 60s', () => {
    expect(getPhaseForElapsed(5000, 60000)).toBe('opening');
    expect(getPhaseForElapsed(30000, 60000)).toBe('rotation');
    expect(getPhaseForElapsed(50000, 60000)).toBe('overtime');

    const s = createMatchState(profile, 99, 'playing');
    s.elapsedMs = 59980;
    s.remainingMs = 20;
    stepMatch(s, 0.04);
    expect(s.mode).toBe('results');
    expect(s.pendingAudio).toContain('finish');
  });

  it('computes accurate median reaction, precision %, and grade tiers', () => {
    expect(computeMedian([])).toBe(0);
    expect(computeMedian([300, 180, 240])).toBe(240);
    expect(computeMedian([200, 260, 220, 280])).toBe(240);
    expect(computeGrade(30000)).toBe('S+');
    expect(computeGrade(21000)).toBe('S');
    expect(computeGrade(14000)).toBe('A');
    expect(computeGrade(8000)).toBe('B');
    expect(computeGrade(2000)).toBe('C');

    const s = startNewMatch(profile, 5);
    s.stats.perfectHits = 8;
    s.stats.goodHits = 2;
    s.stats.misses = 2;
    expect(computePrecisionPct(s.stats)).toBe(83);
  });

  it('validates custom operator tempo JSON safely and rejects out-of-range BPM', () => {
    const ok = parseTempoProfileJson(JSON.stringify({ name: 'LCS LAN', bpm: 132, durationSec: 45, baseSpeed: 0.38 }));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.profile.bpm).toBe(132);
      expect(ok.profile.durationSec).toBe(45);
    }

    const bad = parseTempoProfileJson(JSON.stringify({ name: 'Broken', bpm: 999 }));
    expect(bad.ok).toBe(false);

    // Probability sum normalization (prevents standard packets from hitting 0% in overtime)
    const extreme = parseTempoProfileJson(
      JSON.stringify({ name: 'Extreme', bpm: 130, decoyChance: 0.45, armorChance: 0.45, clutchChance: 0.4 }),
    );
    expect(extreme.ok).toBe(true);
    if (extreme.ok) {
      const p = extreme.profile;
      expect(p.decoyChance + p.armorChance + p.clutchChance * 1.65).toBeLessThanOrEqual(0.751);
    }

    // Non-ASCII custom name generates non-colliding slug id
    const jp = parseTempoProfileJson(JSON.stringify({ name: '東京大会', bpm: 128 }));
    expect(jp.ok).toBe(true);
    if (jp.ok) {
      expect(jp.profile.id).not.toBe('custom-');
      expect(jp.profile.id).not.toBe('custom--');
    }
  });

  it('preserves combo on TOO EARLY whiff when an incoming target is visible in lane', () => {
    const s = startNewMatch(profile, 21);
    s.stats.combo = 5;
    s.targets = [];
    const far = spawnTarget(s, 0, 'packet');
    far.dist = 0.95;

    const res = fireIntercept(s, 0);
    expect(res.hit).toBe(false);
    expect(s.lastHitLabel).toBe('TOO EARLY');
    expect(s.stats.combo).toBe(5);
  });
});
