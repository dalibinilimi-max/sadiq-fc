import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import { FootballEngine } from '../game/engine';
import { Stadium3DController } from '../game/stadium3dRenderer';
import {
  type ClubLite,
  type DifficultyId,
  EMPTY_INPUT,
  type MatchMode,
  type MatchSnapshot,
  PITCH,
  type PlayerInput,
  type ServerWsMessage,
  type TacticMode,
  type TeamSide,
} from '../game/types';

interface Props {
  mode: MatchMode;
  homeClub: ClubLite;
  awayClub: ClubLite;
  difficulty?: DifficultyId;
  mySide: TeamSide;
  wsRef?: React.MutableRefObject<WebSocket | null>;
  initialSnapshot?: MatchSnapshot | null;
  onFinish: (result: {
    goalsFor: number;
    goalsAgainst: number;
    opponentName: string;
    mode: MatchMode;
  }) => Promise<{ coinsEarned: number; result: 'W' | 'D' | 'L' } | null>;
  onExit: () => void;
  onRematchOnline?: () => void;
}

const TACTIC_ORDER: TacticMode[] = ['defensive', 'balanced', 'attacking'];

function drawRadarMinimap(
  canvas: HTMLCanvasElement | null,
  snap: MatchSnapshot,
  mySide: TeamSide
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Translucent dark-emerald tactical pitch surface
  ctx.fillStyle = 'rgba(13, 66, 36, 0.72)';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.beginPath();
  ctx.moveTo(w / 2, 2);
  ctx.lineTo(w / 2, h - 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Penalty boxes
  const boxW = (PITCH.PENALTY_W / PITCH.WIDTH) * (w - 4);
  const boxH = (PITCH.PENALTY_H / PITCH.HEIGHT) * (h - 4);
  ctx.strokeRect(2, h / 2 - boxH / 2, boxW, boxH);
  ctx.strokeRect(w - 2 - boxW, h / 2 - boxH / 2, boxW, boxH);

  const activeId = mySide === 'home' ? snap.homeControlledId : snap.awayControlledId;

  // Player dots
  for (const p of snap.players) {
    const px = 2 + (p.x / PITCH.WIDTH) * (w - 4);
    const py = 2 + (p.y / PITCH.HEIGHT) * (h - 4);
    const isHome = p.team === 'home';
    const isActive = p.id === activeId;

    ctx.beginPath();
    ctx.arc(px, py, isActive ? 3.5 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = isHome ? snap.homeClub.kitPrimary : snap.awayClub.kitPrimary;
    ctx.fill();

    ctx.lineWidth = isActive ? 1.5 : 0.8;
    ctx.strokeStyle = isActive ? '#4ADE80' : '#FFFFFF';
    ctx.stroke();
  }

  // Ball dot
  const bx = 2 + (snap.ball.x / PITCH.WIDTH) * (w - 4);
  const by = 2 + (snap.ball.y / PITCH.HEIGHT) * (h - 4);
  ctx.beginPath();
  ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.strokeStyle = '#071324';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

export const MatchView: React.FC<Props> = ({
  mode,
  homeClub,
  awayClub,
  difficulty = 'pro',
  mySide,
  wsRef,
  initialSnapshot,
  onFinish,
  onExit,
  onRematchOnline,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const threeMountRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Stadium3DController | null>(null);

  const engineRef = useRef<FootballEngine | null>(null);
  const remoteSnapRef = useRef<MatchSnapshot | null>(initialSnapshot || null);
  const recordedRef = useRef(false);
  const prevPhaseRef = useRef<string>('kickoff');
  const keysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<PlayerInput>({ ...EMPTY_INPUT });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);
  const tacticRef = useRef<TacticMode>('balanced');

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(gameAudio.muted);
  const [tactic, setTactic] = useState<TacticMode>('balanced');
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth && window.innerWidth < 768 : false
  );
  const [dismissRotate, setDismissRotate] = useState(false);
  const [hud, setHud] = useState({
    homeScore: 0,
    awayScore: 0,
    clock: 0,
    phase: 'kickoff' as MatchSnapshot['phase'],
    homePoss: 50,
    homeShots: 0,
    awayShots: 0,
    homeSaves: 0,
    awaySaves: 0,
    hasBall: false,
  });
  const [rewardInfo, setRewardInfo] = useState<{ coinsEarned: number; result: 'W' | 'D' | 'L' } | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [rematchWaiting, setRematchWaiting] = useState(false);
  const [opponentRematch, setOpponentRematch] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    tacticRef.current = tactic;
  }, [tactic]);

  // Monitor orientation & attempt automatic landscape lock on mobile devices
  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 768);
    };
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    checkOrientation();

    const lockOrientation = async () => {
      try {
        const ori = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        await ori?.lock?.('landscape');
      } catch {
        // browsers may require fullscreen gesture
      }
    };
    void lockOrientation();

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const enterFullscreenLandscape = async () => {
    gameAudio.unlock();
    try {
      const el = containerRef.current;
      if (el && el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
      const ori = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await ori?.lock?.('landscape');
    } catch {
      // safe fallback
    }
    setDismissRotate(true);
    controllerRef.current?.resize();
  };

  const handleEventsAudio = (snap: MatchSnapshot) => {
    for (const e of snap.events) {
      if (e === 'pass') gameAudio.playKick(0.35);
      else if (e === 'shot') gameAudio.playKick(0.92);
      else if (e === 'save') gameAudio.playSave();
      else if (e === 'post') gameAudio.playPost();
      else if (e === 'tackle') gameAudio.playKick(0.55);
      else if (e === 'goal') {
        gameAudio.playGoal();
        const goalX = snap.ball.x > PITCH.WIDTH / 2 ? PITCH.WIDTH : 0;
        const teamColor = snap.scorerTeam === 'home' ? snap.homeClub.kitPrimary : snap.awayClub.kitPrimary;
        controllerRef.current?.spawnConfetti(goalX, teamColor);
      } else if (e === 'halftime') {
        gameAudio.playWhistle('double');
      } else if (e === 'fulltime') {
        gameAudio.playWhistle('triple');
      }
    }
    if (prevPhaseRef.current === 'kickoff' && snap.phase === 'playing' && snap.clockSec < 1.5) {
      gameAudio.playWhistle('single');
    }
    prevPhaseRef.current = snap.phase;
  };

  // Listen to WebSocket snapshots in online mode
  useEffect(() => {
    if (mode !== 'online' || !wsRef?.current) return;
    const ws = wsRef.current;

    const handleMessage = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
        if (msg.type === 'match:state' || msg.type === 'match:start') {
          if (msg.type === 'match:start') {
            recordedRef.current = false;
            setRewardInfo(null);
            setRematchWaiting(false);
            setOpponentRematch(false);
            gameAudio.playWhistle('single');
          }
          remoteSnapRef.current = msg.snapshot;
          handleEventsAudio(msg.snapshot);
        } else if (msg.type === 'match:rematch_ready') {
          setOpponentRematch(true);
        } else if (msg.type === 'room:opponent_left') {
          setOpponentLeft(true);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.addEventListener('message', handleMessage);
    return () => ws.removeEventListener('message', handleMessage);
  }, [mode, wsRef]);

  // Keyboard handlers
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
      if (e.code === 'KeyP' && mode !== 'online') {
        setPaused((v) => !v);
      }
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', down, { passive: false });
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [mode]);

  // Initialize Three.js 3D Stadium & run simulation + render loop
  useEffect(() => {
    gameAudio.unlock();
    const mountEl = threeMountRef.current;
    const overlayEl = overlayCanvasRef.current;
    if (!mountEl || !overlayEl) return;

    const controller = new Stadium3DController(mountEl, overlayEl);
    controllerRef.current = controller;

    const handleResize = () => {
      controller.resize();
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    if (mode !== 'online') {
      engineRef.current = new FootballEngine(homeClub, awayClub, difficulty);
      recordedRef.current = false;
    }

    let rafId = 0;
    let swTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTime = performance.now();
    let hudTimer = 0;
    let radarTimer = 0;
    let sendTimer = 0;
    let disposed = false;

    const readHomeInput = (): PlayerInput => {
      const k = keysRef.current;
      const t = touchInputRef.current;
      let moveX = t.moveX;
      let moveY = t.moveY;
      if (k.has('KeyA') || (mode !== 'local' && k.has('ArrowLeft'))) moveX -= 1;
      if (k.has('KeyD') || (mode !== 'local' && k.has('ArrowRight'))) moveX += 1;
      if (k.has('KeyW') || (mode !== 'local' && k.has('ArrowUp'))) moveY -= 1;
      if (k.has('KeyS') || (mode !== 'local' && k.has('ArrowDown'))) moveY += 1;

      const joyMag = Math.hypot(t.moveX, t.moveY);
      const autoJoystickSprint = joyMag > 0.86;
      const loftPressed = Boolean(t.loft) || k.has('KeyC') || k.has('KeyE') || k.has('KeyQ');

      return {
        moveX: Math.max(-1, Math.min(1, moveX)),
        moveY: Math.max(-1, Math.min(1, moveY)),
        sprint: t.sprint || autoJoystickSprint || k.has('ShiftLeft') || k.has('ShiftRight'),
        pass: t.pass || k.has('Space') || k.has('KeyZ'),
        loft: loftPressed,
        shoot: t.shoot || k.has('KeyX') || (mode !== 'local' && (k.has('KeyJ') || k.has('Enter'))),
        switchPlayer: Boolean(t.switchPlayer),
        tactic: tacticRef.current,
      };
    };

    const readLocalAwayInput = (): PlayerInput => {
      const k = keysRef.current;
      let moveX = 0;
      let moveY = 0;
      if (k.has('ArrowLeft') || k.has('KeyJ')) moveX -= 1;
      if (k.has('ArrowRight') || k.has('KeyL')) moveX += 1;
      if (k.has('ArrowUp') || k.has('KeyI')) moveY -= 1;
      if (k.has('ArrowDown') || k.has('KeyK')) moveY += 1;
      return {
        moveX,
        moveY,
        sprint: k.has('KeyM') || k.has('Slash'),
        pass: k.has('KeyU') || k.has('Comma'),
        loft: k.has('KeyY'),
        shoot: k.has('KeyO') || k.has('Period') || k.has('Enter'),
        switchPlayer: k.has('KeyY'),
        tactic: 'balanced',
      };
    };

    const scheduleNext = () => {
      if (disposed) return;
      if (controller.getIsSoftwareGl()) {
        swTimer = setTimeout(() => {
          rafId = requestAnimationFrame(loop);
        }, 40);
      } else {
        rafId = requestAnimationFrame(loop);
      }
    };

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let snap: MatchSnapshot | null = null;

      if (mode === 'online') {
        sendTimer += dt;
        if (sendTimer >= 1 / 30 && wsRef?.current?.readyState === WebSocket.OPEN) {
          sendTimer = 0;
          wsRef.current.send(
            JSON.stringify({
              type: 'match:input',
              input: readHomeInput(),
            })
          );
        }
        snap = remoteSnapRef.current;
      } else if (engineRef.current) {
        if (!pausedRef.current) {
          const homeIn = readHomeInput();
          const awayIn = mode === 'local' ? readLocalAwayInput() : null;
          engineRef.current.step(dt, homeIn, awayIn);
          handleEventsAudio(engineRef.current.state);
        }
        snap = engineRef.current.state;
      }

      if (snap) {
        controller.renderFrame(snap, mySide, dt);

        radarTimer += dt;
        if (radarTimer >= 0.065) {
          radarTimer = 0;
          drawRadarMinimap(radarCanvasRef.current, snap, mySide);
        }

        if (snap.phase === 'fulltime' && !recordedRef.current) {
          recordedRef.current = true;
          const myGoals = mySide === 'home' ? snap.homeScore : snap.awayScore;
          const oppGoals = mySide === 'home' ? snap.awayScore : snap.homeScore;
          const oppName = mySide === 'home' ? snap.awayClub.clubName : snap.homeClub.clubName;
          void onFinish({
            goalsFor: myGoals,
            goalsAgainst: oppGoals,
            opponentName: oppName,
            mode,
          }).then((res) => {
            if (res) setRewardInfo(res);
          });
        }

        hudTimer += dt;
        if (hudTimer >= 0.1 || snap.phase === 'fulltime') {
          hudTimer = 0;
          const totalPoss = Math.max(1, snap.homePossessionTicks + snap.awayPossessionTicks);
          const myActiveId = mySide === 'home' ? snap.homeControlledId : snap.awayControlledId;
          const myPlayer = snap.players.find((p) => p.id === myActiveId);
          setHud({
            homeScore: snap.homeScore,
            awayScore: snap.awayScore,
            clock: Math.min(90, Math.floor(snap.clockSec)),
            phase: snap.phase,
            homePoss: Math.round((snap.homePossessionTicks / totalPoss) * 100),
            homeShots: snap.homeShots,
            awayShots: snap.awayShots,
            homeSaves: snap.homeSaves,
            awaySaves: snap.awaySaves,
            hasBall: Boolean(myPlayer?.hasBall),
          });
        }
      }

      scheduleNext();
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (swTimer) clearTimeout(swTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [mode, homeClub, awayClub, difficulty, mySide, wsRef, onFinish]);

  const handleRestartOffline = () => {
    if (!engineRef.current) return;
    gameAudio.unlock();
    gameAudio.playClick();
    recordedRef.current = false;
    setRewardInfo(null);
    setPaused(false);
    engineRef.current.resetMatch(homeClub, awayClub);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameAudio.setMuted(next);
  };

  const handleCycleTactic = () => {
    gameAudio.playClick();
    setTactic((curr) => {
      const idx = TACTIC_ORDER.indexOf(curr);
      return TACTIC_ORDER[(idx + 1) % TACTIC_ORDER.length];
    });
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    gameAudio.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyEnd = () => {
    joyOriginRef.current = null;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const origin = joyOriginRef.current;
    if (!origin) return;
    const maxR = 42;
    const dx = clientX - origin.x;
    const dy = clientY - origin.y;
    const d = Math.hypot(dx, dy);
    const clamped = Math.min(d, maxR);
    const nx = d > 1 ? (dx / d) * (clamped / maxR) : 0;
    const ny = d > 1 ? (dy / d) * (clamped / maxR) : 0;
    touchInputRef.current.moveX = nx;
    touchInputRef.current.moveY = ny;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
    }
  };

  const bindActionBtn = (field: 'pass' | 'shoot' | 'sprint' | 'loft') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      gameAudio.unlock();
      touchInputRef.current[field] = true;
    },
    onPointerUp: () => {
      touchInputRef.current[field] = false;
    },
    onPointerCancel: () => {
      touchInputRef.current[field] = false;
    },
    onPointerLeave: () => {
      touchInputRef.current[field] = false;
    },
  });

  const myScore = mySide === 'home' ? hud.homeScore : hud.awayScore;
  const oppScore = mySide === 'home' ? hud.awayScore : hud.homeScore;
  const outcomeLabel =
    myScore > oppScore ? 'Victory' : myScore === oppScore ? 'Draw' : 'Full Time';

  const tacticLabel =
    tactic === 'attacking' ? 'ATTACKING' : tactic === 'defensive' ? 'DEFENSIVE' : 'BALANCED';
  const tacticColor =
    tactic === 'attacking'
      ? 'text-[#F87171] border-[#EF4444]/45'
      : tactic === 'defensive'
        ? 'text-[#38BDF8] border-[#38BDF8]/45'
        : 'text-[#4ADE80] border-[#22C55E]/45';

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-[#071324] select-none overflow-hidden"
    >
      {/* Dedicated Three.js 3D WebGL Stadium Mount (isolated empty container) */}
      <div ref={threeMountRef} className="absolute inset-0 w-full h-full touch-none" />

      {/* Sibling 2D Overlay Canvas for Projected Player Names, Green Triangle & Goal Banners */}
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* DLS Top Bar: Top-Left Scoreboard Pill + Top-Right Utility Controls (NO backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-2.5 inset-x-0 px-3 flex items-center justify-between gap-2 z-20">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              onExit();
            }}
            className="w-9 h-9 rounded-xl bg-[#071324]/82 border border-white/15 hover:bg-[#0F2138] flex items-center justify-center text-white cursor-pointer"
            aria-label="Leave match"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center bg-[#071324]/88 border border-white/15 rounded-xl overflow-hidden shadow-lg">
            <div className="flex items-center gap-1.5 px-2.5 py-1">
              <span
                className="w-3 h-3 rounded-sm border border-white/40 shrink-0"
                style={{ backgroundColor: homeClub.kitPrimary }}
              />
              <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
                {homeClub.shortName}
              </span>
            </div>

            <div className="px-2.5 py-0.5 bg-[#FACC15] text-[#071324] font-display text-lg sm:text-xl font-extrabold tabular-nums">
              {hud.homeScore}–{hud.awayScore}
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1">
              <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
                {awayClub.shortName}
              </span>
              <span
                className="w-3 h-3 rounded-sm border border-white/40 shrink-0"
                style={{ backgroundColor: awayClub.kitPrimary }}
              />
            </div>

            <div className="px-2 py-1 border-l border-white/15 font-mono text-[11px] font-bold text-[#FACC15] tabular-nums min-w-[38px] text-center">
              {String(hud.clock).padStart(2, '0')}&apos;
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void enterFullscreenLandscape()}
            className="w-9 h-9 rounded-xl bg-[#071324]/82 border border-white/15 hover:bg-[#0F2138] flex items-center justify-center text-white cursor-pointer"
            aria-label="Fullscreen landscape"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            className="w-9 h-9 rounded-xl bg-[#071324]/82 border border-white/15 hover:bg-[#0F2138] flex items-center justify-center text-white cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#FACC15]" />
            )}
          </button>
          {mode !== 'online' && (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              className="w-9 h-9 rounded-xl bg-[#071324]/82 border border-white/15 hover:bg-[#0F2138] flex items-center justify-center text-white cursor-pointer"
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? (
                <Play className="w-3.5 h-3.5 text-[#FACC15]" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Bottom-Center: DLS Live Pitch Radar Minimap + Tactic Toggle */}
      {hud.phase !== 'fulltime' && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={handleCycleTactic}
            className={`px-3 py-1 rounded-lg bg-[#071324]/85 border text-[10px] font-extrabold tracking-wider flex items-center gap-1.5 cursor-pointer ${tacticColor}`}
          >
            {tactic === 'attacking' ? (
              <Swords className="w-3 h-3" />
            ) : (
              <Shield className="w-3 h-3" />
            )}
            {tacticLabel}
          </button>
          <canvas
            ref={radarCanvasRef}
            width={138}
            height={82}
            className="rounded-lg border border-white/25 shadow-lg pointer-events-none"
          />
          <p className="hidden lg:block text-[10px] font-semibold text-[#E2E8F0]/85 bg-[#071324]/78 px-3 py-1 rounded-md border border-white/10 whitespace-nowrap">
            WASD/Arrows: Move · Space/Z (B): {hud.hasBall ? 'Low Pass' : 'Pressure'} · C/E (C):{' '}
            {hud.hasBall ? 'Loft' : 'Switch'} · X/J (A): {hud.hasBall ? 'Shoot' : 'Tackle'}
            {mode === 'local' ? ' · P2: IJKL / U / Y / O' : ''}
          </p>
        </div>
      )}

      {/* Floating DLS Touch Controls (Bottom-Left Joystick + Bottom-Right A / B / C Triangle) */}
      {hud.phase !== 'fulltime' && (
        <>
          <div
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="lg:hidden absolute bottom-4 left-4 z-20 w-28 h-28 rounded-full bg-[#071324]/45 border-2 border-white/30 flex items-center justify-center touch-none"
            aria-label="Movement joystick"
          >
            <div className="w-16 h-16 rounded-full border border-white/20" />
            <div
              ref={joyKnobRef}
              className="absolute w-12 h-12 rounded-full bg-[#F8FAFC]/80 shadow-lg border-2 border-[#071324]/40 transition-transform duration-75"
            />
          </div>

          <div className="lg:hidden absolute bottom-4 right-4 z-20 w-44 h-36 touch-none">
            {/* Sprint assist top-left of cluster */}
            <button
              type="button"
              {...bindActionBtn('sprint')}
              className="absolute top-2 left-1 w-11 h-11 rounded-full bg-[#071324]/72 border border-white/30 active:bg-white/25 text-[9px] font-extrabold text-white flex items-center justify-center touch-none"
            >
              RUN
            </button>

            {/* C Button (Lofted Kick / Switch Player) */}
            <button
              type="button"
              {...bindActionBtn('loft')}
              className="absolute top-0 right-2 w-14 h-14 rounded-full bg-[#0F2138]/78 border-2 border-white/45 active:scale-95 flex flex-col items-center justify-center text-white shadow-lg touch-none"
            >
              <span className="font-display text-lg font-extrabold leading-none">C</span>
              <span className="text-[7px] font-bold tracking-wide opacity-90">
                {hud.hasBall ? 'LOFT' : 'SWITCH'}
              </span>
            </button>

            {/* B Button (Low Kick / Pressure) */}
            <button
              type="button"
              {...bindActionBtn('pass')}
              className="absolute bottom-1 left-2 w-15 h-15 rounded-full bg-[#15803D]/85 border-2 border-white/60 active:scale-95 flex flex-col items-center justify-center text-white shadow-lg touch-none"
            >
              <span className="font-display text-lg font-extrabold leading-none">B</span>
              <span className="text-[7px] font-bold tracking-wide opacity-95">
                {hud.hasBall ? 'PASS' : 'PRESS'}
              </span>
            </button>

            {/* A Button (Hard Kick / Slide Tackle) */}
            <button
              type="button"
              {...bindActionBtn('shoot')}
              className="absolute bottom-0 right-0 w-16 h-16 rounded-full bg-[#FACC15]/92 border-2 border-white/75 active:scale-95 flex flex-col items-center justify-center text-[#071324] shadow-xl touch-none"
            >
              <span className="font-display text-xl font-extrabold leading-none">A</span>
              <span className="text-[7px] font-extrabold tracking-wide">
                {hud.hasBall ? 'SHOOT' : 'TACKLE'}
              </span>
            </button>
          </div>
        </>
      )}

      {/* Landscape Rotation Prompt for Mobile Portrait Phones */}
      {isPortrait && !dismissRotate && hud.phase !== 'fulltime' && (
        <div className="absolute inset-0 z-40 bg-[#071324]/95 flex items-center justify-center p-6 text-center">
          <div className="max-w-xs space-y-5">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/40 flex items-center justify-center text-[#FACC15]">
              <Smartphone className="w-10 h-10 -rotate-90" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-3xl font-extrabold text-white">
                Rotate Phone to Landscape
              </h2>
              <p className="text-xs text-[#CBD5E1]">
                Hold your phone sideways for full 3D stadium football gameplay.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void enterFullscreenLandscape()}
              className="w-full min-h-[48px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold cursor-pointer"
            >
              Switch to Fullscreen Landscape
            </button>
            <button
              type="button"
              onClick={() => setDismissRotate(true)}
              className="w-full min-h-[40px] text-xs font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Play Portrait Anyway
            </button>
          </div>
        </div>
      )}

      {/* Opponent Left Overlay */}
      {opponentLeft && hud.phase !== 'fulltime' && (
        <div className="absolute inset-0 z-40 bg-[#071324]/88 flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-2xl bg-[#0F2138] border border-white/15 p-6 text-center space-y-4">
            <h2 className="font-display text-3xl font-extrabold text-white">Opponent Left</h2>
            <p className="text-sm text-[#94A3B8]">Your friend disconnected from the match.</p>
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-[48px] rounded-xl bg-[#FACC15] text-[#071324] font-bold text-sm hover:bg-[#EAB308] cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {paused && hud.phase !== 'fulltime' && (
        <div className="absolute inset-0 z-40 bg-[#071324]/85 flex items-center justify-center p-5">
          <div className="w-full max-w-xs rounded-2xl bg-[#0F2138] border border-white/15 p-6 text-center space-y-3">
            <h2 className="font-display text-3xl font-extrabold text-white">Paused</h2>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="w-full min-h-[48px] rounded-xl bg-[#FACC15] text-[#071324] font-bold text-sm hover:bg-[#EAB308] cursor-pointer flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" />
              Resume Match
            </button>
            <button
              type="button"
              onClick={handleRestartOffline}
              className="w-full min-h-[44px] rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/15 cursor-pointer flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart
            </button>
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-[44px] rounded-xl text-[#94A3B8] hover:text-white font-semibold text-sm cursor-pointer"
            >
              Exit Match
            </button>
          </div>
        </div>
      )}

      {/* Full-Time Result Modal */}
      {hud.phase === 'fulltime' && (
        <div className="absolute inset-0 z-40 bg-[#071324]/90 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0F2138] border border-[#FACC15]/45 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#FACC15]/15 text-[#FACC15]">
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-[#FACC15]">
                {outcomeLabel}
              </h2>
            </div>

            <div className="grid grid-cols-3 items-center text-center bg-[#071324] rounded-xl py-3 px-3 border border-white/10">
              <p className="font-display text-base sm:text-lg font-bold text-white truncate">
                {homeClub.clubName}
              </p>
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#FACC15] tabular-nums">
                {hud.homeScore} — {hud.awayScore}
              </p>
              <p className="font-display text-base sm:text-lg font-bold text-white truncate">
                {awayClub.clubName}
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between font-mono tabular-nums text-[#CBD5E1]">
                <span>{hud.homePoss}%</span>
                <span className="text-[#94A3B8] font-sans">Possession</span>
                <span>{100 - hud.homePoss}%</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums text-[#CBD5E1]">
                <span>{hud.homeShots}</span>
                <span className="text-[#94A3B8] font-sans">Shots</span>
                <span>{hud.awayShots}</span>
              </div>
              <div className="flex justify-between font-mono tabular-nums text-[#CBD5E1]">
                <span>{hud.homeSaves}</span>
                <span className="text-[#94A3B8] font-sans">Saves</span>
                <span>{hud.awaySaves}</span>
              </div>
            </div>

            {rewardInfo && (
              <div className="rounded-xl bg-[#FACC15]/12 border border-[#FACC15]/35 px-4 py-2 flex items-center justify-between text-xs">
                <span className="text-[#E2E8F0] font-semibold">Match Reward</span>
                <span className="font-mono font-bold text-[#FACC15]">
                  +{rewardInfo.coinsEarned} Coins
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onExit}
                className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold cursor-pointer"
              >
                Continue
              </button>
              {mode === 'online' ? (
                <button
                  type="button"
                  disabled={rematchWaiting}
                  onClick={() => {
                    setRematchWaiting(true);
                    onRematchOnline?.();
                  }}
                  className="min-h-[46px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold disabled:opacity-60 cursor-pointer"
                >
                  {rematchWaiting
                    ? 'Waiting...'
                    : opponentRematch
                      ? 'Accept Rematch'
                      : 'Rematch'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRestartOffline}
                  className="min-h-[46px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold cursor-pointer"
                >
                  Play Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
