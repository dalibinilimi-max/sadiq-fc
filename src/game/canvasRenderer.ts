import { type MatchSnapshot, PITCH, type PlayerEntity, type TeamSide } from './types';

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

const SKIN_TONES = ['#6D4428', '#8D5524', '#C68642', '#4A2B18', '#D9A066', '#5C3820'];
const HAIR_COLORS = ['#111827', '#1F1612', '#2B1D14', '#0B0F1A', '#3B2818', '#1C1917'];

const confettiParticles: Confetti[] = [];
let pitchImg: HTMLImageElement | null = null;
let pitchImgLoaded = false;

// Smooth broadcast camera tracking
let camX = PITCH.WIDTH / 2;
let camY = PITCH.HEIGHT / 2;
let animClock = 0;

export function ensurePitchTexture() {
  if (pitchImg || typeof window === 'undefined') return;
  pitchImg = new Image();
  pitchImg.crossOrigin = 'anonymous';
  pitchImg.onload = () => {
    pitchImgLoaded = true;
  };
  pitchImg.src = '/src/assets/images/pitch_texture_grass_1798471225424.jpg';
}

export function spawnGoalConfetti(goalX: number, teamColor: string) {
  confettiParticles.length = 0;
  const colors = ['#FACC15', '#FFFFFF', teamColor, '#38BDF8', '#22C55E'];
  for (let i = 0; i < 80; i++) {
    const dir = goalX > PITCH.WIDTH / 2 ? -1 : 1;
    confettiParticles.push({
      x: goalX + (Math.random() - 0.5) * 40,
      y: PITCH.HEIGHT / 2 + (Math.random() - 0.5) * 190,
      vx: dir * (70 + Math.random() * 260) + (Math.random() - 0.5) * 130,
      vy: -90 + (Math.random() - 0.5) * 280,
      size: 5 + Math.random() * 6,
      color: colors[i % colors.length],
      life: 1.5 + Math.random() * 0.9,
    });
  }
}

