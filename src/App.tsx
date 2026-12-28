import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowRightLeft,
  Coins,
  Gift,
  Home,
  LogOut,
  Play,
  Shield,
  Star,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { ClubFixtureSection, resolveClubLite } from './components/ClubFixtureSection';
import { ClubView } from './components/ClubView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsView } from './components/FriendsView';
import { LeaderboardView } from './components/LeaderboardView';
import { LineupView } from './components/LineupView';
import { MatchView } from './components/MatchView';
import { TransfersView } from './components/TransfersView';
import { gameAudio } from './game/audio';
import {
  type AppTab,
  type ClubLite,
  type ClubProfile,
  type CupRound,
  type DifficultyId,
  type MatchMode,
  type MatchSnapshot,
  type TeamSide,
  TRANSFER_MARKET,
} from './game/types';
import {
  advanceCupOnWin,
  type ExtendedCareerProgress,
  getCupOpponentForRound,
  getCupRoundLabel,
  getTodayDateKey,
  loadCareerProgress,
  saveCareerProgress,
} from './lib/careerStore';
import { ensureClubProfile, recordMatchResult } from './lib/clubStore';
import { auth, googleProvider } from './lib/firebase';

const GUEST_STORAGE_KEY = 'sadiq_fc_guest_club_v1';

const DEFAULT_GUEST_CLUB: ClubProfile = {
  uid: 'guest-local',
  visibility: 'public',
  clubName: 'Sadiq FC',
  shortName: 'SFC',
  managerName: 'Coach',
  kitPrimary: '#0A1E3D',
  kitSecondary: '#EAB308',
  formation: '4-3-3',
  atkStat: 75,
  midStat: 74,
  defStat: 73,
  gkStat: 74,
  ovr: 74,
  coins: 300,
  wins: 0,
  draws: 0,
  losses: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  trophies: 0,
  points: 0,
};

function loadGuestClub(): ClubProfile {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return DEFAULT_GUEST_CLUB;
    const parsed = JSON.parse(raw) as Partial<ClubProfile>;
    return { ...DEFAULT_GUEST_CLUB, ...parsed, uid: 'guest-local', visibility: 'public' };
  } catch {
    return DEFAULT_GUEST_CLUB;
  }
}

interface ActiveMatch {
  mode: MatchMode;
  homeClub: ClubLite;
  awayClub: ClubLite;
  difficulty: DifficultyId;
  mySide: TeamSide;
  isCupMatch?: boolean;
  initialSnapshot?: MatchSnapshot | null;
}

const CUP_STAGES: CupRound[] = ['R16', 'QF', 'SF', 'FINAL'];

