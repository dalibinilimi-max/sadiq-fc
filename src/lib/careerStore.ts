import { type CareerProgress, type CupRound, type TransferPlayer } from '../game/types';

const CAREER_STORAGE_KEY = 'sadiq_fc_career_v1';

export interface ExtendedCareerProgress extends CareerProgress {
  transferCredit: number;
}

const DEFAULT_STARS: [string, string, string, string, string, string] = [
  'Usman',
  'Sani',
  'Bello',
  'Yusuf',
  'Ibrahim',
  'Sadiq',
];

export const DEFAULT_CAREER: ExtendedCareerProgress = {
  cupRound: 'R16',
  cupTitles: 0,
  divisionName: 'Amateur Division',
  lastDailyBonusDate: '',
  signedIds: [],
  activeSquadStars: [...DEFAULT_STARS],
  transferCredit: 0,
};

export function loadCareerProgress(): ExtendedCareerProgress {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAREER, activeSquadStars: [...DEFAULT_STARS] };
    const parsed = JSON.parse(raw) as Partial<ExtendedCareerProgress>;
    const stars = Array.isArray(parsed.activeSquadStars) && parsed.activeSquadStars.length === 6
      ? (parsed.activeSquadStars as [string, string, string, string, string, string])
      : ([...DEFAULT_STARS] as [string, string, string, string, string, string]);
    return {
      ...DEFAULT_CAREER,
      ...parsed,
      activeSquadStars: stars,
      signedIds: Array.isArray(parsed.signedIds) ? parsed.signedIds : [],
      transferCredit: Number(parsed.transferCredit ?? 0),
    };
  } catch {
    return { ...DEFAULT_CAREER, activeSquadStars: [...DEFAULT_STARS] };
  }
}

export function saveCareerProgress(next: ExtendedCareerProgress): void {
  try {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getCupOpponentForRound(round: CupRound): string {
  switch (round) {
    case 'R16':
      return 'kano-pillars';
    case 'QF':
      return 'al-ahly';
    case 'SF':
      return 'man-united';
    case 'FINAL':
      return 'real-madrid';
    case 'CHAMPION':
      return 'man-city';
  }
}

export function getCupRoundLabel(round: CupRound): string {
  switch (round) {
    case 'R16':
      return 'Round of 16';
    case 'QF':
      return 'Quarter-Final';
    case 'SF':
      return 'Semi-Final';
    case 'FINAL':
      return 'Grand Final';
    case 'CHAMPION':
      return 'Defend Title (R16)';
  }
}

export function advanceCupOnWin(prev: ExtendedCareerProgress): ExtendedCareerProgress {
  let nextRound: CupRound = 'R16';
  let nextTitles = prev.cupTitles;
  if (prev.cupRound === 'R16') nextRound = 'QF';
  else if (prev.cupRound === 'QF') nextRound = 'SF';
  else if (prev.cupRound === 'SF') nextRound = 'FINAL';
  else if (prev.cupRound === 'FINAL') {
    nextRound = 'CHAMPION';
    nextTitles += 1;
  } else {
    nextRound = 'QF';
  }

  const nextDivision =
    nextTitles >= 3
      ? 'Champions Division'
      : nextTitles >= 2
        ? 'Elite Division'
        : nextTitles >= 1
          ? 'Academy Division'
          : 'Amateur Division';

  return {
    ...prev,
    cupRound: nextRound,
    cupTitles: nextTitles,
    divisionName: nextDivision,
  };
}

export function assignStarToLineup(
  currentStars: [string, string, string, string, string, string],
  player: TransferPlayer
): [string, string, string, string, string, string] {
  const next: [string, string, string, string, string, string] = [...currentStars];
  if (player.slotRole === 'GK') {
    next[0] = player.name;
  } else if (player.slotRole === 'DEF') {
    if (next[1] === DEFAULT_STARS[1]) next[1] = player.name;
    else if (next[2] === DEFAULT_STARS[2]) next[2] = player.name;
    else {
      next[2] = next[1];
      next[1] = player.name;
    }
  } else if (player.slotRole === 'MID') {
    next[3] = player.name;
  } else {
    if (next[5] === DEFAULT_STARS[5]) next[5] = player.name;
    else if (next[4] === DEFAULT_STARS[4]) next[4] = player.name;
    else {
      next[4] = next[5];
      next[5] = player.name;
    }
  }
  return next;
}