export function renderMatchFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  snap: MatchSnapshot,
  mySide: TeamSide,
  dt: number
) {
  ensurePitchTexture();
  animClock += dt;

  // Deep stadium night surround
  ctx.save();
  ctx.fillStyle = '#06111F';
  ctx.fillRect(0, 0, width, height);

  // Subtle floodlight radial atmosphere
  const glow = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    Math.min(width, height) * 0.1,
    width / 2,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  glow.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
  glow.addColorStop(1, 'rgba(6, 17, 31, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Dynamic broadcast zoom camera — makes footballers BIG & crisp like eFootball/DLS!
  const aspect = width / Math.max(1, height);
  const viewWorldW = aspect >= 1.45 ? 860 : 720;
  const viewWorldH = viewWorldW / Math.max(0.8, aspect);
  const zoomScale = width / viewWorldW;

  const targetCamX = Math.max(
    viewWorldW / 2 - 48,
    Math.min(PITCH.WIDTH - viewWorldW / 2 + 48, snap.ball.x * 0.72 + PITCH.WIDTH * 0.14)
  );
  const targetCamY = Math.max(
    viewWorldH / 2 - 58,
    Math.min(PITCH.HEIGHT - viewWorldH / 2 + 42, snap.ball.y * 0.58 + PITCH.HEIGHT * 0.21)
  );

  // If the viewport is taller than the pitch, keep camera centered nicely
  const finalTargetX = viewWorldW > PITCH.WIDTH + 80 ? PITCH.WIDTH / 2 : targetCamX;
  const finalTargetY = viewWorldH > PITCH.HEIGHT + 80 ? PITCH.HEIGHT / 2 : targetCamY;

  camX += (finalTargetX - camX) * Math.min(1, dt * 6.5);
  camY += (finalTargetY - camY) * Math.min(1, dt * 6.5);

  ctx.translate(width / 2, height / 2);
  ctx.scale(zoomScale, zoomScale);
  ctx.translate(-camX, -camY);

  // Stadium perimeter advertising & crowd stand backdrop
  drawStadiumSurround(ctx, snap);

  // Lush striped emerald grass pitch
  if (pitchImgLoaded && pitchImg) {
    ctx.save();
    roundRect(ctx, 0, 0, PITCH.WIDTH, PITCH.HEIGHT, 3);
    ctx.clip();
    ctx.drawImage(pitchImg, -100, -56, PITCH.WIDTH + 200, PITCH.HEIGHT + 112);
    ctx.fillStyle = 'rgba(6, 32, 18, 0.12)';
    ctx.fillRect(0, 0, PITCH.WIDTH, PITCH.HEIGHT);
    ctx.restore();
  } else {
    const stripes = 14;
    const sw = PITCH.WIDTH / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#167F3C' : '#146B33';
      ctx.fillRect(i * sw, 0, sw + 0.5, PITCH.HEIGHT);
    }
  }

  // Subtle floodlight edge shading
  const pv = ctx.createRadialGradient(
    PITCH.WIDTH / 2,
    PITCH.HEIGHT / 2,
    180,
    PITCH.WIDTH / 2,
    PITCH.HEIGHT / 2,
    680
  );
  pv.addColorStop(0, 'rgba(255,255,255,0.08)');
  pv.addColorStop(1, 'rgba(3,16,9,0.32)');
  ctx.fillStyle = pv;
  ctx.fillRect(0, 0, PITCH.WIDTH, PITCH.HEIGHT);

  // Crisp chalk white lines
  drawPitchLines(ctx);

  // Goal nets
  drawGoalNet(ctx, 'left', snap.phase === 'goal' && snap.ball.x < 10);
  drawGoalNet(ctx, 'right', snap.phase === 'goal' && snap.ball.x > PITCH.WIDTH - 10);

  // Depth-sort realistic footballers + ball by Y position so closer players overlap farther ones naturally!
  const renderQueue: Array<{ y: number; draw: () => void }> = [];

  for (const p of snap.players) {
    renderQueue.push({
      y: p.y,
      draw: () => drawArticulatedFootballer(ctx, p, snap, mySide),
    });
  }
  renderQueue.push({
    y: snap.ball.y + 4,
    draw: () => drawBall(ctx, snap),
  });
  renderQueue.sort((a, b) => a.y - b.y);
  for (const item of renderQueue) {
    item.draw();
  }

  // Goal celebration confetti
  if (confettiParticles.length > 0) {
    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const c = confettiParticles[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vx *= 0.96;
      c.vy *= 0.96;
      c.life -= dt;
      if (c.life <= 0) {
        confettiParticles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.65);
    }
    ctx.globalAlpha = 1;
  }

  // Center broadcast banner on Goal / Halftime / Kickoff
  ctx.restore();
  ctx.save();
  if (snap.phase === 'goal') {
    const club = snap.scorerTeam === 'home' ? snap.homeClub : snap.awayClub;
    const starName = getPlayerDisplayName(club.stars, snap.scorerNumber ?? 9, snap.scorerTeam === 'home' ? 5 : 5);
    drawScreenBanner(ctx, width, height, 'GOAL!', `${club.clubName} · ${starName} #${snap.scorerNumber ?? 9}`, '#FACC15');
  } else if (snap.phase === 'halftime') {
    drawScreenBanner(ctx, width, height, 'HALF TIME', `${snap.homeClub.shortName} ${snap.homeScore} — ${snap.awayScore} ${snap.awayClub.shortName}`, '#F8FAFC');
  } else if (snap.phase === 'kickoff' && snap.clockSec < 1) {
    drawScreenBanner(ctx, width, height, 'KICK OFF', `${snap.homeClub.clubName} vs ${snap.awayClub.clubName}`, '#FACC15');
  }
  ctx.restore();
}

function getPlayerDisplayName(stars: string[] | undefined, jerseyNumber: number, slotIdx: number): string {
  if (stars && stars[slotIdx]) return stars[slotIdx];
  return `#${jerseyNumber}`;
}

