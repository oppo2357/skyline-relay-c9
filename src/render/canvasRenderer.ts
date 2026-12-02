import {
  CORE_BREACH_DIST,
  INTERCEPT_RING_OUTER,
  PERFECT_RING_INNER,
  PERFECT_RING_OUTER,
  SECTOR_ANGLES,
  targetWorldPosition,
} from '../engine/simulation';
import type { MatchState, SectorId, TargetEntity } from '../engine/types';

const SECTOR_SHORT: Record<SectorId, string> = {
  0: 'N · W',
  1: 'E · D',
  2: 'S · S',
  3: 'W · A',
};

export function drawArena(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  width: number,
  height: number,
): number {
  const cx = width / 2;
  const cy = height / 2;
  const arenaRadius = Math.min(width, height) * 0.43;

  // Screen shake offset
  const shakeX = state.shakeIntensity > 0.2 ? (Math.random() - 0.5) * state.shakeIntensity * 1.4 : 0;
  const shakeY = state.shakeIntensity > 0.2 ? (Math.random() - 0.5) * state.shakeIntensity * 1.4 : 0;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Daylight Stadium Telemetry Surface (crisp light arena; shifts cool cobalt tint in Overdrive)
  const isOverdrive = state.overdriveRemainingMs > 0;
  const bgGrad = ctx.createRadialGradient(cx, cy, arenaRadius * 0.08, cx, cy, Math.max(width, height) * 0.72);
  if (isOverdrive) {
    bgGrad.addColorStop(0, '#E3F7FF');
    bgGrad.addColorStop(0.55, '#CBEBFA');
    bgGrad.addColorStop(1, '#A9D9F2');
  } else {
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(0.62, '#F3F9FD');
    bgGrad.addColorStop(1, '#E3EFF8');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid lines (stadium broadcast floor aesthetic)
  ctx.strokeStyle = isOverdrive ? 'rgba(0, 122, 184, 0.12)' : 'rgba(8, 28, 56, 0.05)';
  ctx.lineWidth = 1;
  const gridStep = 44;
  ctx.beginPath();
  for (let x = (cx % gridStep); x < width; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = (cy % gridStep); y < height; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  ctx.translate(cx + shakeX, cy + shakeY);

  // Beat pulse expansion
  const beatKick = Math.pow(1 - state.beatPhase, 3);

  // Outer perimeter ring
  ctx.beginPath();
  ctx.arc(0, 0, arenaRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(8, 28, 56, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Sector wedges & active highlight
  ([0, 1, 2, 3] as SectorId[]).forEach((sec) => {
    const centerAngle = SECTOR_ANGLES[sec];
    const startA = centerAngle - Math.PI / 4;
    const endA = centerAngle + Math.PI / 4;
    const isActive = state.activeSector === sec && state.mode === 'playing';

    if (isActive) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, arenaRadius, startA, endA);
      ctx.closePath();
      ctx.fillStyle = isOverdrive ? 'rgba(0, 174, 239, 0.18)' : 'rgba(0, 174, 239, 0.10)';
      ctx.fill();
      ctx.restore();
    }

    // Diagonal sector divider lines
    ctx.beginPath();
    ctx.moveTo(Math.cos(startA) * arenaRadius * CORE_BREACH_DIST, Math.sin(startA) * arenaRadius * CORE_BREACH_DIST);
    ctx.lineTo(Math.cos(startA) * arenaRadius, Math.sin(startA) * arenaRadius);
    ctx.strokeStyle = 'rgba(8, 28, 56, 0.11)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Sector axis guide rail
    ctx.beginPath();
    ctx.moveTo(Math.cos(centerAngle) * arenaRadius * CORE_BREACH_DIST, Math.sin(centerAngle) * arenaRadius * CORE_BREACH_DIST);
    ctx.lineTo(Math.cos(centerAngle) * arenaRadius, Math.sin(centerAngle) * arenaRadius);
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = isActive ? 'rgba(0, 174, 239, 0.55)' : 'rgba(8, 28, 56, 0.12)';
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Outer perimeter sector tag
    const tagR = arenaRadius + 22;
    ctx.fillStyle = isActive ? '#0052A5' : '#58708E';
    ctx.font = `${isActive ? '800' : '700'} 12px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(SECTOR_SHORT[sec], Math.cos(centerAngle) * tagR, Math.sin(centerAngle) * tagR);
  });

  // Intercept outer zone ring
  ctx.beginPath();
  ctx.arc(0, 0, arenaRadius * INTERCEPT_RING_OUTER, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 174, 239, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // PERFECT Precision Band (subtle gold ring — unmistakable visual target!)
  const perfOuterR = arenaRadius * PERFECT_RING_OUTER;
  const perfInnerR = arenaRadius * PERFECT_RING_INNER;
  ctx.beginPath();
  ctx.arc(0, 0, (perfOuterR + perfInnerR) / 2, 0, Math.PI * 2);
  ctx.strokeStyle = isOverdrive ? 'rgba(255, 184, 0, 0.28)' : 'rgba(255, 184, 0, 0.17)';
  ctx.lineWidth = perfOuterR - perfInnerR;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, perfOuterR + beatKick * 2.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 184, 0, 0.72)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // "PERFECT RING" micro-label placed cleanly on upper-right diagonal (never overlaps cardinal lane callouts)
  ctx.fillStyle = '#B87B00';
  ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PERFECT RING', perfOuterR * 0.72 + 6, -perfOuterR * 0.72 - 4);

  // Shockwaves
  for (const sw of state.shockwaves) {
    const alpha = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = sw.lineWidth * alpha;
    ctx.stroke();
    ctx.restore();
  }

  // Incoming Targets
  for (const t of state.targets) {
    drawTarget(ctx, t, arenaRadius, beatKick);
  }

  // Particles
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Central Cloud9 Relay Core & Turret Pointer
  const coreR = arenaRadius * CORE_BREACH_DIST;
  ctx.save();
  // Core shadow ring
  ctx.beginPath();
  ctx.arc(0, 0, coreR + 6 + beatKick * 3, 0, Math.PI * 2);
  ctx.fillStyle = isOverdrive ? 'rgba(0, 174, 239, 0.25)' : 'rgba(0, 174, 239, 0.14)';
  ctx.fill();

  // Turret directional beam arc
  ctx.rotate(state.aimAngleRad);
  ctx.beginPath();
  ctx.moveTo(coreR + 4, -8);
  ctx.lineTo(coreR + 24, 0);
  ctx.lineTo(coreR + 4, 8);
  ctx.closePath();
  ctx.fillStyle = isOverdrive ? '#FFB800' : '#00AEEF';
  ctx.fill();
  ctx.restore();

  // Core disk
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fillStyle = '#081C38';
  ctx.fill();
  ctx.strokeStyle = isOverdrive ? '#FFB800' : '#00AEEF';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Core shield arc gauge around center
  const shieldRatio = state.coreShield / 100;
  ctx.beginPath();
  ctx.arc(0, 0, coreR - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shieldRatio);
  ctx.strokeStyle = shieldRatio > 0.35 ? '#00D4FF' : '#E52E4D';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Core emblem ("C9")
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('C9', 0, 1);

  // Floating Callouts
  for (const c of state.callouts) {
    const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = c.color;
    ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.text, c.x, c.y);
    if (c.subtext) {
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(c.subtext, c.x, c.y + 13);
    }
    ctx.restore();
  }

  ctx.restore();
  return arenaRadius;
}

function drawTarget(
  ctx: CanvasRenderingContext2D,
  target: TargetEntity,
  arenaRadius: number,
  beatKick: number,
): void {
  const pos = targetWorldPosition(target, arenaRadius);
  const inPerfect = target.dist <= PERFECT_RING_OUTER && target.dist >= PERFECT_RING_INNER - 0.04;

  // Approach trail line toward outer rim
  const angle = SECTOR_ANGLES[target.sector] + target.laneOffsetRad;
  const tailDist = Math.min(1.02, target.dist + 0.09);
  const tx = Math.cos(angle) * tailDist * arenaRadius;
  const ty = Math.sin(angle) * tailDist * arenaRadius;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(pos.x, pos.y);
  ctx.lineWidth = 3;
  ctx.strokeStyle =
    target.kind === 'decoy'
      ? 'rgba(229, 46, 77, 0.35)'
      : target.kind === 'clutch'
        ? 'rgba(255, 184, 0, 0.55)'
        : target.kind === 'armor'
          ? 'rgba(0, 82, 165, 0.4)'
          : 'rgba(0, 174, 239, 0.45)';
  ctx.stroke();

  ctx.translate(pos.x, pos.y);

  // Outer halo when inside PERFECT zone (non-decoy only!)
  if (inPerfect && target.kind !== 'decoy') {
    ctx.beginPath();
    ctx.arc(0, 0, 22 + beatKick * 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#FFB800';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  if (target.kind === 'packet') {
    // Crisp Cyan Diamond
    const s = 14 + beatKick * 1.5;
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#00AEEF';
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#081C38';
    ctx.lineWidth = 2;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
  } else if (target.kind === 'armor') {
    // Cobalt Hexagon (shows remaining HP pip)
    const r = 16;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = target.hp === 2 ? '#0052A5' : '#3E92E5';
    ctx.fill();
    ctx.strokeStyle = '#081C38';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(target.hp), 0, 0.5);
  } else if (target.kind === 'decoy') {
    // Crimson X-Triangle Warning Bait ("DO NOT HIT")
    const r = 15;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, r * 0.85);
    ctx.lineTo(-r, r * 0.85);
    ctx.closePath();
    ctx.fillStyle = '#E52E4D';
    ctx.fill();
    ctx.strokeStyle = '#520815';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×', 0, 3);
  } else {
    // Gold Clutch Star Orb
    const r = 16 + beatKick * 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FFB800';
    ctx.fill();
    ctx.strokeStyle = '#081C38';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#081C38';
    ctx.font = '900 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 0.5);
  }

  ctx.restore();
}
