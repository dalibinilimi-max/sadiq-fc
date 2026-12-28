import {
  type ClubLite,
  type DifficultyId,
  FORMATIONS,
  type GameEventType,
  type MatchSnapshot,
  PITCH,
  type PlayerEntity,
  type PlayerInput,
  type TeamSide,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function buildTeamPlayers(club: ClubLite, team: TeamSide, offsetId: number): PlayerEntity[] {
  const slots = FORMATIONS[club.formation] || FORMATIONS['4-4-2'];
  const atkScale = 0.86 + (club.atkStat / 99) * 0.28;
  const midScale = 0.86 + (club.midStat / 99) * 0.28;
  const defScale = 0.86 + (club.defStat / 99) * 0.28;
  const gkScale = 0.85 + (club.gkStat / 99) * 0.3;

  return slots.map((slot, idx) => {
    const isHome = team === 'home';
    const hx = isHome ? slot.hx : 1 - slot.hx;
    const hy = isHome ? slot.hy : 1 - slot.hy;
    const x = hx * PITCH.WIDTH;
    const y = hy * PITCH.HEIGHT;
    const baseSpeed = slot.role === 'FWD' ? 196 : slot.role === 'MID' ? 188 : slot.role === 'DEF' ? 178 : 162;

    return {
      id: offsetId + idx,
      team,
      role: slot.role,
      number: slot.number,
      x,
      y,
      vx: 0,
      vy: 0,
      homeX: hx,
      homeY: hy,
      stamina: 100,
      angle: isHome ? 0 : Math.PI,
      tackleTimer: 0,
      tackleCooldown: 0,
      stunTimer: 0,
      chargeTime: 0,
      hasBall: false,
      isControlled: false,
      statSpeed: baseSpeed * (slot.role === 'FWD' ? atkScale : slot.role === 'MID' ? midScale : defScale),
      statShot: 520 * atkScale,
      statPass: 460 * midScale,
      statDef: 1.0 * defScale,
      statGk: gkScale,
    };
  });
}

export class FootballEngine {
  public state: MatchSnapshot;
  private prevHomeShoot = false;
  private prevAwayShoot = false;
  private prevHomePass = false;
  private prevAwayPass = false;
  private prevHomeLoft = false;
  private prevAwayLoft = false;
  private prevHomeSwitch = false;
  private prevAwaySwitch = false;
  private aiDifficulty: DifficultyId;
  private aiPassCooldown = 0;

  constructor(homeClub: ClubLite, awayClub: ClubLite, aiDifficulty: DifficultyId = 'pro') {
    this.aiDifficulty = aiDifficulty;
    const homePlayers = buildTeamPlayers(homeClub, 'home', 0);
    const awayPlayers = buildTeamPlayers(awayClub, 'away', 6);
    const all = [...homePlayers, ...awayPlayers];

    this.state = {
      phase: 'kickoff',
      phaseTimer: 1.15,
      clockSec: 0,
      homeScore: 0,
      awayScore: 0,
      scorerTeam: null,
      scorerNumber: null,
      half: 1,
      homeClub,
      awayClub,
      homeControlledId: 5, // striker
      awayControlledId: 11,
      players: all,
      ball: {
        x: PITCH.WIDTH / 2,
        y: PITCH.HEIGHT / 2,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
        ownerId: null,
        lastTouchTeam: 'home',
        pickupCooldown: 0,
      },
      events: ['kickoff'],
      homePossessionTicks: 0,
      awayPossessionTicks: 0,
      homeShots: 0,
      awayShots: 0,
      homeSaves: 0,
      awaySaves: 0,
    };

    this.resetKickoff('home');
  }

  public resetMatch(homeClub?: ClubLite, awayClub?: ClubLite) {
    if (homeClub) this.state.homeClub = homeClub;
    if (awayClub) this.state.awayClub = awayClub;
    const homePlayers = buildTeamPlayers(this.state.homeClub, 'home', 0);
    const awayPlayers = buildTeamPlayers(this.state.awayClub, 'away', 6);
    this.state.players = [...homePlayers, ...awayPlayers];
    this.state.homeScore = 0;
    this.state.awayScore = 0;
    this.state.clockSec = 0;
    this.state.half = 1;
    this.state.scorerTeam = null;
    this.state.scorerNumber = null;
    this.state.homePossessionTicks = 0;
    this.state.awayPossessionTicks = 0;
    this.state.homeShots = 0;
    this.state.awayShots = 0;
    this.state.homeSaves = 0;
    this.state.awaySaves = 0;
    this.state.homeTactic = 'balanced';
    this.state.awayTactic = 'balanced';
    this.prevHomeShoot = false;
    this.prevAwayShoot = false;
    this.prevHomePass = false;
    this.prevAwayPass = false;
    this.prevHomeLoft = false;
    this.prevAwayLoft = false;
    this.prevHomeSwitch = false;
    this.prevAwaySwitch = false;
    this.resetKickoff('home');
  }

  public resetKickoff(kickoffTeam: TeamSide) {
    const cx = PITCH.WIDTH / 2;
    const cy = PITCH.HEIGHT / 2;
    const isSecondHalf = this.state.half === 2;

    for (const p of this.state.players) {
      const attackDirRight = (p.team === 'home') !== isSecondHalf;
      const hx = attackDirRight ? this.getSlotHomeX(p) : 1 - this.getSlotHomeX(p);
      const hy = this.getSlotHomeY(p);
      // Keep teams strictly on their own half for kickoff
      const clampedX = attackDirRight ? Math.min(hx * PITCH.WIDTH, cx - 36) : Math.max(hx * PITCH.WIDTH, cx + 36);
      p.x = clampedX;
      p.y = hy * PITCH.HEIGHT;
      p.vx = 0;
      p.vy = 0;
      p.stamina = Math.min(100, p.stamina + 25);
      p.tackleTimer = 0;
      p.tackleCooldown = 0;
      p.stunTimer = 0;
      p.chargeTime = 0;
      p.hasBall = false;
      p.angle = attackDirRight ? 0 : Math.PI;
    }

    const kicker = this.findStriker(kickoffTeam);
    const attackDirRight = (kickoffTeam === 'home') !== isSecondHalf;
    kicker.x = cx + (attackDirRight ? -24 : 24);
    kicker.y = cy;

    this.state.ball.x = cx;
    this.state.ball.y = cy;
    this.state.ball.z = 0;
    this.state.ball.vx = 0;
    this.state.ball.vy = 0;
    this.state.ball.vz = 0;
    this.state.ball.spin = 0;
    this.state.ball.ownerId = null;
    this.state.ball.lastTouchTeam = kickoffTeam;
    this.state.ball.pickupCooldown = 0.08;

    this.state.homeControlledId = this.findStriker('home').id;
    this.state.awayControlledId = this.findStriker('away').id;
    this.syncControlledFlags();

    this.state.phase = 'kickoff';
    this.state.phaseTimer = 1.05;
    this.state.scorerTeam = null;
    this.state.scorerNumber = null;
  }

  private getSlotHomeX(p: PlayerEntity): number {
    const club = p.team === 'home' ? this.state.homeClub : this.state.awayClub;
    const idx = p.id % 6;
    return (FORMATIONS[club.formation] || FORMATIONS['4-4-2'])[idx].hx;
  }

  private getSlotHomeY(p: PlayerEntity): number {
    const club = p.team === 'home' ? this.state.homeClub : this.state.awayClub;
    const idx = p.id % 6;
    return (FORMATIONS[club.formation] || FORMATIONS['4-4-2'])[idx].hy;
  }

  private findStriker(team: TeamSide): PlayerEntity {
    const list = this.state.players.filter((p) => p.team === team && p.role !== 'GK');
    return list[list.length - 1];
  }

  private getGoalX(team: TeamSide): { ownGoalX: number; oppGoalX: number } {
    const attacksRight = (team === 'home') !== (this.state.half === 2);
    return {
      ownGoalX: attacksRight ? 0 : PITCH.WIDTH,
      oppGoalX: attacksRight ? PITCH.WIDTH : 0,
    };
  }

  private syncControlledFlags() {
    for (const p of this.state.players) {
      p.isControlled = p.id === this.state.homeControlledId || p.id === this.state.awayControlledId;
    }
  }

  public step(dt: number, homeInput: PlayerInput, awayInput: PlayerInput | null) {
    const events: GameEventType[] = [];
    const safeDt = clamp(dt, 0, 0.05);
    this.aiPassCooldown = Math.max(0, this.aiPassCooldown - safeDt);

    if (this.state.phase === 'fulltime') {
      this.state.events = [];
      return;
    }

    if (this.state.phase === 'kickoff') {
      this.state.phaseTimer -= safeDt;
      if (this.state.phaseTimer <= 0) {
        this.state.phase = 'playing';
        events.push('kickoff');
      }
      this.state.events = events;
      return;
    }

    if (this.state.phase === 'goal') {
      this.state.phaseTimer -= safeDt;
      // Keep ball softly settling inside the net
      this.stepBallPhysics(safeDt, events, false);
      if (this.state.phaseTimer <= 0) {
        const concedeTeam: TeamSide = this.state.scorerTeam === 'home' ? 'away' : 'home';
        this.resetKickoff(concedeTeam);
      }
      this.state.events = events;
      return;
    }

    if (this.state.phase === 'halftime') {
      this.state.phaseTimer -= safeDt;
      if (this.state.phaseTimer <= 0) {
        this.state.half = 2;
        this.resetKickoff('away');
      }
      this.state.events = events;
      return;
    }

    // Active play
    this.state.clockSec += safeDt;

    // Trigger halftime at 45'
    if (this.state.half === 1 && this.state.clockSec >= 45) {
      this.state.clockSec = 45;
      this.state.phase = 'halftime';
      this.state.phaseTimer = 1.9;
      events.push('halftime');
      this.state.events = events;
      return;
    }

    // Trigger fulltime at 90'
    if (this.state.clockSec >= PITCH.MATCH_DURATION_SEC) {
      this.state.clockSec = PITCH.MATCH_DURATION_SEC;
      this.state.phase = 'fulltime';
      events.push('fulltime');
      this.state.events = events;
      return;
    }

    // Possession tracking
    const owner =
      this.state.ball.ownerId !== null ? this.state.players[this.state.ball.ownerId] : null;
    if (owner) {
      if (owner.team === 'home') this.state.homePossessionTicks++;
      else this.state.awayPossessionTicks++;
    } else if (this.state.ball.lastTouchTeam === 'home') {
      this.state.homePossessionTicks++;
    } else {
      this.state.awayPossessionTicks++;
    }

    // Auto-switch controlled player when a teammate receives the ball
    if (owner && owner.team === 'home' && owner.role !== 'GK') {
      this.state.homeControlledId = owner.id;
    }
    if (owner && owner.team === 'away' && owner.role !== 'GK' && awayInput !== null) {
      this.state.awayControlledId = owner.id;
    }

    if (homeInput.tactic) this.state.homeTactic = homeInput.tactic;
    if (awayInput?.tactic) this.state.awayTactic = awayInput.tactic;

    // Handle edge-triggered controls for HOME
    const homePassEdge = homeInput.pass && !this.prevHomePass;
    const homeLoftEdge = Boolean(homeInput.loft) && !this.prevHomeLoft;
    const homeSwitchEdge = homeInput.switchPlayer && !this.prevHomeSwitch;
    const homeShootRelease = !homeInput.shoot && this.prevHomeShoot;
    this.prevHomePass = homeInput.pass;
    this.prevHomeLoft = Boolean(homeInput.loft);
    this.prevHomeSwitch = homeInput.switchPlayer;
    this.prevHomeShoot = homeInput.shoot;

    // Handle edge-triggered controls for AWAY (if human)
    const effectiveAwayInput = awayInput ?? this.computeAiInput('away', safeDt);
    const awayIsHuman = awayInput !== null;
    const awayPassEdge = awayIsHuman ? effectiveAwayInput.pass && !this.prevAwayPass : effectiveAwayInput.pass;
    const awayLoftEdge = awayIsHuman ? Boolean(effectiveAwayInput.loft) && !this.prevAwayLoft : Boolean(effectiveAwayInput.loft);
    const awaySwitchEdge = awayIsHuman
      ? effectiveAwayInput.switchPlayer && !this.prevAwaySwitch
      : effectiveAwayInput.switchPlayer;
    const awayShootRelease = awayIsHuman
      ? !effectiveAwayInput.shoot && this.prevAwayShoot
      : Boolean(effectiveAwayInput.shotPower && effectiveAwayInput.shotPower > 0);
    if (awayIsHuman) {
      this.prevAwayPass = effectiveAwayInput.pass;
      this.prevAwayLoft = Boolean(effectiveAwayInput.loft);
      this.prevAwaySwitch = effectiveAwayInput.switchPlayer;
      this.prevAwayShoot = effectiveAwayInput.shoot;
    }

    if (homeSwitchEdge) this.switchClosest('home');
    if (awaySwitchEdge && awayIsHuman) this.switchClosest('away');

    // Update each player
    for (const p of this.state.players) {
      p.tackleCooldown = Math.max(0, p.tackleCooldown - safeDt);
      p.stunTimer = Math.max(0, p.stunTimer - safeDt);

      const isHomeCtrl = p.id === this.state.homeControlledId;
      const isAwayCtrl = p.id === this.state.awayControlledId;

      if (p.tackleTimer > 0) {
        p.tackleTimer = Math.max(0, p.tackleTimer - safeDt);
        p.vx *= 0.94;
        p.vy *= 0.94;
        this.applyPlayerMove(p, safeDt);
        continue;
      }

      if (p.stunTimer > 0) {
        p.vx *= 0.85;
        p.vy *= 0.85;
        this.applyPlayerMove(p, safeDt);
        continue;
      }

      if (p.role === 'GK') {
        this.stepGoalkeeper(p, safeDt, events);
      } else if (isHomeCtrl) {
        this.stepControlledPlayer(
          p,
          homeInput,
          homePassEdge,
          homeLoftEdge,
          homeShootRelease,
          safeDt,
          events,
          false
        );
      } else if (isAwayCtrl && awayIsHuman) {
        this.stepControlledPlayer(
          p,
          effectiveAwayInput,
          awayPassEdge,
          awayLoftEdge,
          awayShootRelease,
          safeDt,
          events,
          false
        );
      } else if (isAwayCtrl && !awayIsHuman) {
        this.stepControlledPlayer(
          p,
          effectiveAwayInput,
          awayPassEdge,
          awayLoftEdge,
          awayShootRelease,
          safeDt,
          events,
          true
        );
      } else {
        this.stepTeammateAi(p, safeDt);
      }
    }

    // Separate overlapping players gently
    this.resolvePlayerCollisions();

    // Update ball
    this.stepBallPhysics(safeDt, events, true);

    // Ball pickup & tackle steals
    this.resolveBallInteractions(events);

    this.syncControlledFlags();
    this.state.events = events;
  }

  private switchClosest(team: TeamSide) {
    const ball = this.state.ball;
    const candidates = this.state.players.filter((p) => p.team === team && p.role !== 'GK');
    const currentId = team === 'home' ? this.state.homeControlledId : this.state.awayControlledId;
    candidates.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const pick = candidates.find((c) => c.id !== currentId) || candidates[0];
    if (pick) {
      if (team === 'home') this.state.homeControlledId = pick.id;
      else this.state.awayControlledId = pick.id;
    }
  }

  private stepControlledPlayer(
    p: PlayerEntity,
    input: PlayerInput,
    passEdge: boolean,
    loftEdge: boolean,
    shootRelease: boolean,
    dt: number,
    events: GameEventType[],
    isBotControlled: boolean
  ) {
    let moveX = input.moveX;
    let moveY = input.moveY;
    let mag = Math.hypot(moveX, moveY);

    // DLS B-Button: Pressure assist toward the ball when defending!
    const isPressuring = !p.hasBall && input.pass && !isBotControlled;
    if (isPressuring && mag < 0.25) {
      const dx = this.state.ball.x - p.x;
      const dy = this.state.ball.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        moveX = dx / d;
        moveY = dy / d;
        mag = 1;
      }
    }

    const nx = mag > 0.05 ? moveX / Math.max(1, mag) : 0;
    const ny = mag > 0.05 ? moveY / Math.max(1, mag) : 0;

    const sprinting = (input.sprint || isPressuring) && p.stamina > 6 && mag > 0.1;
    const ballPenalty = p.hasBall ? 0.91 : 1;
    const speed = p.statSpeed * ballPenalty * (sprinting ? 1.32 : 1.0);

    if (sprinting) p.stamina = Math.max(0, p.stamina - 20 * dt);
    else p.stamina = Math.min(100, p.stamina + 14 * dt);

    const targetVx = nx * speed;
    const targetVy = ny * speed;
    const accel = 11.5;
    p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
    p.vy += (targetVy - p.vy) * Math.min(1, accel * dt);

    if (mag > 0.1) {
      p.angle = Math.atan2(ny, nx);
    }

    // Charging shot
    if (p.hasBall && input.shoot && !isBotControlled) {
      p.chargeTime = Math.min(1, p.chargeTime + dt * 1.45);
    } else if (!input.shoot && !shootRelease) {
      p.chargeTime = Math.max(0, p.chargeTime - dt * 5);
    }

    // Actions with ball (B = Low Kick, C = Lofted Kick, A = Hard Kick)
    if (p.hasBall) {
      if (loftEdge) {
        this.performLoftedPass(p, nx, ny, events);
      } else if (passEdge) {
        this.performPass(p, nx, ny, events);
      } else if (shootRelease) {
        const power = isBotControlled ? input.shotPower || 0.72 : Math.max(0.32, p.chargeTime);
        p.chargeTime = 0;
        this.performShot(p, nx, ny, power, events);
      }
    } else {
      // Defensive actions (C = Switch Player, B = Pressure, A = Slide Tackle)
      if (loftEdge) {
        this.switchClosest(p.team);
      } else if (input.shoot && p.tackleCooldown <= 0) {
        this.performTackle(p, nx, ny);
      }
    }

    this.applyPlayerMove(p, dt);
  }

  private performPass(p: PlayerEntity, dirX: number, dirY: number, events: GameEventType[]) {
    const teammates = this.state.players.filter((t) => t.team === p.team && t.id !== p.id);
    const hasDir = Math.hypot(dirX, dirY) > 0.15;
    const aimX = hasDir ? dirX : Math.cos(p.angle);
    const aimY = hasDir ? dirY : Math.sin(p.angle);

    let best: PlayerEntity | null = null;
    let bestScore = -Infinity;

    for (const t of teammates) {
      if (t.role === 'GK' && dist(p.x, p.y, t.x, t.y) > 280) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 35) continue;
      const dot = (dx / d) * aimX + (dy / d) * aimY;
      if (dot < -0.15) continue;
      const score = dot * 2.2 - d / 520;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }

    let vx: number;
    let vy: number;
    if (best) {
      const d = dist(p.x, p.y, best.x, best.y);
      const passSpeed = clamp(p.statPass * 0.72 + d * 0.65, 340, 560);
      const tx = best.x + best.vx * 0.18;
      const ty = best.y + best.vy * 0.18;
      const ang = Math.atan2(ty - p.y, tx - p.x);
      vx = Math.cos(ang) * passSpeed;
      vy = Math.sin(ang) * passSpeed;
      // Smoothly switch active player to receiver
      if (best.role !== 'GK') {
        if (p.team === 'home') this.state.homeControlledId = best.id;
        else this.state.awayControlledId = best.id;
      }
    } else {
      vx = aimX * p.statPass * 0.85;
      vy = aimY * p.statPass * 0.85;
    }

    p.hasBall = false;
    p.chargeTime = 0;
    this.state.ball.ownerId = null;
    this.state.ball.lastTouchTeam = p.team;
    this.state.ball.vx = vx;
    this.state.ball.vy = vy;
    this.state.ball.vz = 32;
    this.state.ball.pickupCooldown = 0.16;
    events.push('pass');
  }

  private performLoftedPass(p: PlayerEntity, dirX: number, dirY: number, events: GameEventType[]) {
    const { oppGoalX } = this.getGoalX(p.team);
    const attackDir = oppGoalX > PITCH.WIDTH / 2 ? 1 : -1;
    const teammates = this.state.players.filter((t) => t.team === p.team && t.id !== p.id && t.role !== 'GK');
    const hasDir = Math.hypot(dirX, dirY) > 0.15;
    const aimX = hasDir ? dirX : attackDir;
    const aimY = hasDir ? dirY : 0;

    let best: PlayerEntity | null = null;
    let bestScore = -Infinity;
    for (const t of teammates) {
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 50) continue;
      const dot = (dx / d) * aimX + (dy / d) * aimY;
      const forwardBonus = (dx * attackDir) / 400;
      const score = dot * 2.1 + forwardBonus + Math.min(1, d / 350) * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }

    let vx: number;
    let vy: number;
    let vz = 240;
    if (best) {
      const tx = clamp(best.x + attackDir * 56 + best.vx * 0.25, 30, PITCH.WIDTH - 30);
      const ty = clamp(best.y + best.vy * 0.25, 25, PITCH.HEIGHT - 25);
      const d = dist(p.x, p.y, tx, ty);
      const airTime = clamp(d / 430, 0.55, 1.15);
      vx = (tx - p.x) / airTime;
      vy = (ty - p.y) / airTime;
      vz = clamp(0.5 * 460 * airTime, 195, 290);
      if (p.team === 'home') this.state.homeControlledId = best.id;
      else this.state.awayControlledId = best.id;
    } else {
      vx = aimX * 420;
      vy = aimY * 420;
    }

    p.hasBall = false;
    p.chargeTime = 0;
    this.state.ball.ownerId = null;
    this.state.ball.lastTouchTeam = p.team;
    this.state.ball.vx = vx;
    this.state.ball.vy = vy;
    this.state.ball.vz = vz;
    this.state.ball.pickupCooldown = 0.22;
    events.push('pass');
  }

  private performShot(
    p: PlayerEntity,
    dirX: number,
    dirY: number,
    power: number,
    events: GameEventType[]
  ) {
    const { oppGoalX } = this.getGoalX(p.team);
    const goalCenterY = PITCH.HEIGHT / 2;

    let aimAngle = Math.atan2(goalCenterY - p.y, oppGoalX - p.x);
    if (Math.hypot(dirX, dirY) > 0.25) {
      const manualY = clamp(dirY * 68, -68, 68);
      aimAngle = Math.atan2(goalCenterY + manualY - p.y, oppGoalX - p.x);
    }

    // Slight realistic scatter at very high power
    const spread = (power > 0.85 ? 0.09 : 0.04) * (Math.random() * 2 - 1);
    const finalAngle = aimAngle + spread;
    const shotSpeed = p.statShot * (0.72 + power * 0.56);

    p.hasBall = false;
    p.chargeTime = 0;
    this.state.ball.ownerId = null;
    this.state.ball.lastTouchTeam = p.team;
    this.state.ball.vx = Math.cos(finalAngle) * shotSpeed;
    this.state.ball.vy = Math.sin(finalAngle) * shotSpeed;
    this.state.ball.vz = 110 + power * 135;
    this.state.ball.spin = dirY * power * 1.4;
    this.state.ball.pickupCooldown = 0.18;

    if (p.team === 'home') this.state.homeShots++;
    else this.state.awayShots++;

    events.push('shot');
  }

  private performTackle(p: PlayerEntity, dirX: number, dirY: number) {
    const ball = this.state.ball;
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const hasDir = Math.hypot(dirX, dirY) > 0.15;
    const ang = hasDir ? Math.atan2(dirY, dirX) : Math.atan2(dy, dx);

    p.angle = ang;
    p.vx = Math.cos(ang) * 340 * p.statDef;
    p.vy = Math.sin(ang) * 340 * p.statDef;
    p.tackleTimer = 0.22;
    p.tackleCooldown = 0.85;
  }

  private stepGoalkeeper(gk: PlayerEntity, dt: number, events: GameEventType[]) {
    const { ownGoalX, oppGoalX } = this.getGoalX(gk.team);
    const ball = this.state.ball;
    const isLeftGoal = ownGoalX === 0;

    if (gk.hasBall) {
      // Clear / distribute quickly to an outfield teammate
      const fwd = this.state.players
        .filter((t) => t.team === gk.team && t.id !== gk.id)
        .sort((a, b) => dist(b.x, b.y, oppGoalX, PITCH.HEIGHT / 2) - dist(a.x, a.y, oppGoalX, PITCH.HEIGHT / 2))[0];
      const ang = fwd ? Math.atan2(fwd.y - gk.y, fwd.x - gk.x) : Math.atan2(0, oppGoalX - gk.x);
      gk.hasBall = false;
      ball.ownerId = null;
      ball.vx = Math.cos(ang) * 430;
      ball.vy = Math.sin(ang) * 430;
      ball.vz = 155;
      ball.pickupCooldown = 0.24;
      events.push('pass');
      return;
    }

    const lineX = isLeftGoal ? 26 : PITCH.WIDTH - 26;
    const targetY = clamp(ball.y, PITCH.GOAL_Y_TOP + 16, PITCH.GOAL_Y_BOTTOM - 16);
    const distToBall = dist(gk.x, gk.y, ball.x, ball.y);

    // Step slightly out on close breakaways
    let targetX = lineX;
    if (distToBall < 140 && Math.abs(ball.x - ownGoalX) < 165) {
      targetX = isLeftGoal ? Math.min(ball.x, 96) : Math.max(ball.x, PITCH.WIDTH - 96);
    }

    const moveSpeed = gk.statSpeed * gk.statGk * 1.18;
    const dx = targetX - gk.x;
    const dy = targetY - gk.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      gk.vx = (dx / d) * Math.min(moveSpeed, d * 9);
      gk.vy = (dy / d) * Math.min(moveSpeed, d * 9);
    } else {
      gk.vx *= 0.6;
      gk.vy *= 0.6;
    }
    gk.angle = Math.atan2(ball.y - gk.y, ball.x - gk.x);
    this.applyPlayerMove(gk, dt);
  }

  private stepTeammateAi(p: PlayerEntity, dt: number) {
    const ball = this.state.ball;
    const attacksRight = (p.team === 'home') !== (this.state.half === 2);
    const owner = ball.ownerId !== null ? this.state.players[ball.ownerId] : null;
    const teamHasBall = owner ? owner.team === p.team : ball.lastTouchTeam === p.team;

    const baseHx = attacksRight ? this.getSlotHomeX(p) : 1 - this.getSlotHomeX(p);
    const baseHy = this.getSlotHomeY(p);

    const tactic = p.team === 'home' ? this.state.homeTactic : this.state.awayTactic;
    const tacticBias = tactic === 'attacking' ? 0.08 : tactic === 'defensive' ? -0.08 : 0;

    // Dynamic tactical shift based on ball position & tactic setting
    const shiftX = (ball.x / PITCH.WIDTH - 0.5) * (teamHasBall ? 0.34 : 0.24);
    const shiftY = (ball.y / PITCH.HEIGHT - 0.5) * 0.28;
    const attackPush = (teamHasBall && (p.role === 'FWD' || p.role === 'MID') ? 0.11 : 0) + tacticBias;
    const dirPush = attacksRight ? attackPush : -attackPush;

    let targetX = clamp(baseHx + shiftX + dirPush, 0.09, 0.91) * PITCH.WIDTH;
    let targetY = clamp(baseHy + shiftY, 0.1, 0.9) * PITCH.HEIGHT;

    // One defender presses the loose ball or opponent ball-carrier nearby
    const distBall = dist(p.x, p.y, ball.x, ball.y);
    if (!teamHasBall && distBall < 145) {
      targetX = ball.x;
      targetY = ball.y;
    }

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const d = Math.hypot(dx, dy);
    const aiSpeed = p.statSpeed * (distBall < 145 && !teamHasBall ? 0.92 : 0.8);
    if (d > 8) {
      p.vx += ((dx / d) * aiSpeed - p.vx) * Math.min(1, 8 * dt);
      p.vy += ((dy / d) * aiSpeed - p.vy) * Math.min(1, 8 * dt);
      p.angle = Math.atan2(p.vy, p.vx);
    } else {
      p.vx *= 0.82;
      p.vy *= 0.82;
      p.angle = Math.atan2(ball.y - p.y, ball.x - p.x);
    }
    p.stamina = Math.min(100, p.stamina + 10 * dt);
    this.applyPlayerMove(p, dt);
  }

  private computeAiInput(team: TeamSide, _dt: number): PlayerInput {
    const ball = this.state.ball;
    const diffScale = this.aiDifficulty === 'rookie' ? 0.68 : this.aiDifficulty === 'legend' ? 1.02 : 0.86;
    const outfield = this.state.players.filter((p) => p.team === team && p.role !== 'GK');
    const owner = ball.ownerId !== null ? this.state.players[ball.ownerId] : null;

    // Pick closest defender or ball carrier as AI active player
    if (owner && owner.team === team && owner.role !== 'GK') {
      this.state.awayControlledId = owner.id;
    } else {
      const nearest = outfield.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      if (nearest) this.state.awayControlledId = nearest.id;
    }

    const me = this.state.players[this.state.awayControlledId];
    if (!me) {
      return { moveX: 0, moveY: 0, sprint: false, pass: false, shoot: false, switchPlayer: false };
    }

    const { oppGoalX } = this.getGoalX(team);
    const goalY = PITCH.HEIGHT / 2;

    if (me.hasBall) {
      const distGoal = dist(me.x, me.y, oppGoalX, goalY);
      if (distGoal < 245) {
        // Shoot!
        const ang = Math.atan2(goalY + (Math.random() - 0.5) * 90 - me.y, oppGoalX - me.x);
        return {
          moveX: Math.cos(ang) * diffScale,
          moveY: Math.sin(ang) * diffScale,
          sprint: true,
          pass: false,
          shoot: false,
          shotPower: this.aiDifficulty === 'rookie' ? 0.45 : this.aiDifficulty === 'legend' ? 0.88 : 0.68,
          switchPlayer: false,
        };
      }

      // Check if an opponent is closing in — pass to forward teammate
      const nearestOpp = this.state.players
        .filter((o) => o.team !== team)
        .reduce((best, o) => Math.min(best, dist(me.x, me.y, o.x, o.y)), Infinity);

      if (nearestOpp < 76 && this.aiPassCooldown <= 0) {
        this.aiPassCooldown = this.aiDifficulty === 'rookie' ? 1.8 : this.aiDifficulty === 'legend' ? 0.85 : 1.25;
        const dirToGoal = Math.atan2(goalY - me.y, oppGoalX - me.x);
        return {
          moveX: Math.cos(dirToGoal),
          moveY: Math.sin(dirToGoal),
          sprint: false,
          pass: true,
          shoot: false,
          switchPlayer: false,
        };
      }

      const ang = Math.atan2(goalY - me.y, oppGoalX - me.x);
      return {
        moveX: Math.cos(ang) * diffScale,
        moveY: Math.sin(ang) * diffScale,
        sprint: nearestOpp < 130 && diffScale > 0.75,
        pass: false,
        shoot: false,
        switchPlayer: false,
      };
    }

    // Chase the ball
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const d = Math.hypot(dx, dy);
    const shouldTackle = d < 46 && owner && owner.team !== team && me.tackleCooldown <= 0 && Math.random() < 0.08 * diffScale;

    return {
      moveX: d > 4 ? (dx / d) * diffScale : 0,
      moveY: d > 4 ? (dy / d) * diffScale : 0,
      sprint: d > 70 && diffScale > 0.75,
      pass: false,
      shoot: Boolean(shouldTackle),
      switchPlayer: false,
    };
  }

  private applyPlayerMove(p: PlayerEntity, dt: number) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const pad = PITCH.PLAYER_RADIUS + 4;
    p.x = clamp(p.x, pad, PITCH.WIDTH - pad);
    p.y = clamp(p.y, pad, PITCH.HEIGHT - pad);
  }

  private resolvePlayerCollisions() {
    const minDist = PITCH.PLAYER_RADIUS * 2.05;
    for (let i = 0; i < this.state.players.length; i++) {
      for (let j = i + 1; j < this.state.players.length; j++) {
        const a = this.state.players[i];
        const b = this.state.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minDist) {
          const push = (minDist - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  private stepBallPhysics(dt: number, events: GameEventType[], checkGoals: boolean) {
    const ball = this.state.ball;
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);

    if (ball.ownerId !== null) {
      const owner = this.state.players[ball.ownerId];
      if (!owner) {
        ball.ownerId = null;
        return;
      }
      const lead = PITCH.PLAYER_RADIUS + PITCH.BALL_RADIUS + 2;
      ball.x = owner.x + Math.cos(owner.angle) * lead;
      ball.y = owner.y + Math.sin(owner.angle) * lead;
      ball.z = 0;
      ball.vz = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      return;
    }

    // Apply subtle curve spin
    if (Math.abs(ball.spin) > 0.01) {
      const perpX = -ball.vy * 0.01;
      const perpY = ball.vx * 0.01;
      ball.vx += perpX * ball.spin * dt * 28;
      ball.vy += perpY * ball.spin * dt * 28;
      ball.spin *= 0.96;
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Height gravity
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 460 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 45) {
          ball.vz = -ball.vz * 0.42;
        } else {
          ball.vz = 0;
        }
      }
    }

    // Ground grass drag
    const friction = ball.z > 2 ? 0.985 : Math.pow(0.28, dt);
    ball.vx *= friction;
    ball.vy *= friction;

    // Top / bottom touchline bounce (keeps match fast & action-packed!)
    if (ball.y < PITCH.BALL_RADIUS) {
      ball.y = PITCH.BALL_RADIUS;
      ball.vy = Math.abs(ball.vy) * 0.65;
    } else if (ball.y > PITCH.HEIGHT - PITCH.BALL_RADIUS) {
      ball.y = PITCH.HEIGHT - PITCH.BALL_RADIUS;
      ball.vy = -Math.abs(ball.vy) * 0.65;
    }

    // Goals & end-lines
    const inGoalMouth = ball.y > PITCH.GOAL_Y_TOP + 6 && ball.y < PITCH.GOAL_Y_BOTTOM - 6;

    // Post pings
    const hitTopLeftPost = dist(ball.x, ball.y, 0, PITCH.GOAL_Y_TOP) < 12;
    const hitBotLeftPost = dist(ball.x, ball.y, 0, PITCH.GOAL_Y_BOTTOM) < 12;
    const hitTopRightPost = dist(ball.x, ball.y, PITCH.WIDTH, PITCH.GOAL_Y_TOP) < 12;
    const hitBotRightPost = dist(ball.x, ball.y, PITCH.WIDTH, PITCH.GOAL_Y_BOTTOM) < 12;
    if (hitTopLeftPost || hitBotLeftPost || hitTopRightPost || hitBotRightPost) {
      ball.vx = -ball.vx * 0.72;
      ball.vy += (Math.random() - 0.5) * 90;
      ball.x = clamp(ball.x, PITCH.BALL_RADIUS + 3, PITCH.WIDTH - PITCH.BALL_RADIUS - 3);
      if (checkGoals) events.push('post');
      return;
    }

    if (checkGoals && inGoalMouth) {
      if (ball.x < -PITCH.BALL_RADIUS) {
        this.registerGoal('away', events);
        return;
      }
      if (ball.x > PITCH.WIDTH + PITCH.BALL_RADIUS) {
        this.registerGoal('home', events);
        return;
      }
    }

    // Keep ball inside net during goal celebration
    if (!checkGoals) {
      if (ball.x < -PITCH.GOAL_DEPTH + 6) {
        ball.x = -PITCH.GOAL_DEPTH + 6;
        ball.vx *= -0.3;
      } else if (ball.x > PITCH.WIDTH + PITCH.GOAL_DEPTH - 6) {
        ball.x = PITCH.WIDTH + PITCH.GOAL_DEPTH - 6;
        ball.vx *= -0.3;
      }
      return;
    }

    // Non-goal end-line rebound
    if (!inGoalMouth) {
      if (ball.x < PITCH.BALL_RADIUS) {
        ball.x = PITCH.BALL_RADIUS;
        ball.vx = Math.abs(ball.vx) * 0.62;
      } else if (ball.x > PITCH.WIDTH - PITCH.BALL_RADIUS) {
        ball.x = PITCH.WIDTH - PITCH.BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx) * 0.62;
      }
    }
  }

  private registerGoal(ballEnteredTeamSide: 'home' | 'away', events: GameEventType[]) {
    // ballEnteredTeamSide === 'home' means ball went into right goal
    const homeAttacksRight = this.state.half === 1;
    const scoringTeam: TeamSide =
      ballEnteredTeamSide === 'home'
        ? homeAttacksRight
          ? 'home'
          : 'away'
        : homeAttacksRight
          ? 'away'
          : 'home';

    if (scoringTeam === 'home') this.state.homeScore++;
    else this.state.awayScore++;

    // Find closest attacking player as scorer
    const scorer = this.state.players
      .filter((p) => p.team === scoringTeam && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, this.state.ball.x, this.state.ball.y) - dist(b.x, b.y, this.state.ball.x, this.state.ball.y))[0];

    this.state.scorerTeam = scoringTeam;
    this.state.scorerNumber = scorer ? scorer.number : 9;
    this.state.phase = 'goal';
    this.state.phaseTimer = 2.15;
    this.state.ball.vx *= 0.25;
    this.state.ball.vy *= 0.25;
    events.push('goal');
  }

  private resolveBallInteractions(events: GameEventType[]) {
    const ball = this.state.ball;
    if (ball.pickupCooldown > 0) return;

    const currentOwner = ball.ownerId !== null ? this.state.players[ball.ownerId] : null;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);

    for (const p of this.state.players) {
      if (p.stunTimer > 0) continue;
      if (currentOwner && currentOwner.id === p.id) continue;

      const reach =
        p.role === 'GK'
          ? PITCH.PLAYER_RADIUS + PITCH.BALL_RADIUS + 11 * p.statGk
          : p.tackleTimer > 0
            ? PITCH.PLAYER_RADIUS + PITCH.BALL_RADIUS + 12 * p.statDef
            : PITCH.PLAYER_RADIUS + PITCH.BALL_RADIUS + 3;

      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > reach || ball.z > (p.role === 'GK' ? 48 : 30)) continue;

      // GK blocks fast incoming shots cleanly!
      if (p.role === 'GK' && ballSpeed > 260 && ball.ownerId === null) {
        if (p.team === 'home') this.state.homeSaves++;
        else this.state.awaySaves++;
        events.push('save');
      }

      if (currentOwner && currentOwner.team !== p.team) {
        // Steal via tackle or body block
        const stealChance = p.tackleTimer > 0 ? 0.96 : 0.45;
        if (Math.random() < stealChance || p.tackleTimer > 0) {
          currentOwner.hasBall = false;
          currentOwner.chargeTime = 0;
          currentOwner.stunTimer = p.tackleTimer > 0 ? 0.45 : 0.18;
          p.hasBall = true;
          ball.ownerId = p.id;
          ball.lastTouchTeam = p.team;
          ball.pickupCooldown = 0.28;
          if (p.tackleTimer > 0) events.push('tackle');
          return;
        }
      } else if (!currentOwner) {
        p.hasBall = true;
        ball.ownerId = p.id;
        ball.lastTouchTeam = p.team;
        ball.pickupCooldown = 0.1;
        return;
      }
    }
  }
}