function drawStadiumSurround(ctx: CanvasRenderingContext2D, snap: MatchSnapshot) {
  // Green turf apron outside touchlines
  ctx.fillStyle = '#0D4A28';
  roundRect(ctx, -56, -42, PITCH.WIDTH + 112, PITCH.HEIGHT + 84, 18);
  ctx.fill();

  // Digital stadium LED advertising boards along top touchline
  const boardY = -26;
  ctx.fillStyle = '#071324';
  ctx.fillRect(-10, boardY, PITCH.WIDTH + 20, 14);
  ctx.fillStyle = snap.homeClub.kitPrimary;
  ctx.fillRect(0, boardY + 2, 240, 10);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(250, boardY + 2, 240, 10);
  ctx.fillStyle = '#15803D';
  ctx.fillRect(500, boardY + 2, 240, 10);
  ctx.fillStyle = snap.awayClub.kitPrimary;
  ctx.fillRect(750, boardY + 2, 240, 10);

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '800 8px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SADIQ FC CHAMPIONS', 370, boardY + 7);
  ctx.fillText('LIVE MATCH ARENA', 620, boardY + 7);

  // Subtle blurred crowd seating silhouette strip at top
  ctx.fillStyle = '#0F1E33';
  ctx.fillRect(-60, -78, PITCH.WIDTH + 120, 50);
  for (let cx = -40; cx < PITCH.WIDTH + 40; cx += 14) {
    const row = Math.abs(Math.sin(cx * 0.37)) > 0.5 ? '#1E3A5F' : '#263850';
    ctx.fillStyle = row;
    ctx.fillRect(cx, -70, 9, 8);
    ctx.fillStyle = cx % 42 === 0 ? '#EAB308' : cx % 28 === 0 ? '#E2E8F0' : '#334155';
    ctx.fillRect(cx + 1, -56, 8, 9);
    ctx.fillStyle = cx % 35 === 0 ? '#DC2626' : '#1E293B';
    ctx.fillRect(cx + 2, -43, 8, 9);
  }
}

