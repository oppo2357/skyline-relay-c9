import { BoothSynth } from './audio/synth';
import {
  computeGrade,
  computeMedian,
  computePrecisionPct,
  createMatchState,
  fireIntercept,
  sectorFromAngle,
  startNewMatch,
  stepMatch,
  triggerOverdrive,
} from './engine/simulation';
import { BUILTIN_TEMPO_PROFILES, parseTempoProfileJson } from './engine/tempo';
import type { LeaderboardEntry, MatchState, SectorId, TempoProfile } from './engine/types';
import {
  loadLeaderboard,
  renderMatchCardPng,
  resetLeaderboard,
  saveScoreEntry,
} from './kiosk/leaderboard';
import { drawArena } from './render/canvasRenderer';

const canvas = document.getElementById('arena-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const hudScore = document.getElementById('hud-score')!;
const hudCombo = document.getElementById('hud-combo')!;
const hudReaction = document.getElementById('hud-reaction')!;
const hudPhase = document.getElementById('hud-phase')!;
const hudTimer = document.getElementById('hud-timer')!;
const hudOdPct = document.getElementById('hud-od-pct')!;
const hudOdFill = document.getElementById('hud-od-fill') as HTMLElement;
const profileBadge = document.getElementById('profile-badge')!;

const playingControls = document.getElementById('playing-controls') as HTMLElement;
const btnOverdrive = document.getElementById('btn-overdrive') as HTMLButtonElement;
const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;
const btnBackAttract = document.getElementById('btn-back-attract') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnOperator = document.getElementById('btn-operator') as HTMLButtonElement;
const btnCloseOperator = document.getElementById('btn-close-operator') as HTMLButtonElement;
const btnApplyJson = document.getElementById('btn-apply-json') as HTMLButtonElement;
const btnResetLb = document.getElementById('btn-reset-lb') as HTMLButtonElement;
const btnExportCard = document.getElementById('btn-export-card') as HTMLButtonElement;

const overlayAttract = document.getElementById('overlay-attract') as HTMLElement;
const overlayResults = document.getElementById('overlay-results') as HTMLElement;
const overlayOperator = document.getElementById('overlay-operator') as HTMLElement;

const attractLbEl = document.getElementById('attract-leaderboard')!;
const resultsLbEl = document.getElementById('results-leaderboard')!;
const presetButtonsEl = document.getElementById('preset-buttons')!;
const tempoJsonInput = document.getElementById('tempo-json-input') as HTMLTextAreaElement;
const tempoJsonStatus = document.getElementById('tempo-json-status')!;

const resScore = document.getElementById('res-score')!;
const resGrade = document.getElementById('res-grade')!;
const resReaction = document.getElementById('res-reaction')!;
const resCombo = document.getElementById('res-combo')!;
const resPrecision = document.getElementById('res-precision')!;
const resPerfect = document.getElementById('res-perfect')!;
const initialsForm = document.getElementById('initials-form') as HTMLFormElement;
const initialsInput = document.getElementById('initials-input') as HTMLInputElement;
const btnSaveScore = document.getElementById('btn-save-score') as HTMLButtonElement;

const synth = new BoothSynth();
let activeProfile: TempoProfile = BUILTIN_TEMPO_PROFILES[0];
let state: MatchState = createMatchState(activeProfile, 20261202, 'attract');
let leaderboard: LeaderboardEntry[] = loadLeaderboard();
let lastArenaRadius = 240;
let scoreSavedForMatch = false;
let resultsEnteredAt = 0;
let lastInputAt = performance.now();
let lastSavedTimestampIso: string | null = null;

function markInput(): void {
  lastInputAt = performance.now();
}

// Touch keyboards, paste and composition need not generate keydown.
initialsInput.addEventListener('input', markInput);
initialsInput.addEventListener('compositionupdate', markInput);
overlayResults.addEventListener('pointerdown', markInput);

function resetInitials(): void {
  initialsInput.blur();
  initialsInput.value = initialsInput.defaultValue;
}

function resizeCanvas(): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderLeaderboardList(targetEl: HTMLElement, rows: LeaderboardEntry[]): void {
  targetEl.textContent = '';
  rows.slice(0, 5).forEach((r, idx) => {
    const li = document.createElement('li');
    li.className = `lb-row${lastSavedTimestampIso && r.timestampIso === lastSavedTimestampIso ? ' lb-row--you' : ''}`;

    const cells: Array<[string, string]> = [
      ['lb-rank', `#${idx + 1}`],
      ['lb-init', r.initials],
      ['lb-score', r.score.toLocaleString('en-US')],
      ['lb-ms', r.medianReactionMs > 0 ? `${r.medianReactionMs}ms` : '--'],
      ['lb-combo', `${r.peakCombo}x`],
      ['lb-grade', r.grade],
    ];
    for (const [cls, txt] of cells) {
      const sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = txt;
      li.appendChild(sp);
    }
    targetEl.appendChild(li);
  });
}

function renderPresets(): void {
  presetButtonsEl.innerHTML = BUILTIN_TEMPO_PROFILES.map(
    (p) => `
    <button type="button" class="preset-btn" data-profile-id="${p.id}">
      <div class="preset-name">${p.name}</div>
      <div class="preset-meta">${p.bpm} BPM · ${p.durationSec}s</div>
    </button>`,
  ).join('');

  syncPresetSelection();
  presetButtonsEl.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = BUILTIN_TEMPO_PROFILES.find((p) => p.id === btn.dataset.profileId);
      if (found) {
        setProfile(found);
      }
    });
  });
}

