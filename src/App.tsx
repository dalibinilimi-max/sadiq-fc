import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Coins,
  LogOut,
  Play,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { ClubFixtureSection, resolveClubLite } from './components/ClubFixtureSection';
import { ClubView } from './components/ClubView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsView } from './components/FriendsView';
import { LeaderboardView } from './components/LeaderboardView';
import { MatchView } from './components/MatchView';
import { gameAudio } from './game/audio';
import {
  type AppTab,
  type ClubLite,
  type ClubProfile,
  type DifficultyId,
  type MatchMode,
  type MatchSnapshot,
  type TeamSide,
} from './game/types';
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
  initialSnapshot?: MatchSnapshot | null;
}

function SadiqFcApp() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [club, setClub] = useState<ClubProfile>(() => loadGuestClub());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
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
    }, 2600);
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

  const startAiMatch = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    const homeLite = resolveClubLite(selectedHomeId, club);
    const awayLite = resolveClubLite(selectedAwayId, club);
    setActiveMatch({
      mode: 'ai',
      homeClub: homeLite,
      awayClub: awayLite,
      difficulty,
      mySide: 'home',
    });
  };

  const startLocalMatch = () => {
    gameAudio.unlock();
    const homeLite = resolveClubLite(selectedHomeId, club);
    const awayLite = resolveClubLite(selectedAwayId, club);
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
      const result: 'W' | 'D' | 'L' =
        res.goalsFor > res.goalsAgainst ? 'W' : res.goalsFor === res.goalsAgainst ? 'D' : 'L';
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
    [club, fbUser, handleClubUpdated]
  );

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

  const navItems: { id: AppTab; label: string; icon: typeof Play }[] = [
    { id: 'home', label: 'Play', icon: Play },
    { id: 'club', label: 'Club', icon: Shield },
    { id: 'friends', label: 'Friends', icon: Users },
    { id: 'table', label: 'Table', icon: Trophy },
  ];

  const activeHomePreview = resolveClubLite(selectedHomeId, club);
  const activeAwayPreview = resolveClubLite(selectedAwayId, club);

  return (
    <div className="min-h-screen bg-[#071324] text-[#F8FAFC] pb-20 lg:pb-12">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#071324]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-2xl font-extrabold tracking-wider text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer"
          >
            SADIQ FC
          </button>

          <nav className="hidden lg:flex items-center gap-8 text-sm font-semibold">
            {navItems.map((item) => {
              const active = activeTab === item.id;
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

          <div className="shrink-0 flex items-center gap-2">
            {fbUser ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0F2138] border border-white/12 hover:border-[#FACC15]/40 text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                title="Sign out"
              >
                <span className="max-w-[110px] truncate">{club.shortName} · Sign out</span>
                <LogOut className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signInBusy}
                onClick={() => void handleSignIn()}
                className="min-h-[40px] px-4 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {signInBusy ? 'Signing in...' : 'Sign in Gmail'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-8">
        {activeTab === 'home' && (
          <>
            {/* Floodlit Stadium Hero */}
            <section className="relative rounded-3xl overflow-hidden border border-white/12 min-h-[360px] lg:min-h-[430px] flex flex-col justify-end p-6 sm:p-10 bg-[#0A192F]">
              <img
                src="/src/assets/images/stadium_night_hero_1798471225271.jpg"
                alt="Packed football stadium under night floodlights"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071324] via-[#071324]/65 to-[#071324]/25" />

              <div className="relative z-10 max-w-2xl space-y-5">
                <p className="text-xs font-semibold text-[#FACC15] tracking-wide">
                  {activeHomePreview.clubName} vs {activeAwayPreview.clubName} · Landscape Match
                </p>
                <h1 className="font-display text-5xl sm:text-6xl font-extrabold text-white leading-[0.98] [text-wrap:balance]">
                  Play fast football with your friends
                </h1>
                <p className="text-sm sm:text-base text-[#CBD5E1] max-w-lg">
                  Build your squad, challenge friends live with a room code, and save your club record with Gmail.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={startAiMatch}
                    className="min-h-[50px] px-7 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-lg shadow-[#FACC15]/20"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Kick Off Match
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playClick();
                      setActiveTab('friends');
                    }}
                    className="min-h-[50px] px-6 rounded-xl bg-white/12 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white text-sm font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    Play Friends
                  </button>
                </div>
              </div>
            </section>

            {/* Full-Width 4-Metric Club Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-5">
                <p className="text-xs text-[#94A3B8]">Team Rating</p>
                <p className="mt-1 font-display text-4xl font-extrabold text-[#FACC15] tabular-nums">
                  {club.ovr}
                </p>
                <p className="text-[11px] text-[#64748B]">ATK {club.atkStat} · DEF {club.defStat}</p>
              </div>
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-5">
                <p className="text-xs text-[#94A3B8] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-[#FACC15]" />
                  Coins
                </p>
                <p className="mt-1 font-display text-4xl font-extrabold text-white tabular-nums">
                  {club.coins}
                </p>
                <p className="text-[11px] text-[#64748B]">Upgrade squad stats</p>
              </div>
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-5">
                <p className="text-xs text-[#94A3B8]">Record</p>
                <p className="mt-1 font-display text-4xl font-extrabold text-white tabular-nums">
                  {club.wins}-{club.draws}-{club.losses}
                </p>
                <p className="text-[11px] text-[#64748B]">W-D-L · {club.points} pts</p>
              </div>
              <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-5">
                <p className="text-xs text-[#94A3B8]">Trophies</p>
                <p className="mt-1 font-display text-4xl font-extrabold text-[#FACC15] tabular-nums">
                  {club.trophies}
                </p>
                <p className="text-[11px] text-[#64748B]">Online friend wins</p>
              </div>
            </section>

            {/* Club vs Club Match Fixture Picker (18 Europe & Africa Clubs + My Club) */}
            <ClubFixtureSection
              myClub={club}
              selectedHomeId={selectedHomeId}
              selectedAwayId={selectedAwayId}
              difficulty={difficulty}
              onSelectHome={setSelectedHomeId}
              onSelectAway={setSelectedAwayId}
              onSelectDifficulty={setDifficulty}
              onKickOff={startAiMatch}
            />

            {/* Cloud Save Trophy Banner */}
            <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0A192F] min-h-[180px] flex items-end p-6">
              <img
                src="/src/assets/images/champions_trophy_gold_1798471224705.jpg"
                alt="Gold championship football trophy"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#071324] via-[#071324]/70 to-transparent" />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between w-full gap-4">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {fbUser ? 'Cloud Save Active' : 'Save Your Club'}
                  </h2>
                  <p className="text-xs text-[#CBD5E1] max-w-md">
                    {fbUser
                      ? `Synced as ${fbUser.email}. Play on any phone and keep your coins and rank.`
                      : 'Sign in with Gmail so your club, upgrades, and wins follow you on every device.'}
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
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0A192F]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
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