function drawArticulatedFootballer(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  snap: MatchSnapshot,
  mySide: TeamSide
) {
  const club = p.team === 'home' ? snap.homeClub : snap.awayClub;
  const slotIdx = p.id % 6;
  const isMyActive = p.id === (mySide === 'home' ? snap.homeControlledId : snap.awayControlledId);
  const isOppActive = p.id === (mySide === 'home' ? snap.awayControlledId : snap.homeControlledId);

  const jerseyColor = p.role === 'GK' ? (p.team === 'home' ? '#EAB308' : '#06B6D4') : club.kitPrimary;
  const accentColor = p.role === 'GK' ? '#071324' : club.kitSecondary;
  const shortsColor = p.role === 'GK' ? '#0F172A' : (isLightHex(jerseyColor) ? '#1E293B' : '#0F172A');
  const skinColor = SKIN_TONES[(p.id * 3 + slotIdx) % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[(p.id * 5 + slotIdx) % HAIR_COLORS.length];
  const numColor = isLightHex(jerseyColor) ? '#0F172A' : '#FFFFFF';

  const speed = Math.hypot(p.vx, p.vy);
  const isMoving = speed > 14;
  const stridePhase = animClock * (6 + Math.min(12, speed * 0.05)) + p.id * 1.7;
  const legSwing = isMoving ? Math.sin(stridePhase) * 9 : 0;
  const armSwing = isMoving ? -Math.sin(stridePhase) * 7 : 0;
  const bodyBob = isMoving ? Math.abs(Math.sin(stridePhase)) * 3.2 : Math.sin(animClock * 2.5 + p.id) * 0.8;
  const facingRight = Math.cos(p.angle) >= -0.05 ? 1 : -1;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Active player gold tactical selection ring under feet
  if (isMyActive) {
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 6, 23, 12, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Direction pip along ring
    const dx = Math.cos(p.angle) * 26;
    const dy = Math.sin(p.angle) * 13;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(dx, 6 + dy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (isOppActive && snap.ball.ownerId === p.id) {
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 6, 21, 10.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shot power arc under active player
  if (p.chargeTime > 0.05) {
    ctx.strokeStyle = p.chargeTime > 0.78 ? '#EF4444' : '#FACC15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 6, 29, 15, 0, -Math.PI, -Math.PI + Math.PI * 2 * p.chargeTime);
    ctx.stroke();
  }

  // Realistic floodlight contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(3, 7, 18, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slide tackle horizontal lean!
  const tackleTilt = p.tackleTimer > 0 ? facingRight * 0.55 : p.stunTimer > 0 ? -facingRight * 0.25 : 0;
  ctx.save();
  ctx.translate(0, -bodyBob);
  ctx.rotate(tackleTilt);

  // --- LEGS, SOCKS & BOOTS ---
  // Back leg
  drawLeg(ctx, -5, -11, -legSwing, shortsColor, jerseyColor, '#0F172A');
  // Front leg
  drawLeg(ctx, 5, -11, legSwing, shortsColor, jerseyColor, '#F8FAFC');

  // --- SHORTS ---
  ctx.fillStyle = shortsColor;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRect(ctx, -10, -19, 20, 11, 3);
  ctx.fill();
  ctx.stroke();

  // --- ARMS (swinging behind & front) ---
  drawArm(ctx, -11.5, -36, armSwing, jerseyColor, skinColor, p.role === 'GK');
  drawArm(ctx, 11.5, -36, -armSwing, jerseyColor, skinColor, p.role === 'GK');

  // --- JERSEY TORSO ---
  ctx.fillStyle = jerseyColor;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.8;
  roundRect(ctx, -11.5, -39, 23, 22, 6);
  ctx.fill();
  ctx.stroke();

  // Club sash/stripe accent on jersey
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(-11, -39, 22, 4);
  ctx.fillRect(-2.5, -35, 5, 17);
  ctx.globalAlpha = 1;

  // Bold jersey number
  ctx.fillStyle = numColor;
  ctx.font = '800 11px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, -27);

  // --- NECK ---
  ctx.fillStyle = skinColor;
  ctx.fillRect(-3.5, -43, 7, 5);

  // --- HEAD & HAIR ---
  ctx.fillStyle = skinColor;
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -49, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, -51, 8.2, Math.PI * 0.95, Math.PI * 2.05);
  ctx.closePath();
  ctx.fill();

  // Subtle facing direction eyes
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(facingRight * 3.1, -48.2, 1.15, 0, Math.PI * 2);
  ctx.arc(facingRight * -0.4, -48.2, 1.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore(); // end body bob / tilt

  // Floating golden chevron + player star nameplate for active controlled player
  if (isMyActive) {
    const label = getPlayerDisplayName(club.stars, p.number, slotIdx);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(0, -61 - bodyBob);
    ctx.lineTo(-5.5, -69 - bodyBob);
    ctx.lineTo(5.5, -69 - bodyBob);
    ctx.closePath();
    ctx.fill();

    // Compact dark broadcast nameplate above cursor
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(7, 19, 36, 0.85)';
    roundRect(ctx, -tw / 2 - 5, -86 - bodyBob, tw + 10, 15, 4);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -78.5 - bodyBob);

    // Mini stamina bar under ring
    if (p.stamina < 96) {
      const bw = 32;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-bw / 2, 19, bw, 4);
      ctx.fillStyle = p.stamina < 28 ? '#EF4444' : '#4ADE80';
      ctx.fillRect(-bw / 2, 19, (bw * p.stamina) / 100, 4);
    }
  } else if (p.hasBall) {
    const label = getPlayerDisplayName(club.stars, p.number, slotIdx);
    ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(7, 19, 36, 0.72)';
    roundRect(ctx, -tw / 2 - 4, -74 - bodyBob, tw + 8, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -67.5 - bodyBob);
  }

  ctx.restore();
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  swingOffset: number,
  shortsColor: string,
  sockColor: string,
  bootColor: string
) {
  const footX = hipX + swingOffset * 0.45;
  const footY = hipY + 15 - Math.abs(swingOffset) * 0.18;

  // Thigh
  ctx.strokeStyle = shortsColor;
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo((hipX + footX) / 2, hipY + 7);
  ctx.stroke();

  // Sock shin
  ctx.strokeStyle = sockColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo((hipX + footX) / 2, hipY + 7);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  // Football boot
  ctx.fillStyle = bootColor;
  ctx.beginPath();
  ctx.ellipse(footX + 1.5, footY + 2, 5.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  swingOffset: number,
  sleeveColor: string,
  skinColor: string,
  isGk: boolean
) {
  const handX = shoulderX + (shoulderX > 0 ? 2.5 : -2.5) + swingOffset * 0.28;
  const handY = shoulderY + 16 - Math.abs(swingOffset) * 0.12;

  ctx.strokeStyle = sleeveColor;
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo((shoulderX + handX) / 2, shoulderY + 7);
  ctx.stroke();

  ctx.strokeStyle = skinColor;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo((shoulderX + handX) / 2, shoulderY + 7);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  if (isGk) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(handX, handY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawPitchLines(ctx: CanvasRenderingContext2D) {
  const W = PITCH.WIDTH;
  const H = PITCH.HEIGHT;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3.2;

  ctx.strokeRect(0, 0, W, H);

  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(W / 2, H / 2, PITCH.CENTER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeRect(0, (H - PITCH.PENALTY_H) / 2, PITCH.PENALTY_W, PITCH.PENALTY_H);
  ctx.strokeRect(W - PITCH.PENALTY_W, (H - PITCH.PENALTY_H) / 2, PITCH.PENALTY_W, PITCH.PENALTY_H);

  ctx.strokeRect(0, (H - PITCH.SIX_H) / 2, PITCH.SIX_W, PITCH.SIX_H);
  ctx.strokeRect(W - PITCH.SIX_W, (H - PITCH.SIX_H) / 2, PITCH.SIX_W, PITCH.SIX_H);

  ctx.beginPath();
  ctx.arc(106, H / 2, 4.5, 0, Math.PI * 2);
  ctx.arc(W - 106, H / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(106, H / 2, 62, -0.78, 0.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W - 106, H / 2, 62, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  const c = 18;
  ctx.beginPath();
  ctx.arc(0, 0, c, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W, 0, c, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W, H, c, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, H, c, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();
}

function drawGoalNet(ctx: CanvasRenderingContext2D, side: 'left' | 'right', ripple: boolean) {
  const x = side === 'left' ? -PITCH.GOAL_DEPTH : PITCH.WIDTH;
  const y = PITCH.GOAL_Y_TOP;
  const w = PITCH.GOAL_DEPTH;
  const h = PITCH.GOAL_Y_BOTTOM - PITCH.GOAL_Y_TOP;
  const shift = ripple ? (side === 'left' ? -6 : 6) : 0;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(x + shift, y, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= w; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(x + gx + shift, y);
    ctx.lineTo(x + gx + shift, y + h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= h; gy += 12) {
    ctx.beginPath();
    ctx.moveTo(x + shift, y + gy);
    ctx.lineTo(x + w + shift, y + gy);
    ctx.stroke();
  }

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(x + shift, y, w, h);

  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(side === 'left' ? 0 : PITCH.WIDTH, y, 5.5, 0, Math.PI * 2);
  ctx.arc(side === 'left' ? 0 : PITCH.WIDTH, y + h, 5.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, snap: MatchSnapshot) {
  const b = snap.ball;
  const r = PITCH.BALL_RADIUS + Math.min(4.5, b.z * 0.085);
  const shadowScale = Math.max(0.45, 1 - b.z * 0.012);

  // Crisp ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(
    b.x + 2,
    b.y + 5,
    PITCH.BALL_RADIUS * shadowScale,
    PITCH.BALL_RADIUS * 0.62 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Ball lifted visually by height
  const by = b.y - b.z * 0.58;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(b.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating classic panel detail
  ctx.fillStyle = '#0F172A';
  const ang = (b.x + b.y) * 0.09;
  ctx.beginPath();
  ctx.arc(b.x + Math.cos(ang) * (r * 0.34), by + Math.sin(ang) * (r * 0.34), r * 0.34, 0, Math.PI * 2);
  ctx.fill();
}

function drawScreenBanner(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  subtitle: string,
  accent: string
) {
  const bw = Math.min(width - 40, 360);
  const bh = 96;
  const x = (width - bw) / 2;
  const y = (height - bh) / 2;

  ctx.fillStyle = 'rgba(7, 19, 36, 0.9)';
  roundRect(ctx, x, y, bw, bh, 18);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '800 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width / 2, y + 36);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, width / 2, y + 72);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}
