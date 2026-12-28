export type FormationId = '4-3-3' | '4-4-2' | '3-5-2';
export type DifficultyId = 'rookie' | 'pro' | 'legend';
export type MatchMode = 'ai' | 'online' | 'local';
export type TeamSide = 'home' | 'away';
export type MatchPhase = 'kickoff' | 'playing' | 'goal' | 'halftime' | 'fulltime';
export type AppTab = 'home' | 'lineup' | 'club' | 'transfers' | 'friends' | 'table';
export type ClubRegion = 'europe' | 'africa';
export type TacticMode = 'defensive' | 'balanced' | 'attacking';
export type CardTier = 'gold' | 'blue' | 'bronze';
export type CupRound = 'R16' | 'QF' | 'SF' | 'FINAL' | 'CHAMPION';

export interface KitPreset {
  id: string;
  name: string;
  primary: string;
  secondary: string;
}

export const KIT_PRESETS: KitPreset[] = [
  { id: 'navy-gold', name: 'Royal Navy', primary: '#0A1E3D', secondary: '#EAB308' },
  { id: 'madrid-white', name: 'White Gold', primary: '#F8FAFC', secondary: '#C9971A' },
  { id: 'nigeria-green', name: 'Green Eagles', primary: '#15803D', secondary: '#F8FAFC' },
  { id: 'crimson-red', name: 'Crimson Red', primary: '#B91C1C', secondary: '#FDE047' },
  { id: 'sky-blue', name: 'Sky City', primary: '#0284C7', secondary: '#F8FAFC' },
  { id: 'black-gold', name: 'Midnight Gold', primary: '#0F172A', secondary: '#FACC15' },
  { id: 'garnet-navy', name: 'Blaugrana', primary: '#7F1D1D', secondary: '#1E3A8A' },
  { id: 'amber-black', name: 'Golden Lion', primary: '#D97706', secondary: '#0F172A' },
];

export interface WorldClub {
  id: string;
  clubName: string;
  shortName: string;
  region: ClubRegion;
  league: string;
  kitPrimary: string;
  kitSecondary: string;
  shortsColor: string;
  formation: FormationId;
  atkStat: number;
  midStat: number;
  defStat: number;
  gkStat: number;
  ovr: number;
  stars: [string, string, string, string, string, string]; // GK, DEF1, DEF2, MID, FWD1, FWD2
}