function SadiqFcApp() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [club, setClub] = useState<ClubProfile>(() => loadGuestClub());
  const [career, setCareer] = useState<ExtendedCareerProgress>(() => loadCareerProgress());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [cupMatchMode, setCupMatchMode] = useState<boolean>(false);
  const [difficulty, setDifficulty] = useState<DifficultyId>('pro');
  const [selectedHomeId, setSelectedHomeId] = useState<string>('my-club');
  const [selectedAwayId, setSelectedAwayId] = useState<string>('real-madrid');
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [signInBusy, setSignInBusy] = useState(false);
  const [initialJoinCode, setInitialJoinCode] = useState<string>('');
  const wsRef = useRef<WebSocket | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Support shareable invite URL (?room=FCXXXX)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setInitialJoinCode(code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
      setActiveTab('friends');
    }
  }, []);

  // Gmail / Google Sign-In state sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (user) {
        try {
          const loaded = await ensureClubProfile(user);
          setClub(loaded);
        } catch {
          showToast('Could not load club profile.');
        }
      } else {
        setClub(loadGuestClub());
      }
      setAuthReady(true);
    });
    return unsub;
  }, [showToast]);

  const handleClubUpdated = useCallback(
    (next: ClubProfile) => {
      setClub(next);
      if (!fbUser) {
        try {
          localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [fbUser]
  );

  const handleCareerUpdated = useCallback((next: ExtendedCareerProgress) => {
    setCareer(next);
    saveCareerProgress(next);
  }, []);

  const handleSignIn = async () => {
    gameAudio.playClick();
    setSignInBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch {
      showToast('Sign-in canceled or failed.');
    } finally {
      setSignInBusy(false);
    }
  };

  const handleSignOut = async () => {
    gameAudio.playClick();
    await signOut(auth);
    showToast('Signed out');
  };

  const openCupLineup = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    setCupMatchMode(true);
    setSelectedHomeId('my-club');
    setSelectedAwayId(getCupOpponentForRound(career.cupRound));
    setActiveTab('lineup');
  };

  const openExhibitionLineup = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    setCupMatchMode(false);
    setActiveTab('lineup');
  };

  const launchAiMatchFromLineup = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    const hId = cupMatchMode ? 'my-club' : selectedHomeId;
    const aId = cupMatchMode ? getCupOpponentForRound(career.cupRound) : selectedAwayId;
    const homeLite = resolveClubLite(hId, club, career.activeSquadStars);
    const awayLite = resolveClubLite(aId, club, career.activeSquadStars);
    setActiveMatch({
      mode: 'ai',
      homeClub: homeLite,
      awayClub: awayLite,
      difficulty: cupMatchMode && career.cupRound === 'FINAL' ? 'legend' : difficulty,
      mySide: 'home',
      isCupMatch: cupMatchMode,
    });
  };

  const startLocalMatch = () => {
    gameAudio.unlock();
    const homeLite = resolveClubLite(selectedHomeId, club, career.activeSquadStars);
    const awayLite = resolveClubLite(selectedAwayId, club, career.activeSquadStars);
    setActiveMatch({
      mode: 'local',
      homeClub: homeLite,
      awayClub:
        homeLite.uid === awayLite.uid
          ? {
              ...awayLite,
              uid: 'local-p2',
              clubName: 'Friend FC',
              shortName: 'FRD',
              managerName: 'Player 2',
              kitPrimary: '#DC2626',
              kitSecondary: '#F8FAFC',
            }
          : awayLite,
      difficulty: 'pro',
      mySide: 'home',
    });
  };

  const startOnlineMatch = useCallback(
    ({ side, snapshot }: { side: TeamSide; snapshot: MatchSnapshot }) => {
      setActiveMatch({
        mode: 'online',
        homeClub: snapshot.homeClub,
        awayClub: snapshot.awayClub,
        difficulty: 'pro',
        mySide: side,
        initialSnapshot: snapshot,
      });
    },
    []
  );

  const handleMatchFinish = useCallback(
    async (res: { goalsFor: number; goalsAgainst: number; opponentName: string; mode: MatchMode }) => {
      const result: 'W' | 'D' | 'L' =
        res.goalsFor > res.goalsAgainst ? 'W' : res.goalsFor === res.goalsAgainst ? 'D' : 'L';

      // Advance Global Challenge Cup bracket on win
      if (activeMatch?.isCupMatch && result === 'W') {
        const nextCareer = advanceCupOnWin(career);
        handleCareerUpdated(nextCareer);
        if (career.cupRound === 'FINAL') {
          showToast('CHAMPION! Global Challenge Cup won!');
        } else {
          showToast(`Advanced to ${getCupRoundLabel(nextCareer.cupRound)}!`);
        }
      }

      if (fbUser) {
        try {
          const out = await recordMatchResult(club, res);
          setClub(out.updatedClub);
          return { coinsEarned: out.coinsEarned, result: out.result };
        } catch {
          return null;
        }
      }

      // Guest local persistence
      const coinsEarned = (result === 'W' ? 120 : result === 'D' ? 60 : 30) + res.goalsFor * 12;
      const updated: ClubProfile = {
        ...club,
        wins: club.wins + (result === 'W' ? 1 : 0),
        draws: club.draws + (result === 'D' ? 1 : 0),
        losses: club.losses + (result === 'L' ? 1 : 0),
        goalsFor: club.goalsFor + res.goalsFor,
        goalsAgainst: club.goalsAgainst + res.goalsAgainst,
        points: club.points + (result === 'W' ? 3 : result === 'D' ? 1 : 0),
        coins: club.coins + coinsEarned,
      };
      handleClubUpdated(updated);
      return { coinsEarned, result };
    },
    [activeMatch?.isCupMatch, career, club, fbUser, handleCareerUpdated, handleClubUpdated, showToast]
  );

  const handleClaimDailyBonus = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    const today = getTodayDateKey();
    if (career.lastDailyBonusDate === today) {
      showToast('Daily bonus already claimed today.');
      return;
    }

    if (!fbUser) {
      handleClubUpdated({ ...club, coins: club.coins + 100 });
      handleCareerUpdated({ ...career, lastDailyBonusDate: today });
      showToast('+100 Daily Bonus Coins added!');
    } else {
      handleCareerUpdated({
        ...career,
        lastDailyBonusDate: today,
        transferCredit: career.transferCredit + 100,
      });
      showToast('+100 Transfer Discount unlocked for today!');
    }
  };

  const handleExitMatch = useCallback(() => {
    if (activeMatch?.mode === 'online' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setActiveMatch(null);
  }, [activeMatch?.mode]);

  const handleRematchOnline = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'match:rematch' }));
    }
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#071324] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon.svg" alt="SADIQ FC" className="w-14 h-14 rounded-2xl" />
          <p className="font-display text-2xl font-extrabold tracking-widest text-[#FACC15]">
            SADIQ FC
          </p>
        </div>
      </div>
    );
  }

  if (activeMatch) {
    return (
      <MatchView
        mode={activeMatch.mode}
        homeClub={activeMatch.homeClub}
        awayClub={activeMatch.awayClub}
        difficulty={activeMatch.difficulty}
        mySide={activeMatch.mySide}
        wsRef={wsRef}
        initialSnapshot={activeMatch.initialSnapshot}
        onFinish={handleMatchFinish}
        onExit={handleExitMatch}
        onRematchOnline={handleRematchOnline}
      />
    );
  }

  const navItems: { id: AppTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'transfers', label: 'Transfers', icon: UserPlus },
    { id: 'club', label: 'Team', icon: Shield },
    { id: 'friends', label: 'Friends', icon: Users },
    { id: 'table', label: 'Table', icon: Trophy },
  ];

  const today = getTodayDateKey();
  const dailyClaimed = career.lastDailyBonusDate === today;

  const cupOppId = getCupOpponentForRound(career.cupRound);
  const cupOppLite = resolveClubLite(cupOppId, club, career.activeSquadStars);
  const activeHomePreview = resolveClubLite(
    cupMatchMode && activeTab === 'lineup' ? 'my-club' : selectedHomeId,
    club,
    career.activeSquadStars
  );
  const activeAwayPreview = resolveClubLite(
    cupMatchMode && activeTab === 'lineup' ? cupOppId : selectedAwayId,
    club,
    career.activeSquadStars
  );

  const featuredStar = TRANSFER_MARKET.find((t) => !career.signedIds.includes(t.id)) || TRANSFER_MARKET[0];

  return (
    <div className="min-h-screen bg-[#071324] text-[#F8FAFC] pb-20 lg:pb-12">
      {/* Clean 3-Zone DLS Header */}
      <header className="sticky top-0 z-30 bg-[#071324]/95 border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-2xl font-extrabold tracking-wider text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer"
          >
            SADIQ FC
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold">
            {navItems.map((item) => {
              const active = activeTab === item.id || (item.id === 'home' && activeTab === 'lineup');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    gameAudio.playClick();
                    setActiveTab(item.id);
                  }}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-white border-[#FACC15]'
                      : 'text-[#94A3B8] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-[#0F2138] border border-[#FACC15]/30 flex items-center gap-1.5 whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 text-[#FACC15]" />
              <span className="font-mono text-xs font-extrabold text-white tabular-nums">
                {club.coins}
              </span>
            </div>

            {fbUser ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[38px] px-3 rounded-xl bg-[#0F2138] border border-white/12 hover:border-[#FACC15]/40 text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                title="Sign out"
              >
                <span className="max-w-[96px] truncate">{club.shortName}</span>
                <LogOut className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signInBusy}
                onClick={() => void handleSignIn()}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {signInBusy ? 'Signing...' : 'Sign in Gmail'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {activeTab === 'home' && (
          <>
            {/* DLS Landscape Career & Matchday Hub Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Featured Global Challenge Cup Tile (2 columns wide on landscape) */}
              <div className="lg:col-span-2 rounded-3xl overflow-hidden bg-gradient-to-br from-[#132A4A] via-[#0F2138] to-[#091526] border border-white/12 flex flex-col justify-between shadow-xl">
                <div className="bg-gradient-to-r from-[#DC2626] to-[#B91C1C] px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="w-5 h-5 text-[#FACC15]" />
                    <span className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white uppercase">
                      Global Challenge Cup
                    </span>
                  </div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-white/95 bg-black/25 px-2.5 py-1 rounded-lg">
                    {getCupRoundLabel(career.cupRound)}
                  </span>
                </div>

                <div className="p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div
                        className="w-16 h-16 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-lg"
                        style={{
                          backgroundColor: cupOppLite.kitPrimary,
                          borderColor: cupOppLite.kitSecondary,
                        }}
                      >
                        <Shield className="w-8 h-8" style={{ color: cupOppLite.kitSecondary }} />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                          Next Cup Opponent · {career.divisionName}
                        </p>
                        <p className="font-display text-3xl font-extrabold text-white leading-tight">
                          {cupOppLite.clubName}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i < (cupOppLite.ovr >= 85 ? 5 : cupOppLite.ovr >= 80 ? 4 : 3)
                                  ? 'text-[#FACC15] fill-[#FACC15]'
                                  : 'text-[#334155]'
                              }`}
                            />
                          ))}
                          <span className="ml-1.5 text-xs font-mono text-[#CBD5E1]">
                            OVR {cupOppLite.ovr} · {cupOppLite.formation}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={openCupLineup}
                      className="min-h-[52px] px-7 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] text-sm font-extrabold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shadow-lg shadow-[#22C55E]/20"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      PLAY NOW
                    </button>
                  </div>

                  {/* Cup Progression Bracket (R16 -> QF -> SF -> FINAL) */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {CUP_STAGES.map((stage) => {
                      const stageIdx = CUP_STAGES.indexOf(stage);
                      const currentIdx =
                        career.cupRound === 'CHAMPION'
                          ? 4
                          : CUP_STAGES.indexOf(career.cupRound);
                      const isDone = stageIdx < currentIdx;
                      const isCurrent = stageIdx === currentIdx;
                      return (
                        <div
                          key={stage}
                          className={`rounded-xl px-2.5 py-2.5 text-center border ${
                            isCurrent
                              ? 'bg-[#0284C7]/35 border-[#38BDF8] text-white'
                              : isDone
                                ? 'bg-[#15803D]/25 border-[#22C55E]/40 text-[#4ADE80]'
                                : 'bg-[#071324]/70 border-white/10 text-[#64748B]'
                          }`}
                        >
                          <p className="font-display text-sm font-extrabold">{stage}</p>
                          <p className="text-[10px] font-semibold">
                            {isCurrent ? 'Next' : isDone ? 'Won' : 'Locked'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Dream Live Friends + Daily Bonus */}
              <div className="flex flex-col gap-4">
                <div className="rounded-3xl overflow-hidden bg-[#0F2138] border border-white/12 flex-1 flex flex-col justify-between">
                  <div className="bg-[#0284C7] px-5 py-2.5 flex items-center justify-between">
                    <span className="font-display text-lg font-extrabold tracking-wide text-white uppercase flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Dream Live Friends
                    </span>
                    <span className="text-[10px] font-bold text-white/90">ONLINE + 2P</span>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-display text-xl font-extrabold text-white">
                        Challenge Friends
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        Create a room code or play 2P on one device.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playClick();
                        setActiveTab('friends');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      Play Live
                    </button>
                  </div>
                </div>

                <div className="rounded-3xl overflow-hidden bg-[#0F2138] border border-white/12 flex flex-col justify-between">
                  <div className="bg-[#0EA5E9] px-5 py-2 flex items-center justify-between">
                    <span className="font-display text-base font-extrabold tracking-wide text-white uppercase flex items-center gap-2">
                      <Gift className="w-4 h-4" />
                      Daily Bonus
                    </span>
                    <span className="text-[10px] font-extrabold text-[#071324] bg-[#FACC15] px-2 py-0.5 rounded">
                      +100
                    </span>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <p className="text-xs text-[#CBD5E1]">
                      {dailyClaimed
                        ? 'Today’s reward has been claimed.'
                        : fbUser
                          ? 'Claim +100 Transfer Discount for star signings.'
                          : 'Claim +100 Free Coins every day.'}
                    </p>
                    <button
                      type="button"
                      disabled={dailyClaimed}
                      onClick={handleClaimDailyBonus}
                      className="min-h-[40px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-white/10 disabled:text-[#64748B] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      {dailyClaimed ? 'Claimed' : 'Claim'}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Second DLS Hub Row: Transfers Featured Star | Team & Club Rating | Exhibition Lineup */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Transfers Featured Card */}
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-14 rounded-xl bg-gradient-to-b from-[#FDE047] via-[#EAB308] to-[#A16207] border border-[#FEF08A] text-[#0F172A] flex flex-col items-center justify-center shrink-0 shadow">
                    <span className="font-display text-xl font-extrabold leading-none tabular-nums">
                      {featuredStar.ovr}
                    </span>
                    <span className="text-[9px] font-extrabold">{featuredStar.pos}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#FACC15]">
                      Transfers Market
                    </p>
                    <p className="font-display text-xl font-extrabold text-white truncate">
                      {featuredStar.name}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Signed {career.signedIds.length}/18 Stars
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playClick();
                    setActiveTab('transfers');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                >
                  Scout
                </button>
              </div>

              {/* My Club Rating & Starting XI */}
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    My Club · {club.formation}
                  </p>
                  <p className="font-display text-xl font-extrabold text-white truncate">
                    {club.clubName} ({club.ovr} OVR)
                  </p>
                  <p className="text-[11px] text-[#94A3B8] truncate">
                    W{club.wins}-D{club.draws}-L{club.losses} · {club.trophies + career.cupTitles}{' '}
                    Trophies
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playClick();
                    setActiveTab('club');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                >
                  Manage
                </button>
              </div>

              {/* Custom Club vs Club Lineup Preview */}
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
                    Friendly Match
                  </p>
                  <p className="font-display text-xl font-extrabold text-white truncate">
                    {resolveClubLite(selectedHomeId, club, career.activeSquadStars).shortName} vs{' '}
                    {resolveClubLite(selectedAwayId, club, career.activeSquadStars).shortName}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">View formation cards & play</p>
                </div>
                <button
                  type="button"
                  onClick={openExhibitionLineup}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-xs font-extrabold whitespace-nowrap cursor-pointer flex items-center gap-1"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Lineup
                </button>
              </div>
            </section>

            {/* All 18 Europe & Africa Clubs Match Fixture Picker */}
            <ClubFixtureSection
              myClub={club}
              customStars={career.activeSquadStars}
              selectedHomeId={selectedHomeId}
              selectedAwayId={selectedAwayId}
              difficulty={difficulty}
              onSelectHome={(id) => {
                setCupMatchMode(false);
                setSelectedHomeId(id);
              }}
              onSelectAway={(id) => {
                setCupMatchMode(false);
                setSelectedAwayId(id);
              }}
              onSelectDifficulty={setDifficulty}
              onKickOff={openExhibitionLineup}
            />

            {/* Cloud Save Trophy Banner */}
            <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0A192F] min-h-[160px] flex items-end p-6">
              <img
                src="/src/assets/images/champions_trophy_gold_1798471224705.jpg"
                alt="Gold championship football trophy"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#071324] via-[#071324]/75 to-transparent" />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between w-full gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {fbUser ? 'Cloud Save Active' : 'Save Your Club with Gmail'}
                  </h2>
                  <p className="text-xs text-[#CBD5E1] max-w-md">
                    {fbUser
                      ? `Synced as ${fbUser.email}. Keep your squad, coins, and rank across phones.`
                      : 'Sign in with Gmail so your club, upgrades, and wins follow you on every phone.'}
                  </p>
                </div>
                {!fbUser && (
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    Connect Gmail
                  </button>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'lineup' && (
          <LineupView
            competitionLabel={cupMatchMode ? 'Global Challenge Cup' : 'Exhibition Match'}
            roundSubtitle={cupMatchMode ? getCupRoundLabel(career.cupRound) : 'Friendly Kickoff'}
            homeClub={activeHomePreview}
            awayClub={activeAwayPreview}
            difficulty={difficulty}
            onSelectDifficulty={setDifficulty}
            onSwapSides={() => {
              if (cupMatchMode) {
                showToast('Cup matches always put your club at Home.');
                return;
              }
              const prevH = selectedHomeId;
              setSelectedHomeId(selectedAwayId);
              setSelectedAwayId(prevH);
            }}
            onOpenTeam={() => setActiveTab('club')}
            onOpenTransfers={() => setActiveTab('transfers')}
            onBack={() => setActiveTab('home')}
            onPlay={launchAiMatchFromLineup}
          />
        )}

        {activeTab === 'transfers' && (
          <TransfersView
            club={club}
            isSignedIn={Boolean(fbUser)}
            career={career}
            onClubUpdated={handleClubUpdated}
            onCareerUpdated={handleCareerUpdated}
            onToast={showToast}
          />
        )}

        {activeTab === 'club' && (
          <ClubView
            club={club}
            isSignedIn={Boolean(fbUser)}
            onClubUpdated={handleClubUpdated}
            onToast={showToast}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsView
            club={club}
            wsRef={wsRef}
            initialJoinCode={initialJoinCode}
            onStartOnlineMatch={startOnlineMatch}
            onStartLocalMatch={startLocalMatch}
            onToast={showToast}
          />
        )}

        {activeTab === 'table' && (
          <LeaderboardView club={club} isSignedIn={Boolean(fbUser)} />
        )}
      </main>

      {/* Compact Mobile Bottom Nav Bar */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0A192F]/95 border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id || (item.id === 'home' && activeTab === 'lineup');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  gameAudio.playClick();
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-[#FACC15]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={active ? 2.5 : 2} />
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#0F2138] border border-[#FACC15]/50 text-white px-4 py-2.5 text-xs font-semibold shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SadiqFcApp />
    </ErrorBoundary>
  );
}
