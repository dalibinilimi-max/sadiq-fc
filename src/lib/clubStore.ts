import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  type ClubLite,
  type ClubProfile,
  computeOvr,
  type FormationId,
  type MatchHistoryRecord,
  type MatchMode,
} from '../game/types';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeDefaultShort(name: string): string {
  const clean = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length >= 3) return clean.slice(0, 3);
  return (clean + 'FC').slice(0, 3);
}

export function clubToLite(club: ClubProfile): ClubLite {
  return {
    uid: club.uid,
    clubName: club.clubName,
    shortName: club.shortName,
    managerName: club.managerName,
    kitPrimary: club.kitPrimary,
    kitSecondary: club.kitSecondary,
    formation: club.formation,
    atkStat: club.atkStat,
    midStat: club.midStat,
    defStat: club.defStat,
    gkStat: club.gkStat,
    ovr: club.ovr,
  };
}

export async function ensureClubProfile(user: User): Promise<ClubProfile> {
  const ref = doc(db, 'clubs', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        visibility: 'public',
        clubName: String(d.clubName || 'Sadiq FC'),
        shortName: String(d.shortName || 'SFC'),
        managerName: String(d.managerName || user.displayName || 'Manager'),
        kitPrimary: String(d.kitPrimary || '#0A1E3D'),
        kitSecondary: String(d.kitSecondary || '#EAB308'),
        formation: (d.formation === '4-3-3' || d.formation === '3-5-2' ? d.formation : '4-4-2') as FormationId,
        atkStat: Number(d.atkStat ?? 74),
        midStat: Number(d.midStat ?? 73),
        defStat: Number(d.defStat ?? 72),
        gkStat: Number(d.gkStat ?? 73),
        ovr: Number(d.ovr ?? 73),
        coins: Number(d.coins ?? 300),
        wins: Number(d.wins ?? 0),
        draws: Number(d.draws ?? 0),
        losses: Number(d.losses ?? 0),
        goalsFor: Number(d.goalsFor ?? 0),
        goalsAgainst: Number(d.goalsAgainst ?? 0),
        trophies: Number(d.trophies ?? 0),
        points: Number(d.points ?? 0),
      };
    }

    const firstName = (user.displayName || user.email?.split('@')[0] || 'Player').split(' ')[0];
    const clubName = `${firstName.slice(0, 20)} FC`.slice(0, 28);
    const shortName = makeDefaultShort(firstName);
    const atk = 74;
    const mid = 73;
    const def = 72;
    const gk = 73;
    const ovr = computeOvr(atk, mid, def, gk);

    const payload = {
      uid: user.uid,
      visibility: 'public' as const,
      clubName,
      shortName,
      managerName: (user.displayName || firstName).slice(0, 40),
      kitPrimary: '#0A1E3D',
      kitSecondary: '#EAB308',
      formation: '4-3-3' as FormationId,
      atkStat: atk,
      midStat: mid,
      defStat: def,
      gkStat: gk,
      ovr,
      coins: 300,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      trophies: 0,
      points: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: user.uid,
      visibility: 'public',
      clubName,
      shortName,
      managerName: payload.managerName,
      kitPrimary: payload.kitPrimary,
      kitSecondary: payload.kitSecondary,
      formation: payload.formation,
      atkStat: atk,
      midStat: mid,
      defStat: def,
      gkStat: gk,
      ovr,
      coins: 300,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      trophies: 0,
      points: 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clubs/${user.uid}`);
  }
}

export async function updateClubIdentity(
  uid: string,
  updates: {
    clubName: string;
    shortName: string;
    managerName: string;
    kitPrimary: string;
    kitSecondary: string;
    formation: FormationId;
  }
) {
  const clubName = updates.clubName.trim().slice(0, 28);
  const shortName = updates.shortName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SFC';
  const managerName = updates.managerName.trim().slice(0, 40) || 'Manager';
  if (clubName.length < 2) throw new Error('Club name must be at least 2 characters.');
  try {
    await updateDoc(doc(db, 'clubs', uid), {
      clubName,
      shortName,
      managerName,
      kitPrimary: updates.kitPrimary,
      kitSecondary: updates.kitSecondary,
      formation: updates.formation,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${uid}`);
  }
}