export const WORLD_CLUBS: WorldClub[] = [
  {
    id: 'real-madrid',
    clubName: 'Real Madrid',
    shortName: 'RMA',
    region: 'europe',
    league: 'La Liga',
    kitPrimary: '#F8FAFC',
    kitSecondary: '#C9971A',
    shortsColor: '#E2E8F0',
    formation: '4-3-3',
    atkStat: 91,
    midStat: 89,
    defStat: 87,
    gkStat: 90,
    ovr: 89,
    stars: ['Courtois', 'Rudiger', 'Militao', 'Bellingham', 'Vinicius', 'Mbappe'],
  },
  {
    id: 'barcelona',
    clubName: 'FC Barcelona',
    shortName: 'BAR',
    region: 'europe',
    league: 'La Liga',
    kitPrimary: '#1D4ED8',
    kitSecondary: '#991B1B',
    shortsColor: '#1E3A8A',
    formation: '4-3-3',
    atkStat: 89,
    midStat: 90,
    defStat: 85,
    gkStat: 86,
    ovr: 88,
    stars: ['Ter Stegen', 'Araujo', 'Kounde', 'Pedri', 'Yamal', 'Lewandowski'],
  },
  {
    id: 'man-city',
    clubName: 'Man City',
    shortName: 'MCI',
    region: 'europe',
    league: 'Premier League',
    kitPrimary: '#38BDF8',
    kitSecondary: '#F8FAFC',
    shortsColor: '#FFFFFF',
    formation: '3-5-2',
    atkStat: 90,
    midStat: 91,
    defStat: 87,
    gkStat: 87,
    ovr: 89,
    stars: ['Ederson', 'Dias', 'Gvardiol', 'Rodri', 'Foden', 'Haaland'],
  },
  {
    id: 'liverpool',
    clubName: 'Liverpool',
    shortName: 'LIV',
    region: 'europe',
    league: 'Premier League',
    kitPrimary: '#DC2626',
    kitSecondary: '#F8FAFC',
    shortsColor: '#991B1B',
    formation: '4-3-3',
    atkStat: 88,
    midStat: 86,
    defStat: 86,
    gkStat: 89,
    ovr: 87,
    stars: ['Alisson', 'Van Dijk', 'Konate', 'Mac Allister', 'Salah', 'Diaz'],
  },
  {
    id: 'arsenal',
    clubName: 'Arsenal',
    shortName: 'ARS',
    region: 'europe',
    league: 'Premier League',
    kitPrimary: '#B91C1C',
    kitSecondary: '#F8FAFC',
    shortsColor: '#F8FAFC',
    formation: '4-3-3',
    atkStat: 86,
    midStat: 87,
    defStat: 88,
    gkStat: 85,
    ovr: 87,
    stars: ['Raya', 'Saliba', 'Gabriel', 'Odegaard', 'Saka', 'Martinelli'],
  },
  {
    id: 'man-united',
    clubName: 'Man United',
    shortName: 'MUN',
    region: 'europe',
    league: 'Premier League',
    kitPrimary: '#991B1B',
    kitSecondary: '#FACC15',
    shortsColor: '#0F172A',
    formation: '4-4-2',
    atkStat: 83,
    midStat: 84,
    defStat: 82,
    gkStat: 82,
    ovr: 83,
    stars: ['Onana', 'Martinez', 'De Ligt', 'Fernandes', 'Mainoo', 'Rashford'],
  },
  {
    id: 'chelsea',
    clubName: 'Chelsea',
    shortName: 'CHE',
    region: 'europe',
    league: 'Premier League',
    kitPrimary: '#1D4ED8',
    kitSecondary: '#F8FAFC',
    shortsColor: '#1E40AF',
    formation: '4-4-2',
    atkStat: 85,
    midStat: 85,
    defStat: 82,
    gkStat: 82,
    ovr: 84,
    stars: ['Sanchez', 'Colwill', 'James', 'Enzo', 'Palmer', 'Jackson'],
  },
  {
    id: 'bayern',
    clubName: 'Bayern Munich',
    shortName: 'BAY',
    region: 'europe',
    league: 'Bundesliga',
    kitPrimary: '#B91C1C',
    kitSecondary: '#0F172A',
    shortsColor: '#991B1B',
    formation: '4-3-3',
    atkStat: 89,
    midStat: 87,
    defStat: 85,
    gkStat: 86,
    ovr: 87,
    stars: ['Neuer', 'Upamecano', 'Kim', 'Kimmich', 'Musiala', 'Kane'],
  },
  {
    id: 'psg',
    clubName: 'Paris SG',
    shortName: 'PSG',
    region: 'europe',
    league: 'Ligue 1',
    kitPrimary: '#0A1E3D',
    kitSecondary: '#DC2626',
    shortsColor: '#0F172A',
    formation: '4-3-3',
    atkStat: 87,
    midStat: 86,
    defStat: 84,
    gkStat: 88,
    ovr: 86,
    stars: ['Donnarumma', 'Marquinhos', 'Hakimi', 'Vitinha', 'Dembele', 'Barcola'],
  },
  {
    id: 'inter',
    clubName: 'Inter Milan',
    shortName: 'INT',
    region: 'europe',
    league: 'Serie A',
    kitPrimary: '#1E3A8A',
    kitSecondary: '#020617',
    shortsColor: '#0F172A',
    formation: '3-5-2',
    atkStat: 86,
    midStat: 86,
    defStat: 86,
    gkStat: 84,
    ovr: 86,
    stars: ['Sommer', 'Bastoni', 'Acerbi', 'Barella', 'Thuram', 'Lautaro'],
  },
  {
    id: 'ac-milan',
    clubName: 'AC Milan',
    shortName: 'MIL',
    region: 'europe',
    league: 'Serie A',
    kitPrimary: '#991B1B',
    kitSecondary: '#0F172A',
    shortsColor: '#0F172A',
    formation: '4-4-2',
    atkStat: 84,
    midStat: 82,
    defStat: 82,
    gkStat: 86,
    ovr: 84,
    stars: ['Maignan', 'Tomori', 'Theo', 'Reijnders', 'Pulisic', 'Leao'],
  },
  {
    id: 'juventus',
    clubName: 'Juventus',
    shortName: 'JUV',
    region: 'europe',
    league: 'Serie A',
    kitPrimary: '#F8FAFC',
    kitSecondary: '#0F172A',
    shortsColor: '#0F172A',
    formation: '4-4-2',
    atkStat: 83,
    midStat: 83,
    defStat: 85,
    gkStat: 83,
    ovr: 84,
    stars: ['Di Gregorio', 'Bremer', 'Gatti', 'Koopmeiners', 'Yildiz', 'Vlahovic'],
  },
  {
    id: 'nigeria',
    clubName: 'Nigeria Eagles',
    shortName: 'NGA',
    region: 'africa',
    league: 'Africa Cup',
    kitPrimary: '#15803D',
    kitSecondary: '#F8FAFC',
    shortsColor: '#166534',
    formation: '4-3-3',
    atkStat: 88,
    midStat: 81,
    defStat: 80,
    gkStat: 80,
    ovr: 82,
    stars: ['Nwabali', 'Troost-Ekong', 'Bassey', 'Ndidi', 'Lookman', 'Osimhen'],
  },
  {
    id: 'enyimba',
    clubName: 'Enyimba FC',
    shortName: 'ENY',
    region: 'africa',
    league: 'NPFL',
    kitPrimary: '#0369A1',
    kitSecondary: '#F8FAFC',
    shortsColor: '#0C4A6E',
    formation: '4-4-2',
    atkStat: 78,
    midStat: 77,
    defStat: 77,
    gkStat: 77,
    ovr: 77,
    stars: ['Ojo', 'Akanni', 'Sadiq', 'Mbaoma', 'Obioma', 'Chijioke'],
  },
  {
    id: 'kano-pillars',
    clubName: 'Kano Pillars',
    shortName: 'KAN',
    region: 'africa',
    league: 'NPFL',
    kitPrimary: '#EAB308',
    kitSecondary: '#15803D',
    shortsColor: '#15803D',
    formation: '4-4-2',
    atkStat: 79,
    midStat: 76,
    defStat: 75,
    gkStat: 76,
    ovr: 77,
    stars: ['Idris', 'Musa', 'Ali', 'Rabiu', 'Gambo', 'Ahmed'],
  },
  {
    id: 'remo-stars',
    clubName: 'Remo Stars',
    shortName: 'REM',
    region: 'africa',
    league: 'NPFL',
    kitPrimary: '#0284C7',
    kitSecondary: '#0A1E3D',
    shortsColor: '#0A1E3D',
    formation: '4-3-3',
    atkStat: 77,
    midStat: 77,
    defStat: 76,
    gkStat: 75,
    ovr: 76,
    stars: ['Bankole', 'Nduka', 'Sikiru', 'Olamilekan', 'Ismail', 'Haruna'],
  },
  {
    id: 'al-ahly',
    clubName: 'Al Ahly',
    shortName: 'AHL',
    region: 'africa',
    league: 'CAF Champions',
    kitPrimary: '#B91C1C',
    kitSecondary: '#FACC15',
    shortsColor: '#F8FAFC',
    formation: '4-3-3',
    atkStat: 82,
    midStat: 81,
    defStat: 81,
    gkStat: 83,
    ovr: 82,
    stars: ['El Shenawy', 'Ibrahim', 'Rabia', 'Emam', 'El Shahat', 'Abou Ali'],
  },
  {
    id: 'sadiq-fc',
    clubName: 'Sadiq FC',
    shortName: 'SFC',
    region: 'africa',
    league: 'Champions',
    kitPrimary: '#0A1E3D',
    kitSecondary: '#EAB308',
    shortsColor: '#0F172A',
    formation: '4-3-3',
    atkStat: 81,
    midStat: 79,
    defStat: 78,
    gkStat: 79,
    ovr: 79,
    stars: ['Usman', 'Sani', 'Bello', 'Yusuf', 'Ibrahim', 'Sadiq'],
  },
];

