import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import { renderMatchFrame, spawnGoalConfetti } from '../game/canvasRenderer';
import { FootballEngine } from '../game/engine';
import {
  type ClubLite,
  type DifficultyId,
  EMPTY_INPUT,
  type MatchMode,
  type MatchSnapshot,
  PITCH,
  type PlayerInput,
  type ServerWsMessage,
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
  onFinish: (result: { goalsFor: number; goalsAgainst: number; opponentName: string; mode: MatchMode }) => Promise<{ coinsEarned: number; result: 'W' | 'D' | 'L' } | null>;
  onExit: () => void;
  onRematchOnline?: () => void;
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FootballEngine | null>(null);
  const remoteSnapRef = useRef<MatchSnapshot | null>(initialSnapshot || null);
  const recordedRef = useRef(false);
  const prevPhaseRef = useRef<string>('kickoff');
  const keysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<PlayerInput>({ ...EMPTY_INPUT });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(gameAudio.muted);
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

  // Monitor orientation & attempt automatic landscape lock on supported mobile devices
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
        // browsers require fullscreen or mobile support; handled by Rotate prompt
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
        spawnGoalConfetti(goalX, teamColor);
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

  // Main 60fps simulation & render loop
  useEffect(() => {
    gameAudio.unlock();
    if (mode !== 'online') {
      engineRef.current = new FootballEngine(homeClub, awayClub, difficulty);
      recordedRef.current = false;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let sendTimer = 0;

    const readHomeInput = (): PlayerInput => {
      const k = keysRef.current;
      const t = touchInputRef.current;
      let moveX = t.moveX;
      let moveY = t.moveY;
      if (k.has('KeyA') || (mode !== 'local' && k.has('ArrowLeft'))) moveX -= 1;
      if (k.has('KeyD') || (mode !== 'local' && k.has('ArrowRight'))) moveX += 1;
      if (k.has('KeyW') || (mode !== 'local' && k.has('ArrowUp'))) moveY -= 1;
      if (k.has('KeyS') || (mode !== 'local' && k.has('ArrowDown'))) moveY += 1;
      return {
        moveX: Math.max(-1, Math.min(1, moveX)),
        moveY: Math.max(-1, Math.min(1, moveY)),
        sprint: t.sprint || k.has('ShiftLeft') || k.has('ShiftRight'),
        pass: t.pass || k.has('Space') || k.has('KeyZ'),
        shoot: t.shoot || k.has('KeyX') || (mode !== 'local' && (k.has('KeyJ') || k.has('Enter'))),
        switchPlayer: t.switchPlayer || k.has('KeyE') || k.has('KeyQ'),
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
        shoot: k.has('KeyO') || k.has('Period') || k.has('Enter'),
        switchPlayer: k.has('KeyY'),
      };
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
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
        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const targetW = Math.max(1, Math.round(rect.width * dpr));
          const targetH = Math.max(1, Math.round(rect.height * dpr));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            renderMatchFrame(ctx, rect.width, rect.height, snap, mySide, dt);
            ctx.restore();
          }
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

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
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
    const maxR = 40;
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

  const bindActionBtn = (field: 'pass' | 'shoot' | 'sprint' | 'switchPlayer') => ({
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

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-[#06111F] select-none overflow-hidden"
    >
      {/* Full-Bleed Edge-to-Edge Live Football Pitch */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block touch-none"
      />

      {/* Floating Broadcast Scoreboard Bug (top-center, ultra compact) */}
      <div className="pointer-events-none absolute top-2.5 inset-x-0 px-3 flex items-center justify-between gap-2 z-20">
        <button
          type="button"
          onClick={() => {
            gameAudio.playClick();
            onExit();
          }}
          className="pointer-events-auto w-9 h-9 rounded-xl bg-[#071324]/75 backdrop-blur-md border border-white/15 hover:bg-[#071324] flex items-center justify-center text-white cursor-pointer"
          aria-label="Leave match"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center bg-[#071324]/88 backdrop-blur-md border border-white/15 rounded-xl overflow-hidden shadow-lg">
          <div className="flex items-center gap-1.5 px-2.5 py-1">
            <span
              className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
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
              className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
              style={{ backgroundColor: awayClub.kitPrimary }}
            />
          </div>

          <div className="px-2 py-1 border-l border-white/12 font-mono text-[11px] font-bold text-[#FACC15] tabular-nums min-w-[36px] text-center">
            {hud.clock}&apos;
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void enterFullscreenLandscape()}
            className="w-9 h-9 rounded-xl bg-[#071324]/75 backdrop-blur-md border border-white/15 hover:bg-[#071324] flex items-center justify-center text-white cursor-pointer"
            aria-label="Fullscreen landscape"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            className="w-9 h-9 rounded-xl bg-[#071324]/75 backdrop-blur-md border border-white/15 hover:bg-[#071324] flex items-center justify-center text-white cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" /> : <Volume2 className="w-3.5 h-3.5 text-[#FACC15]" />}
          </button>
          {mode !== 'online' && (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              className="w-9 h-9 rounded-xl bg-[#071324]/75 backdrop-blur-md border border-white/15 hover:bg-[#071324] flex items-center justify-center text-white cursor-pointer"
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-[#FACC15]" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Floating Transparent PS/eFootball Touch Controls (Bottom-Left Joystick + Bottom-Right Action Pad) */}
      {hud.phase !== 'fulltime' && (
        <>
          <div
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="lg:hidden absolute bottom-5 left-5 z-20 w-28 h-28 rounded-full bg-[#071324]/40 backdrop-blur-xs border-2 border-white/25 flex items-center justify-center touch-none"
            aria-label="Movement joystick"
          >
            <div className="w-16 h-16 rounded-full border border-white/20" />
            <div
              ref={joyKnobRef}
              className="absolute w-12 h-12 rounded-full bg-[#FACC15]/85 shadow-lg border-2 border-white/75 transition-transform duration-75"
            />
          </div>

          <div className="lg:hidden absolute bottom-5 right-5 z-20 grid grid-cols-2 gap-2.5 touch-none">
            <button
              type="button"
              {...bindActionBtn('switchPlayer')}
              className="w-14 h-11 rounded-full bg-[#071324]/55 backdrop-blur-xs border border-white/30 active:bg-white/25 text-[10px] font-extrabold text-white touch-none"
            >
              SWAP
            </button>
            <button
              type="button"
              {...bindActionBtn('sprint')}
              className="w-14 h-11 rounded-full bg-[#0284C7]/65 backdrop-blur-xs border border-white/35 active:bg-[#38BDF8] text-[10px] font-extrabold text-white touch-none"
            >
              DASH
            </button>
            <button
              type="button"
              {...bindActionBtn('pass')}
              className="w-16 h-16 rounded-full bg-[#15803D]/78 backdrop-blur-xs border-2 border-white/55 active:scale-95 text-[11px] font-extrabold text-white shadow-lg touch-none"
            >
              {hud.hasBall ? 'PASS' : 'PRESS'}
            </button>
            <button
              type="button"
              {...bindActionBtn('shoot')}
              className="w-16 h-16 rounded-full bg-[#FACC15]/85 backdrop-blur-xs border-2 border-white/70 active:scale-95 text-[11px] font-extrabold text-[#071324] shadow-lg touch-none"
            >
              {hud.hasBall ? 'SHOOT' : 'TACKLE'}
            </button>
          </div>
        </>
      )}

      {/* Desktop Keyboard Guide */}
      <div className="hidden lg:flex pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 items-center gap-4 text-[11px] text-[#E2E8F0]/80 bg-[#071324]/70 px-4 py-1.5 rounded-lg border border-white/10">
        <span>WASD / Arrows: Move</span>
        <span aria-hidden="true">·</span>
        <span>Space: {hud.hasBall ? 'Pass' : 'Switch'}</span>
        <span aria-hidden="true">·</span>
        <span>X / J: {hud.hasBall ? 'Hold Shoot' : 'Tackle'}</span>
        <span aria-hidden="true">·</span>
        <span>Shift: Sprint</span>
        {mode === 'local' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#FACC15]">P2: IJKL / U Pass / O Shoot</span>
          </>
        )}
      </div>

      {/* Landscape Rotation Prompt for Mobile Portrait Phones */}
      {isPortrait && !dismissRotate && hud.phase !== 'fulltime' && (
        <div className="absolute inset-0 z-40 bg-[#071324]/94 backdrop-blur-md flex items-center justify-center p-6 text-center">
          <div className="max-w-xs space-y-5">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/40 flex items-center justify-center text-[#FACC15]">
              <Smartphone className="w-10 h-10 -rotate-90" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-3xl font-extrabold text-white">
                Rotate Phone to Landscape
              </h2>
              <p className="text-xs text-[#CBD5E1]">
                Hold your phone sideways for wide console-style football play.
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
        <div className="absolute inset-0 z-40 bg-[#071324]/85 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-2xl bg-[#0F2138] border border-white/12 p-6 text-center space-y-4">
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
        <div className="absolute inset-0 z-40 bg-[#071324]/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-w-xs rounded-2xl bg-[#0F2138] border border-white/12 p-6 text-center space-y-3">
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
        <div className="absolute inset-0 z-40 bg-[#071324]/88 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0F2138] border border-[#FACC15]/40 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#FACC15]/15 text-[#FACC15]">
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-[#FACC15]">
                {outcomeLabel}
              </h2>
            </div>

            <div className="grid grid-cols-3 items-center text-center bg-[#071324] rounded-xl py-3 px-3 border border-white/10">
              <p className="font-display text-base sm:text-lg font-bold text-white truncate">{homeClub.clubName}</p>
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#FACC15] tabular-nums">
                {hud.homeScore} — {hud.awayScore}
              </p>
              <p className="font-display text-base sm:text-lg font-bold text-white truncate">{awayClub.clubName}</p>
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
              <div className="rounded-xl bg-[#FACC15]/10 border border-[#FACC15]/30 px-4 py-2 flex items-center justify-between text-xs">
                <span className="text-[#E2E8F0] font-semibold">Match Reward</span>
                <span className="font-mono font-bold text-[#FACC15]">+{rewardInfo.coinsEarned} Coins</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onExit}
                className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold cursor-pointer"
              >
                Menu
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