function setProfile(profile: TempoProfile): void {
  activeProfile = profile;
  profileBadge.textContent = `${profile.name.toUpperCase()} · ${profile.bpm} BPM`;
  if (state.mode !== 'playing') {
    state = createMatchState(activeProfile, Date.now() & 0x7fffffff, 'attract');
    syncOverlays();
  }
  syncPresetSelection();
}

function syncPresetSelection(): void {
  // Keep the focused button mounted while changing the tempo.
  presetButtonsEl.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach(btn => {
    const selected = btn.dataset.profileId === activeProfile.id;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
}

function syncOverlays(): void {
  overlayAttract.hidden = state.mode !== 'attract';
  overlayResults.hidden = state.mode !== 'results';
  playingControls.hidden = state.mode !== 'playing';

  if (state.mode === 'attract') {
    resetInitials();
    renderLeaderboardList(attractLbEl, leaderboard);
  }
  if (state.mode === 'results') {
    const medianMs = computeMedian(state.stats.reactionTimesMs);
    const precision = computePrecisionPct(state.stats);
    const grade = computeGrade(state.stats.score);
    resScore.textContent = state.stats.score.toLocaleString('en-US');
    resGrade.textContent = grade;
    resReaction.textContent = medianMs > 0 ? `${medianMs} ms` : '-- ms';
    resCombo.textContent = `${state.stats.peakCombo}x`;
    resPrecision.textContent = `${precision}%`;
    resPerfect.textContent = `${state.stats.perfectHits} / ${state.stats.decoyDisciplines}`;
    btnSaveScore.disabled = scoreSavedForMatch;
    btnSaveScore.textContent = scoreSavedForMatch ? 'SAVED' : 'SAVE SCORE';
    renderLeaderboardList(resultsLbEl, leaderboard);
  }
}

function beginMatch(): void {
  resetInitials();
  markInput();
  synth.unlock();
  setOperatorOpen(false);
  scoreSavedForMatch = false;
  state = startNewMatch(activeProfile);
  syncOverlays();
}

function pointerSector(clientX: number, clientY: number): SectorId {
  const rect = canvas.getBoundingClientRect();
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  // Deadzone near center prevents accidental touch-kiosk sector flips
  if (Math.hypot(dx, dy) < rect.width * 0.06) {
    return state.activeSector;
  }
  return sectorFromAngle(Math.atan2(dy, dx));
}

canvas.addEventListener('pointermove', (e) => {
  if (state.mode !== 'playing') return;
  markInput();
  state.activeSector = pointerSector(e.clientX, e.clientY);
});

canvas.addEventListener('pointerdown', (e) => {
  markInput();
  if (state.mode !== 'playing') return;
  synth.unlock();
  if (e.button === 2) {
    triggerOverdrive(state);
    return;
  }
  const sec = pointerSector(e.clientX, e.clientY);
  fireIntercept(state, sec, lastArenaRadius);
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

window.addEventListener('keydown', (e) => {
  markInput();
  if (e.repeat) return;
  if (!overlayOperator.hidden) {
    if (e.key === 'Escape') closeOperator();
    if (e.key === 'Tab') {
      const first = overlayOperator.querySelector<HTMLElement>('button:enabled, textarea:enabled');
      const current = document.activeElement;
      if (e.shiftKey && (current === overlayOperator || current === first)) {
        e.preventDefault();
        btnCloseOperator.focus();
      } else if (!e.shiftKey && current === btnCloseOperator && first) {
        e.preventDefault();
        first.focus();
      }
    }
    return;
  }
  if (document.activeElement === initialsInput) return;
  // Native Space activates a focused button on keyup. Do not start a game as well.
  if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;

  if (e.code === 'Space') {
    e.preventDefault();
    if (state.mode === 'attract') {
      beginMatch();
    } else if (state.mode === 'results') {
      // 1.5s lock prevents Space-mashing players from accidentally skipping their results screen
      if (performance.now() - resultsEnteredAt >= 1500) {
        beginMatch();
      }
    } else if (state.mode === 'playing') {
      fireIntercept(state, undefined, lastArenaRadius);
    }
    return;
  }

  if (state.mode !== 'playing') return;

  if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
    state.activeSector = 0;
  } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
    state.activeSector = 1;
  } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
    state.activeSector = 2;
  } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
    state.activeSector = 3;
  } else if (e.key === 'Shift' || e.key === 'e' || e.key === 'E') {
    triggerOverdrive(state);
  }
});