export const AI_OPPONENTS = [
  {
    difficulty: 'rookie' as DifficultyId,
    clubName: 'Kano Pillars',
    shortName: 'KAN',
    kitPrimary: '#EAB308',
    kitSecondary: '#15803D',
    formation: '4-4-2' as FormationId,
    atkStat: 71,
    midStat: 70,
    defStat: 69,
    gkStat: 70,
    ovr: 70,
  },
  {
    difficulty: 'pro' as DifficultyId,
    clubName: 'Nigeria Eagles',
    shortName: 'NGA',
    kitPrimary: '#15803D',
    kitSecondary: '#F8FAFC',
    formation: '4-3-3' as FormationId,
    atkStat: 82,
    midStat: 80,
    defStat: 79,
    gkStat: 79,
    ovr: 80,
  },
  {
    difficulty: 'legend' as DifficultyId,
    clubName: 'Real Madrid',
    shortName: 'RMA',
    kitPrimary: '#F8FAFC',
    kitSecondary: '#C9971A',
    formation: '4-3-3' as FormationId,
    atkStat: 90,
    midStat: 89,
    defStat: 87,
    gkStat: 89,
    ovr: 89,
  },
];

export interface ClubProfile {
  uid: string;
  visibility: 'public';
  clubName: string;
  shortName: string;
  managerName: string;
  kitPrimary: string;
  kitSecondary: string;
  formation: FormationId;
  atkStat: number;
  midStat: number;
  defStat: number;
  gkStat: number;
  ovr: number;
  coins: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  trophies: number;
  points: number;
  createdAtMs?: number;
}

