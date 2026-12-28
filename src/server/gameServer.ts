import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { FootballEngine } from '../game/engine';
import {
  type ClientWsMessage,
  type ClubLite,
  EMPTY_INPUT,
  type PlayerInput,
  type RoomPlayerInfo,
  type ServerWsMessage,
  type TeamSide,
} from '../game/types';

interface ClientConn {
  ws: WebSocket;
  roomCode: string | null;
  side: TeamSide | null;
  club: ClubLite | null;
  input: PlayerInput;
}

interface GameRoom {
  code: string;
  host: ClientConn;
  guest: ClientConn | null;
  status: 'waiting' | 'ready' | 'playing' | 'ended';
  engine: FootballEngine | null;
  tickInterval: NodeJS.Timeout | null;
  broadcastCounter: number;
  rematchReady: Set<TeamSide>;
  createdAt: number;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map<string, GameRoom>();

function sanitizeClub(raw: unknown): ClubLite {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const hexRe = /^#[0-9a-fA-F]{6}$/;
  const clampStat = (v: unknown, def = 72) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.max(60, Math.min(99, Math.round(n)));
  };
  const formation =
    obj.formation === '4-3-3' || obj.formation === '3-5-2' ? obj.formation : '4-4-2';
  const atkStat = clampStat(obj.atkStat);
  const midStat = clampStat(obj.midStat);
  const defStat = clampStat(obj.defStat);
  const gkStat = clampStat(obj.gkStat);

  const stars = Array.isArray(obj.stars)
    ? obj.stars
        .slice(0, 6)
        .map((s) => String(s || '').trim().slice(0, 20))
        .filter(Boolean)
    : undefined;