btnStart.addEventListener('click', beginMatch);
btnPlayAgain.addEventListener('click', beginMatch);
btnBackAttract.addEventListener('click', () => {
  state = createMatchState(activeProfile, Date.now() & 0x7fffffff, 'attract');
  syncOverlays();
});

btnOverdrive.addEventListener('click', () => {
  triggerOverdrive(state);
});

btnMute.addEventListener('click', () => {
  const next = !synth.isMuted();
  synth.setMuted(next);
  btnMute.textContent = next ? 'SFX OFF' : 'SFX ON';
});

function setOperatorOpen(open: boolean): void {
  if (open === !overlayOperator.hidden) return;
  overlayOperator.hidden = !open;
  btnOperator.setAttribute('aria-expanded', String(open));
  document.querySelectorAll<HTMLElement>('#app > header, .arena-stage > :not(#overlay-operator)')
    .forEach(el => { el.inert = open; });
}

function closeOperator(): void {
  setOperatorOpen(false);
  btnOperator.focus({ preventScroll: true });
}

btnOperator.addEventListener('click', () => {
  if (!overlayOperator.hidden) return closeOperator();
  renderPresets();
  setOperatorOpen(true);
  overlayOperator.focus({ preventScroll: true });
});

btnCloseOperator.addEventListener('click', closeOperator);

btnApplyJson.addEventListener('click', () => {
  const res = parseTempoProfileJson(tempoJsonInput.value);
  if (!res.ok) {
    tempoJsonStatus.textContent = `Validation error: ${res.error}`;
    tempoJsonStatus.classList.add('err');
    return;
  }
  tempoJsonStatus.textContent = `Loaded "${res.profile.name}" (${res.profile.bpm} BPM, ${res.profile.durationSec}s)`;
  tempoJsonStatus.classList.remove('err');
  setProfile(res.profile);
});