export interface ClubLite {
  uid: string;
  clubName: string;
  shortName: string;
  managerName: string;
  kitPrimary: string;
  kitSecondary: string;
  formation: FormationId;
  atkStat: number;
  midStat: number;
  defStat: number;
  gkStat: number;
  ovr: number;
  stars?: string[];
}

export function worldClubToLite(w: WorldClub): ClubLite {
  return {
    uid: `world-${w.id}`,
    clubName: w.clubName,
    shortName: w.shortName,
    managerName: w.league,
    kitPrimary: w.kitPrimary,
    kitSecondary: w.kitSecondary,
    formation: w.formation,
    atkStat: w.atkStat,
    midStat: w.midStat,
    defStat: w.defStat,
    gkStat: w.gkStat,
    ovr: w.ovr,
    stars: [...w.stars],
  };
}

export interface TransferPlayer {
  id: string;
  name: string;
  pos: string;
  slotRole: 'GK' | 'DEF' | 'MID' | 'FWD';
  ovr: number;
  pace: number;
  sho: number;
  pas: number;
  def: number;
  price: number;
  nationality: string;
  tier: CardTier;
}

export const TRANSFER_MARKET: TransferPlayer[] = [
  { id: 'mbappe', name: 'Mbappe', pos: 'CF', slotRole: 'FWD', ovr: 91, pace: 97, sho: 90, pas: 82, def: 42, price: 420, nationality: 'FRA', tier: 'gold' },
  { id: 'haaland', name: 'Haaland', pos: 'CF', slotRole: 'FWD', ovr: 91, pace: 89, sho: 94, pas: 74, def: 48, price: 410, nationality: 'NOR', tier: 'gold' },
  { id: 'vinicius', name: 'Vinicius', pos: 'LW', slotRole: 'FWD', ovr: 90, pace: 95, sho: 86, pas: 84, def: 38, price: 390, nationality: 'BRA', tier: 'gold' },
  { id: 'osimhen', name: 'Osimhen', pos: 'CF', slotRole: 'FWD', ovr: 88, pace: 91, sho: 88, pas: 74, def: 46, price: 320, nationality: 'NGA', tier: 'gold' },
  { id: 'salah', name: 'Salah', pos: 'RW', slotRole: 'FWD', ovr: 89, pace: 89, sho: 89, pas: 86, def: 46, price: 360, nationality: 'EGY', tier: 'gold' },
  { id: 'yamal', name: 'Yamal', pos: 'RW', slotRole: 'FWD', ovr: 86, pace: 88, sho: 82, pas: 86, def: 40, price: 270, nationality: 'ESP', tier: 'gold' },
  { id: 'lookman', name: 'Lookman', pos: 'LW', slotRole: 'FWD', ovr: 84, pace: 89, sho: 83, pas: 80, def: 44, price: 220, nationality: 'NGA', tier: 'gold' },
  { id: 'bellingham', name: 'Bellingham', pos: 'AM', slotRole: 'MID', ovr: 89, pace: 83, sho: 87, pas: 86, def: 78, price: 370, nationality: 'ENG', tier: 'gold' },
  { id: 'rodri', name: 'Rodri', pos: 'DM', slotRole: 'MID', ovr: 90, pace: 74, sho: 82, pas: 90, def: 88, price: 380, nationality: 'ESP', tier: 'gold' },
  { id: 'pedri', name: 'Pedri', pos: 'CM', slotRole: 'MID', ovr: 86, pace: 80, sho: 76, pas: 89, def: 72, price: 280, nationality: 'ESP', tier: 'gold' },
  { id: 'palmer', name: 'Palmer', pos: 'AM', slotRole: 'MID', ovr: 85, pace: 82, sho: 85, pas: 86, def: 52, price: 250, nationality: 'ENG', tier: 'gold' },
  { id: 'ndidi', name: 'Ndidi', pos: 'DM', slotRole: 'MID', ovr: 79, pace: 76, sho: 68, pas: 78, def: 83, price: 140, nationality: 'NGA', tier: 'blue' },
  { id: 'vandijk', name: 'Van Dijk', pos: 'CB', slotRole: 'DEF', ovr: 89, pace: 80, sho: 64, pas: 78, def: 91, price: 350, nationality: 'NED', tier: 'gold' },
  { id: 'saliba', name: 'Saliba', pos: 'CB', slotRole: 'DEF', ovr: 87, pace: 83, sho: 56, pas: 77, def: 89, price: 300, nationality: 'FRA', tier: 'gold' },
  { id: 'rudiger', name: 'Rudiger', pos: 'CB', slotRole: 'DEF', ovr: 86, pace: 82, sho: 60, pas: 74, def: 88, price: 275, nationality: 'GER', tier: 'gold' },
  { id: 'bassey', name: 'Bassey', pos: 'CB', slotRole: 'DEF', ovr: 78, pace: 81, sho: 54, pas: 72, def: 80, price: 120, nationality: 'NGA', tier: 'blue' },
  { id: 'courtois', name: 'Courtois', pos: 'GK', slotRole: 'GK', ovr: 90, pace: 64, sho: 58, pas: 78, def: 91, price: 340, nationality: 'BEL', tier: 'gold' },
  { id: 'nwabali', name: 'Nwabali', pos: 'GK', slotRole: 'GK', ovr: 79, pace: 66, sho: 54, pas: 74, def: 81, price: 130, nationality: 'NGA', tier: 'blue' },
];