export function getUpgradeCost(currentStat: number): number {
  return 60 + Math.max(0, currentStat - 70) * 18;
}

export async function upgradeClubStat(
  club: ClubProfile,
  statKey: 'atkStat' | 'midStat' | 'defStat' | 'gkStat'
): Promise<ClubProfile> {
  const current = club[statKey];
  if (current >= 99) throw new Error('Stat already maxed at 99.');
  const cost = getUpgradeCost(current);
  if (club.coins < cost) throw new Error(`Need ${cost} coins to upgrade.`);

  const next = {
    atkStat: club.atkStat,
    midStat: club.midStat,
    defStat: club.defStat,
    gkStat: club.gkStat,
  };
  next[statKey] = Math.min(99, current + 1);
  const nextOvr = computeOvr(next.atkStat, next.midStat, next.defStat, next.gkStat);
  const nextCoins = club.coins - cost;

  try {
    await updateDoc(doc(db, 'clubs', club.uid), {
      atkStat: next.atkStat,
      midStat: next.midStat,
      defStat: next.defStat,
      gkStat: next.gkStat,
      ovr: nextOvr,
      coins: nextCoins,
      updatedAt: serverTimestamp(),
    });
    return { ...club, ...next, ovr: nextOvr, coins: nextCoins };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${club.uid}`);
  }
}

export async function signTransferPlayerInFirestore(
  club: ClubProfile,
  slotRole: 'GK' | 'DEF' | 'MID' | 'FWD',
  cost: number
): Promise<ClubProfile> {
  if (club.coins < cost) throw new Error(`Need ${cost} coins to sign this player.`);
  const statKey =
    slotRole === 'GK'
      ? 'gkStat'
      : slotRole === 'DEF'
        ? 'defStat'
        : slotRole === 'MID'
          ? 'midStat'
          : 'atkStat';

  const next = {
    atkStat: club.atkStat,
    midStat: club.midStat,
    defStat: club.defStat,
    gkStat: club.gkStat,
  };
  next[statKey] = Math.min(99, next[statKey] + 2);
  const nextOvr = computeOvr(next.atkStat, next.midStat, next.defStat, next.gkStat);
  const nextCoins = Math.max(0, club.coins - cost);

  try {
    await updateDoc(doc(db, 'clubs', club.uid), {
      atkStat: next.atkStat,
      midStat: next.midStat,
      defStat: next.defStat,
      gkStat: next.gkStat,
      ovr: nextOvr,
      coins: nextCoins,
      updatedAt: serverTimestamp(),
    });
    return { ...club, ...next, ovr: nextOvr, coins: nextCoins };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${club.uid}`);
  }
}