  return {
    uid: String(obj.uid || 'guest').slice(0, 128),
    clubName: String(obj.clubName || 'Club').trim().slice(0, 28) || 'Club',
    shortName: String(obj.shortName || 'CFC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'CFC',
    managerName: String(obj.managerName || 'Manager').trim().slice(0, 40) || 'Manager',
    kitPrimary: typeof obj.kitPrimary === 'string' && hexRe.test(obj.kitPrimary) ? obj.kitPrimary : '#0A1E3D',
    kitSecondary: typeof obj.kitSecondary === 'string' && hexRe.test(obj.kitSecondary) ? obj.kitSecondary : '#EAB308',
    formation,
    atkStat,
    midStat,
    defStat,
    gkStat,
    ovr: Math.round((atkStat + midStat + defStat + gkStat) / 4),
    ...(stars && stars.length > 0 ? { stars } : {}),
  };
}

function sanitizeInput(raw: unknown): PlayerInput {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clampUnit = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-1, Math.min(1, n));
  };
  const tactic =
    obj.tactic === 'defensive' || obj.tactic === 'attacking' ? obj.tactic : 'balanced';
  return {
    moveX: clampUnit(obj.moveX),
    moveY: clampUnit(obj.moveY),
    sprint: Boolean(obj.sprint),
    pass: Boolean(obj.pass),
    loft: Boolean(obj.loft),
    shoot: Boolean(obj.shoot),
    switchPlayer: Boolean(obj.switchPlayer),
    tactic,
  };
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = 'FC';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `FC${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function sendMsg(ws: WebSocket | undefined, msg: ServerWsMessage) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function roomPlayers(room: GameRoom): RoomPlayerInfo[] {
  const list: RoomPlayerInfo[] = [];
  if (room.host.club) {
    list.push({
      side: 'home',
      club: room.host.club,
      connected: room.host.ws.readyState === WebSocket.OPEN,
    });
  }
  if (room.guest && room.guest.club) {
    list.push({
      side: 'away',
      club: room.guest.club,
      connected: room.guest.ws.readyState === WebSocket.OPEN,
    });
  }
  return list;
}

function stopRoomLoop(room: GameRoom) {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
}

function startMatchLoop(room: GameRoom) {
  if (!room.host.club || !room.guest?.club) return;
  stopRoomLoop(room);
  room.rematchReady.clear();
  room.status = 'playing';
  room.engine = new FootballEngine(room.host.club, room.guest.club, 'pro');
  room.broadcastCounter = 0;

  const startPayload: ServerWsMessage = { type: 'match:start', snapshot: room.engine.state };
  sendMsg(room.host.ws, startPayload);
  sendMsg(room.guest.ws, startPayload);

  const dt = 1 / 60;
  room.tickInterval = setInterval(() => {
    if (!room.engine) {
      stopRoomLoop(room);
      return;
    }
    room.engine.step(dt, room.host.input, room.guest ? room.guest.input : EMPTY_INPUT);
    room.broadcastCounter++;

    const hasImportantEvent = room.engine.state.events.length > 0;
    if (hasImportantEvent || room.broadcastCounter >= 2) {
      room.broadcastCounter = 0;
      const stateMsg: ServerWsMessage = { type: 'match:state', snapshot: room.engine.state };
      sendMsg(room.host.ws, stateMsg);
      sendMsg(room.guest?.ws, stateMsg);
    }

    if (room.engine.state.phase === 'fulltime') {
      room.status = 'ended';
      stopRoomLoop(room);
    }
  }, Math.round(1000 / 60));
}

function leaveCurrentRoom(conn: ClientConn) {
  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  conn.roomCode = null;
  conn.side = null;
  if (!room) return;

  stopRoomLoop(room);
  if (room.host === conn) {
    if (room.guest) {
      sendMsg(room.guest.ws, { type: 'room:opponent_left' });
      room.guest.roomCode = null;
      room.guest.side = null;
    }
    rooms.delete(room.code);
  } else if (room.guest === conn) {
    room.guest = null;
    room.status = 'waiting';
    sendMsg(room.host.ws, { type: 'room:opponent_left' });
    sendMsg(room.host.ws, {
      type: 'room:update',
      code: room.code,
      players: roomPlayers(room),
      status: room.status,
    });
  }
}

export function attachFootballWsServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/match' });

  // Periodically clean up stale waiting rooms older than 45 min
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (now - room.createdAt > 45 * 60 * 1000 && room.status !== 'playing') {
        stopRoomLoop(room);
        rooms.delete(code);
      }
    }
  }, 5 * 60 * 1000);

  wss.on('connection', (ws) => {
    const conn: ClientConn = {
      ws,
      roomCode: null,
      side: null,
      club: null,
      input: { ...EMPTY_INPUT },
    };

    ws.on('message', (data) => {
      let msg: ClientWsMessage | null = null;
      try {
        msg = JSON.parse(String(data)) as ClientWsMessage;
      } catch {
        sendMsg(ws, { type: 'room:error', message: 'Invalid message format.' });
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'room:create') {
        leaveCurrentRoom(conn);
        const code = generateRoomCode();
        conn.club = sanitizeClub(msg.club);
        conn.roomCode = code;
        conn.side = 'home';
        conn.input = { ...EMPTY_INPUT };

        const room: GameRoom = {
          code,
          host: conn,
          guest: null,
          status: 'waiting',
          engine: null,
          tickInterval: null,
          broadcastCounter: 0,
          rematchReady: new Set(),
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        sendMsg(ws, {
          type: 'room:created',
          code,
          side: 'home',
          players: roomPlayers(room),
        });
        return;
      }

      if (msg.type === 'room:join') {
        leaveCurrentRoom(conn);
        const code = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: 'Room not found. Check the code.' });
          return;
        }
        if (room.guest && room.guest !== conn) {
          sendMsg(ws, { type: 'room:error', message: 'Room is already full.' });
          return;
        }
        conn.club = sanitizeClub(msg.club);
        conn.roomCode = code;
        conn.side = 'away';
        conn.input = { ...EMPTY_INPUT };
        room.guest = conn;
        room.status = 'ready';

        const players = roomPlayers(room);
        sendMsg(ws, { type: 'room:joined', code, side: 'away', players });
        sendMsg(room.host.ws, { type: 'room:update', code, players, status: 'ready' });
        return;
      }

      if (msg.type === 'match:begin') {
        if (!conn.roomCode) return;
        const room = rooms.get(conn.roomCode);
        if (!room || room.host !== conn || !room.guest) return;
        startMatchLoop(room);
        return;
      }

      if (msg.type === 'match:input') {
        conn.input = sanitizeInput(msg.input);
        return;
      }

      if (msg.type === 'match:rematch') {
        if (!conn.roomCode || !conn.side) return;
        const room = rooms.get(conn.roomCode);
        if (!room || !room.guest) return;
        room.rematchReady.add(conn.side);
        const other = conn.side === 'home' ? room.guest : room.host;
        sendMsg(other.ws, { type: 'match:rematch_ready', from: conn.side });
        if (room.rematchReady.has('home') && room.rematchReady.has('away')) {
          startMatchLoop(room);
        }
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom(conn);
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
    });
  });
}