export interface CareerProgress {
  cupRound: CupRound;
  cupTitles: number;
  divisionName: string;
  lastDailyBonusDate: string;
  signedIds: string[];
  activeSquadStars: [string, string, string, string, string, string];
}

export interface MatchHistoryRecord {
  id: string;
  ownerId: string;
  mode: MatchMode;
  opponentName: string;
  goalsFor: number;
  goalsAgainst: number;
  result: 'W' | 'D' | 'L';
  coinsEarned: number;
  createdAtMs: number;
}

export interface PlayerInput {
  moveX: number; // -1..1
  moveY: number; // -1..1
  sprint: boolean;
  pass: boolean; // DLS B: Low Pass / Pressure
  loft?: boolean; // DLS C: Lofted Pass / Switch Player
  shoot: boolean; // DLS A: Hard Kick / Slide Tackle
  switchPlayer: boolean;
  shotPower?: number;
  tactic?: TacticMode;
}

export const EMPTY_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  pass: false,
  loft: false,
  shoot: false,
  switchPlayer: false,
  tactic: 'balanced',
};

export interface PlayerEntity {
  id: number;
  team: TeamSide;
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
  number: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  stamina: number;
  angle: number;
  tackleTimer: number;
  tackleCooldown: number;
  stunTimer: number;
  chargeTime: number;
  hasBall: boolean;
  isControlled: boolean;
  statSpeed: number;
  statShot: number;
  statPass: number;
  statDef: number;
  statGk: number;
}

export interface BallEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  ownerId: number | null;
  lastTouchTeam: TeamSide;
  pickupCooldown: number;
}

export type GameEventType =
  | 'kickoff'
  | 'pass'
  | 'shot'
  | 'save'
  | 'goal'
  | 'post'
  | 'tackle'
  | 'halftime'
  | 'fulltime';