export async function recordMatchResult(
  club: ClubProfile,
  params: {
    mode: MatchMode;
    opponentName: string;
    goalsFor: number;
    goalsAgainst: number;
  }
): Promise<{ updatedClub: ClubProfile; coinsEarned: number; result: 'W' | 'D' | 'L' }> {
  const gf = Math.max(0, Math.min(99, Math.round(params.goalsFor)));
  const ga = Math.max(0, Math.min(99, Math.round(params.goalsAgainst)));
  const result: 'W' | 'D' | 'L' = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
  const baseCoins = result === 'W' ? 120 : result === 'D' ? 60 : 30;
  const goalBonus = gf * 12;
  const onlineBonus = params.mode === 'online' ? 40 : 0;
  const coinsEarned = Math.min(500, baseCoins + goalBonus + onlineBonus);

  const nextWins = club.wins + (result === 'W' ? 1 : 0);
  const nextDraws = club.draws + (result === 'D' ? 1 : 0);
  const nextLosses = club.losses + (result === 'L' ? 1 : 0);
  const nextGf = club.goalsFor + gf;
  const nextGa = club.goalsAgainst + ga;
  const nextPoints = club.points + (result === 'W' ? 3 : result === 'D' ? 1 : 0);
  const nextTrophies = club.trophies + (result === 'W' && params.mode === 'online' ? 1 : 0);
  const nextCoins = club.coins + coinsEarned;

  try {
    await updateDoc(doc(db, 'clubs', club.uid), {
      wins: nextWins,
      draws: nextDraws,
      losses: nextLosses,
      goalsFor: nextGf,
      goalsAgainst: nextGa,
      points: nextPoints,
      trophies: nextTrophies,
      coins: nextCoins,
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'clubs', club.uid, 'matches'), {
      ownerId: club.uid,
      mode: params.mode,
      opponentName: params.opponentName.slice(0, 40),
      goalsFor: gf,
      goalsAgainst: ga,
      result,
      coinsEarned,
      createdAt: serverTimestamp(),
    });

    return {
      updatedClub: {
        ...club,
        wins: nextWins,
        draws: nextDraws,
        losses: nextLosses,
        goalsFor: nextGf,
        goalsAgainst: nextGa,
        points: nextPoints,
        trophies: nextTrophies,
        coins: nextCoins,
      },
      coinsEarned,
      result,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clubs/${club.uid}/matches`);
  }
}

export async function fetchLeaderboard(): Promise<ClubProfile[]> {
  try {
    const q = query(
      collection(db, 'clubs'),
      where('visibility', '==', 'public'),
      limit(40)
    );
    const snap = await getDocs(q);
    const list: ClubProfile[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid),
        visibility: 'public',
        clubName: String(d.clubName || 'Club'),
        shortName: String(d.shortName || 'CFC'),
        managerName: String(d.managerName || 'Manager'),
        kitPrimary: String(d.kitPrimary || '#0A1E3D'),
        kitSecondary: String(d.kitSecondary || '#EAB308'),
        formation: (d.formation === '4-3-3' || d.formation === '3-5-2' ? d.formation : '4-4-2') as FormationId,
        atkStat: Number(d.atkStat ?? 72),
        midStat: Number(d.midStat ?? 72),
        defStat: Number(d.defStat ?? 72),
        gkStat: Number(d.gkStat ?? 72),
        ovr: Number(d.ovr ?? 72),
        coins: Number(d.coins ?? 0),
        wins: Number(d.wins ?? 0),
        draws: Number(d.draws ?? 0),
        losses: Number(d.losses ?? 0),
        goalsFor: Number(d.goalsFor ?? 0),
        goalsAgainst: Number(d.goalsAgainst ?? 0),
        trophies: Number(d.trophies ?? 0),
        points: Number(d.points ?? 0),
      };
    });
    list.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const gdA = a.goalsFor - a.goalsAgainst;
      const gdB = b.goalsFor - b.goalsAgainst;
      if (gdB !== gdA) return gdB - gdA;
      return b.goalsFor - a.goalsFor;
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clubs');
  }
}

export async function fetchMatchHistory(uid: string): Promise<MatchHistoryRecord[]> {
  try {
    const q = query(
      collection(db, 'clubs', uid, 'matches'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId),
        mode: (d.mode === 'online' || d.mode === 'local' ? d.mode : 'ai') as MatchMode,
        opponentName: String(d.opponentName || 'Opponent'),
        goalsFor: Number(d.goalsFor ?? 0),
        goalsAgainst: Number(d.goalsAgainst ?? 0),
        result: (d.result === 'W' || d.result === 'L' ? d.result : 'D') as 'W' | 'D' | 'L',
        coinsEarned: Number(d.coinsEarned ?? 0),
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `clubs/${uid}/matches`);
  }
}
