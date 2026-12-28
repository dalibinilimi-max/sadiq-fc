import React, { useEffect, useState } from 'react';
import {
  Copy,
  Play,
  Share2,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import type {
  ClubProfile,
  MatchSnapshot,
  RoomPlayerInfo,
  ServerWsMessage,
  TeamSide,
} from '../game/types';
import { clubToLite } from '../lib/clubStore';

interface Props {
  club: ClubProfile;
  wsRef: React.MutableRefObject<WebSocket | null>;
  initialJoinCode?: string;
  onStartOnlineMatch: (params: {
    side: TeamSide;
    snapshot: MatchSnapshot;
  }) => void;
  onStartLocalMatch: () => void;
  onToast: (msg: string) => void;
}

export const FriendsView: React.FC<Props> = ({
  club,
  wsRef,
  initialJoinCode,
  onStartOnlineMatch,
  onStartLocalMatch,
  onToast,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode || '');
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [mySide, setMySide] = useState<TeamSide>('home');
  const [players, setPlayers] = useState<RoomPlayerInfo[]>([]);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'waiting' | 'ready'>('idle');
  const [error, setError] = useState<string | null>(null);

  const ensureSocket = (): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/match`);
      wsRef.current = ws;

      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Connection timed out.'));
      }, 8000);

      ws.onopen = () => {
        clearTimeout(timer);
        resolve(ws);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Could not connect to match server.'));
      };
    });
  };

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;

    const handleMsg = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
        if (msg.type === 'room:created') {
          setRoomCode(msg.code);
          setMySide(msg.side);
          setPlayers(msg.players);
          setStatus('waiting');
          setError(null);
        } else if (msg.type === 'room:joined') {
          setRoomCode(msg.code);
          setMySide(msg.side);
          setPlayers(msg.players);
          setStatus('ready');
          setError(null);
        } else if (msg.type === 'room:update') {
          setPlayers(msg.players);
          setStatus(msg.status === 'ready' ? 'ready' : 'waiting');
        } else if (msg.type === 'room:error') {
          setError(msg.message);
          setStatus('idle');
        } else if (msg.type === 'room:opponent_left') {
          setError('Friend left the room.');
          setStatus('waiting');
        } else if (msg.type === 'match:start') {
          onStartOnlineMatch({ side: mySide, snapshot: msg.snapshot });
        }
      } catch {
        // ignore invalid packets
      }
    };

    ws.addEventListener('message', handleMsg);
    return () => ws.removeEventListener('message', handleMsg);
  }, [wsRef, mySide, onStartOnlineMatch, status]);

  const bindAndSend = async (payload: object) => {
    setError(null);
    setStatus('connecting');
    try {
      const ws = await ensureSocket();
      // Attach immediate listener right after first socket open
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
          if (msg.type === 'room:created') {
            setRoomCode(msg.code);
            setMySide(msg.side);
            setPlayers(msg.players);
            setStatus('waiting');
            setError(null);
          } else if (msg.type === 'room:joined') {
            setRoomCode(msg.code);
            setMySide(msg.side);
            setPlayers(msg.players);
            setStatus('ready');
            setError(null);
          } else if (msg.type === 'room:update') {
            setPlayers(msg.players);
            setStatus(msg.status === 'ready' ? 'ready' : 'waiting');
          } else if (msg.type === 'room:error') {
            setError(msg.message);
            setStatus('idle');
          } else if (msg.type === 'match:start') {
            const sideNow = wsSideRef.current;
            onStartOnlineMatch({ side: sideNow, snapshot: msg.snapshot });
          }
        } catch {
          // ignore
        }
      };
      ws.send(JSON.stringify(payload));
    } catch (err) {
      setStatus('idle');
      setError(err instanceof Error ? err.message : 'Server error.');
    }
  };

  const wsSideRef = React.useRef<TeamSide>('home');
  useEffect(() => {
    wsSideRef.current = mySide;
  }, [mySide]);

  const handleCreate = () => {
    gameAudio.playClick();
    wsSideRef.current = 'home';
    setMySide('home');
    void bindAndSend({ type: 'room:create', club: clubToLite(club) });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    gameAudio.playClick();
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setError('Enter the 6-letter room code.');
      return;
    }
    wsSideRef.current = 'away';
    setMySide('away');
    void bindAndSend({ type: 'room:join', code: cleaned, club: clubToLite(club) });
  };

  const handleStart = () => {
    gameAudio.playClick();
    wsRef.current?.send(JSON.stringify({ type: 'match:begin' }));
  };

  const handleLeave = () => {
    gameAudio.playClick();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setRoomCode(null);
    setPlayers([]);
    setStatus('idle');
    setError(null);
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      onToast('Room code copied');
    } catch {
      onToast(`Code: ${roomCode}`);
    }
  };

  const handleShareLink = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/?room=${roomCode}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SADIQ FC Match',
          text: `Join my football match with code ${roomCode}!`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      onToast('Invite link copied');
    } catch {
      onToast(url);
    }
  };

  const homePlayer = players.find((p) => p.side === 'home');
  const awayPlayer = players.find((p) => p.side === 'away');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-wide">
          Play With Friends
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Create a live match room, share your code, and find out who is the champion.
        </p>
      </div>

      {/* Active Room Waiting / Ready Card */}
      {roomCode ? (
        <section className="rounded-2xl bg-[#0F2138] border border-[#FACC15]/40 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#94A3B8] flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-[#4ADE80]" />
                Live Room Code
              </p>
              <p className="font-mono text-4xl font-bold tracking-[0.18em] text-[#FACC15] mt-1">
                {roomCode}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => void handleShareLink()}
                className="min-h-[42px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-xs font-extrabold text-[#071324] flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share Link
              </button>
            </div>
          </div>

          {/* Matchup Versus Banner */}
          <div className="grid grid-cols-3 items-center gap-3 rounded-xl bg-[#071324] border border-white/10 p-5 text-center">
            <div className="space-y-2">
              <div
                className="mx-auto w-14 h-14 rounded-2xl border-2 flex items-center justify-center"
                style={{
                  backgroundColor: homePlayer?.club.kitPrimary || '#0A1E3D',
                  borderColor: homePlayer?.club.kitSecondary || '#EAB308',
                }}
              >
                <Shield className="w-6 h-6" style={{ color: homePlayer?.club.kitSecondary || '#EAB308' }} />
              </div>
              <div>
                <p className="font-display text-lg font-bold text-white truncate">
                  {homePlayer?.club.clubName || 'Waiting...'}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  {homePlayer ? `OVR ${homePlayer.club.ovr} · Host` : 'Home'}
                </p>
              </div>
            </div>

            <div className="font-display text-3xl font-extrabold text-[#FACC15]">VS</div>

            <div className="space-y-2">
              <div
                className="mx-auto w-14 h-14 rounded-2xl border-2 flex items-center justify-center"
                style={{
                  backgroundColor: awayPlayer?.club.kitPrimary || '#1E293B',
                  borderColor: awayPlayer?.club.kitSecondary || '#475569',
                }}
              >
                <Shield className="w-6 h-6" style={{ color: awayPlayer?.club.kitSecondary || '#64748B' }} />
              </div>
              <div>
                <p className="font-display text-lg font-bold text-white truncate">
                  {awayPlayer?.club.clubName || 'Waiting for friend...'}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  {awayPlayer ? `OVR ${awayPlayer.club.ovr} · Joined` : 'Share code'}
                </p>
              </div>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-[#FCA5A5]">{error}</p>}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleLeave}
              className="min-h-[46px] px-5 rounded-xl bg-white/8 hover:bg-white/15 text-sm font-semibold text-[#CBD5E1] cursor-pointer"
            >
              Leave Room
            </button>

            {mySide === 'home' ? (
              <button
                type="button"
                disabled={!awayPlayer}
                onClick={handleStart}
                className="min-h-[46px] px-7 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold flex items-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {awayPlayer ? 'Kick Off Match' : 'Waiting for Friend...'}
              </button>
            ) : (
              <p className="text-xs font-semibold text-[#FACC15]">
                Connected — waiting for host to kick off
              </p>
            )}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Create Room */}
          <section className="rounded-2xl bg-[#0F2138] border border-white/10 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[#FACC15]/15 text-[#FACC15] flex items-center justify-center">
                <Wifi className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Host Online Room</h2>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Get a private 6-letter code to send on WhatsApp. Both phones play live head-to-head.
              </p>
            </div>
            <button
              type="button"
              disabled={status === 'connecting'}
              onClick={handleCreate}
              className="w-full min-h-[48px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold disabled:opacity-60 cursor-pointer"
            >
              {status === 'connecting' ? 'Connecting...' : 'Create Friend Room'}
            </button>
          </section>

          {/* Join Room */}
          <form
            onSubmit={handleJoin}
            className="rounded-2xl bg-[#0F2138] border border-white/10 p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#15803D]/25 text-[#4ADE80] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Join Room</h2>
              <input
                type="text"
                maxLength={8}
                placeholder="Enter code (e.g. FC8K2P)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#071324] border border-white/15 font-mono text-base tracking-[0.14em] uppercase text-white placeholder:text-[#64748B] focus:border-[#FACC15] focus:outline-none"
              />
              {error && <p className="text-xs font-medium text-[#FCA5A5]">{error}</p>}
            </div>
            <button
              type="submit"
              disabled={status === 'connecting'}
              className="w-full min-h-[48px] rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-extrabold disabled:opacity-60 cursor-pointer"
            >
              {status === 'connecting' ? 'Joining...' : 'Join Match'}
            </button>
          </form>
        </div>
      )}

      {/* Local 2-Player Same Device Option */}
      <section className="rounded-2xl bg-[#0F2138] border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-xl font-bold text-white">Local 2-Player (Same Keyboard)</h3>
          <p className="text-xs text-[#94A3B8]">
            P1: WASD + Space / X · P2: Arrows / IJKL + U / O
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            gameAudio.playClick();
            onStartLocalMatch();
          }}
          className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          Play Local 2P
        </button>
      </section>
    </div>
  );
};