export interface MatchSnapshot {
  phase: MatchPhase;
  phaseTimer: number;
  clockSec: number;
  homeScore: number;
  awayScore: number;
  scorerTeam: TeamSide | null;
  scorerNumber: number | null;
  half: 1 | 2;
  homeClub: ClubLite;
  awayClub: ClubLite;
  homeControlledId: number;
  awayControlledId: number;
  players: PlayerEntity[];
  ball: BallEntity;
  events: GameEventType[];
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeShots: number;
  awayShots: number;
  homeSaves: number;
  awaySaves: number;
  homeTactic?: TacticMode;
  awayTactic?: TacticMode;
}

export const PITCH = {
  WIDTH: 1000,
  HEIGHT: 620,
  GOAL_Y_TOP: 224,
  GOAL_Y_BOTTOM: 396,
  GOAL_DEPTH: 38,
  PENALTY_W: 150,
  PENALTY_H: 300,
  SIX_W: 54,
  SIX_H: 154,
  CENTER_RADIUS: 78,
  PLAYER_RADIUS: 19, // Larger, bolder physical presence!
  BALL_RADIUS: 8.5,
  MATCH_DURATION_SEC: 90,
} as const;

export const FORMATIONS: Record<FormationId, Array<{ role: 'GK' | 'DEF' | 'MID' | 'FWD'; number: number; hx: number; hy: number }>> = {
  '4-3-3': [
    { role: 'GK', number: 1, hx: 0.055, hy: 0.5 },
    { role: 'DEF', number: 4, hx: 0.22, hy: 0.31 },
    { role: 'DEF', number: 5, hx: 0.22, hy: 0.69 },
    { role: 'MID', number: 8, hx: 0.44, hy: 0.5 },
    { role: 'FWD', number: 7, hx: 0.66, hy: 0.25 },
    { role: 'FWD', number: 9, hx: 0.72, hy: 0.75 },
  ],
  '4-4-2': [
    { role: 'GK', number: 1, hx: 0.055, hy: 0.5 },
    { role: 'DEF', number: 4, hx: 0.22, hy: 0.32 },
    { role: 'DEF', number: 5, hx: 0.22, hy: 0.68 },
    { role: 'MID', number: 6, hx: 0.45, hy: 0.26 },
    { role: 'MID', number: 8, hx: 0.45, hy: 0.74 },
    { role: 'FWD', number: 9, hx: 0.7, hy: 0.5 },
  ],
  '3-5-2': [
    { role: 'GK', number: 1, hx: 0.055, hy: 0.5 },
    { role: 'DEF', number: 5, hx: 0.21, hy: 0.5 },
    { role: 'MID', number: 6, hx: 0.39, hy: 0.24 },
    { role: 'MID', number: 8, hx: 0.39, hy: 0.76 },
    { role: 'FWD', number: 10, hx: 0.63, hy: 0.36 },
    { role: 'FWD', number: 9, hx: 0.68, hy: 0.66 },
  ],
};

export interface RoomPlayerInfo {
  side: TeamSide;
  club: ClubLite;
  connected: boolean;
}

export type ServerWsMessage =
  | { type: 'room:created'; code: string; side: TeamSide; players: RoomPlayerInfo[] }
  | { type: 'room:joined'; code: string; side: TeamSide; players: RoomPlayerInfo[] }
  | { type: 'room:update'; code: string; players: RoomPlayerInfo[]; status: 'waiting' | 'ready' | 'playing' | 'ended' }
  | { type: 'match:start'; snapshot: MatchSnapshot }
  | { type: 'match:state'; snapshot: MatchSnapshot }
  | { type: 'match:rematch_ready'; from: TeamSide }
  | { type: 'room:error'; message: string }
  | { type: 'room:opponent_left' };

export type ClientWsMessage =
  | { type: 'room:create'; club: ClubLite }
  | { type: 'room:join'; code: string; club: ClubLite }
  | { type: 'match:begin' }
  | { type: 'match:input'; input: PlayerInput }
  | { type: 'match:rematch' }
  | { type: 'room:leave' };

export function computeOvr(atk: number, mid: number, def: number, gk: number): number {
  return Math.round((atk + mid + def + gk) / 4);
}