btnResetLb.addEventListener('click', () => {
  leaderboard = resetLeaderboard();
  renderLeaderboardList(attractLbEl, leaderboard);
  renderLeaderboardList(resultsLbEl, leaderboard);
  tempoJsonStatus.textContent = 'Booth leaderboard reset to benchmark defaults.';
  tempoJsonStatus.classList.remove('err');
});

initialsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.mode !== 'results' || scoreSavedForMatch) return;
  markInput();
  const medianMs = computeMedian(state.stats.reactionTimesMs);
  const grade = computeGrade(state.stats.score);
  leaderboard = saveScoreEntry({
    initials: initialsInput.value || 'C9P',
    score: state.stats.score,
    grade,
    medianReactionMs: medianMs,
    peakCombo: state.stats.peakCombo,
    profileId: state.profile.id,
  });
  scoreSavedForMatch = true;
  syncOverlays();
});

btnExportCard.addEventListener('click', () => {
  const url = renderMatchCardPng({
    initials: (initialsInput.value || 'C9P').toUpperCase().slice(0, 3),
    score: state.stats.score,
    grade: computeGrade(state.stats.score),
    medianReactionMs: computeMedian(state.stats.reactionTimesMs),
    peakCombo: state.stats.peakCombo,
    precisionPct: computePrecisionPct(state.stats),
    profileName: state.profile.name,
  });
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = `cloud9-skyline-relay-${Date.now()}.png`;
  a.click();
});

function updateHud(): void {
  hudScore.textContent = state.stats.score.toLocaleString('en-US');
  hudCombo.textContent = `${state.stats.combo}x`;
  const median = computeMedian(state.stats.reactionTimesMs);
  hudReaction.textContent = median > 0 ? `${median} ms` : '-- ms';
  hudPhase.textContent = state.phase.toUpperCase();
  hudTimer.textContent = `${(state.remainingMs / 1000).toFixed(1)}s`;

  const odPct = state.overdriveRemainingMs > 0
    ? Math.round((state.overdriveRemainingMs / 3600) * 100)
    : Math.round(state.overdriveCharge);
  hudOdPct.textContent = state.overdriveRemainingMs > 0 ? 'ACTIVE 2X' : `${odPct}%`;
  hudOdFill.style.width = `${odPct}%`;
  const isReady = state.overdriveCharge >= 100 && state.overdriveRemainingMs <= 0;
  btnOverdrive.disabled = !isReady;
  btnOverdrive.classList.toggle('ready', isReady);
}

let lastFrameTs = performance.now();
function loop(now: number): void {
  const dtSec = Math.min(0.05, (now - lastFrameTs) / 1000);
  lastFrameTs = now;

  const prevMode = state.mode;
  stepMatch(state, dtSec, lastArenaRadius);

  if (state.pendingAudio.length > 0) {
    for (const cue of state.pendingAudio) {
      synth.play(cue, state.stats.combo);
    }
    state.pendingAudio.length = 0;
  }

  if (prevMode !== state.mode) {
    if (state.mode === 'results') {
      resultsEnteredAt = performance.now();
    }
    syncOverlays();
  }

  // Booth Kiosk Auto-Reset Idle Watchdog (returns unattended station cleanly to Attract mode)
  const checkedAt = performance.now();
  const idleMs = checkedAt - lastInputAt;
  if (
    (state.mode === 'results' && checkedAt - Math.max(lastInputAt, resultsEnteredAt) > 20_000) ||
    (state.mode === 'playing' && idleMs > 12_000 && state.elapsedMs > 8_000)
  ) {
    setOperatorOpen(false);
    state = createMatchState(activeProfile, Date.now() & 0x7fffffff, 'attract');
    lastInputAt = checkedAt;
    syncOverlays();
  }

  const rect = canvas.getBoundingClientRect();
  lastArenaRadius = drawArena(ctx, state, rect.width, rect.height);
  updateHud();
  requestAnimationFrame(loop);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
renderPresets();
syncOverlays();
requestAnimationFrame(loop);
