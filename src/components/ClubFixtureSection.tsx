import React, { useMemo, useState } from 'react';
import { Play, Shield, Shuffle } from 'lucide-react';
import { gameAudio } from '../game/audio';
import {
  type ClubLite,
  type ClubProfile,
  type ClubRegion,
  type DifficultyId,
  WORLD_CLUBS,
  type WorldClub,
  worldClubToLite,
} from '../game/types';
import { clubToLite } from '../lib/clubStore';

interface Props {
  myClub: ClubProfile;
  customStars?: string[];
  selectedHomeId: string;
  selectedAwayId: string;
  difficulty: DifficultyId;
  onSelectHome: (id: string) => void;
  onSelectAway: (id: string) => void;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onKickOff: () => void;
}

type RegionFilter = 'all' | ClubRegion;
type PickSlot = 'home' | 'away';

const DIFFICULTIES: { id: DifficultyId; label: string }[] = [
  { id: 'rookie', label: 'Rookie' },
  { id: 'pro', label: 'Pro' },
  { id: 'legend', label: 'Legend' },
];

export function resolveClubLite(
  id: string,
  myClub: ClubProfile,
  customStars?: string[]
): ClubLite {
  if (id === 'my-club') {
    const base = clubToLite(myClub);
    return {
      ...base,
      stars:
        customStars && customStars.length === 6
          ? [...customStars]
          : ['Usman', 'Sani', 'Bello', 'Yusuf', 'Ibrahim', 'Sadiq'],
    };
  }
  const found = WORLD_CLUBS.find((w) => w.id === id) || WORLD_CLUBS[0];
  return worldClubToLite(found);
}

function getClubStars(id: string, customStars?: string[]): string[] {
  if (id === 'my-club') {
    return customStars && customStars.length === 6
      ? customStars.slice(-3).reverse()
      : ['Sadiq', 'Ibrahim', 'Yusuf'];
  }
  const found = WORLD_CLUBS.find((w) => w.id === id);
  return found ? found.stars.slice(-3).reverse() : [];
}

export const ClubFixtureSection: React.FC<Props> = ({
  myClub,
  customStars,
  selectedHomeId,
  selectedAwayId,
  difficulty,
  onSelectHome,
  onSelectAway,
  onSelectDifficulty,
  onKickOff,
}) => {
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [pickSlot, setPickSlot] = useState<PickSlot>('away');

  const europeCount = useMemo(
    () => WORLD_CLUBS.filter((c) => c.region === 'europe').length,
    []
  );
  const africaCount = useMemo(
    () => WORLD_CLUBS.filter((c) => c.region === 'africa').length,
    []
  );

  const visibleClubs = useMemo(() => {
    if (regionFilter === 'all') return WORLD_CLUBS;
    return WORLD_CLUBS.filter((c) => c.region === regionFilter);
  }, [regionFilter]);

  const homeLite = resolveClubLite(selectedHomeId, myClub, customStars);
  const awayLite = resolveClubLite(selectedAwayId, myClub, customStars);
  const homeStars = getClubStars(selectedHomeId, customStars);
  const awayStars = getClubStars(selectedAwayId, customStars);

  const handleClubTap = (club: WorldClub) => {
    gameAudio.playClick();
    if (pickSlot === 'home') {
      if (club.id === selectedAwayId) {
        onSelectAway(selectedHomeId === 'my-club' ? 'real-madrid' : selectedHomeId);
      }
      onSelectHome(club.id);
    } else {
      if (club.id === selectedHomeId) {
        const alt = WORLD_CLUBS.find((w) => w.id !== club.id);
        if (alt) onSelectHome(alt.id);
      }
      onSelectAway(club.id);
    }
  };

  const handleRandomMatch = () => {
    gameAudio.playClick();
    const pool = visibleClubs.length >= 2 ? visibleClubs : WORLD_CLUBS;
    const hIdx = Math.floor(Math.random() * pool.length);
    let aIdx = Math.floor(Math.random() * pool.length);
    if (aIdx === hIdx) aIdx = (hIdx + 1) % pool.length;
    onSelectHome(pool[hIdx].id);
    onSelectAway(pool[aIdx].id);
  };

  const handleSwapSides = () => {
    gameAudio.playClick();
    const prevHome = selectedHomeId;
    onSelectHome(selectedAwayId);
    onSelectAway(prevHome);
  };

  return (
    <section
      id="fixture-picker"
      className="rounded-3xl bg-[#0F2138] border border-white/10 p-5 sm:p-6 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
            Match Fixture
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Pick your club and any Europe or Africa opponent to kick off in landscape.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRandomMatch}
          className="min-h-[40px] px-4 rounded-xl bg-[#071324] hover:bg-[#132946] border border-white/15 text-xs font-bold text-[#FACC15] flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" />
          Random Match
        </button>
      </div>

      {/* Live VS Matchup Banner */}
      <div className="rounded-2xl bg-[#071324] border border-white/12 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
          {/* Home Side */}
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setPickSlot('home');
            }}
            className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
              pickSlot === 'home'
                ? 'bg-[#0F2138] border-[#FACC15]'
                : 'bg-[#0B1A2F] border-white/10 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-12 h-12 rounded-xl border-2 flex items-center justify-center shrink-0 shadow-md"
                  style={{
                    backgroundColor: homeLite.kitPrimary,
                    borderColor: homeLite.kitSecondary,
                  }}
                >
                  <Shield className="w-6 h-6" style={{ color: homeLite.kitSecondary }} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#FACC15]">
                    Your Club · Home
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-white truncate leading-tight">
                    {homeLite.clubName}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] truncate">
                    {homeLite.formation} · {homeStars.join(', ')}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display text-3xl font-extrabold text-[#FACC15] tabular-nums leading-none">
                  {homeLite.ovr}
                </p>
                <p className="text-[10px] text-[#64748B] font-mono">OVR</p>
              </div>
            </div>
          </button>

          {/* VS Badge */}
          <div className="flex flex-row md:flex-col items-center justify-center gap-2">
            <span className="w-11 h-11 rounded-full bg-[#FACC15] text-[#071324] font-display text-xl font-extrabold flex items-center justify-center shadow-lg shadow-[#FACC15]/20">
              VS
            </span>
            <button
              type="button"
              onClick={handleSwapSides}
              className="text-[10px] font-bold text-[#94A3B8] hover:text-white underline underline-offset-2 cursor-pointer"
            >
              Swap
            </button>
          </div>

          {/* Away Side */}
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setPickSlot('away');
            }}
            className={`text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
              pickSlot === 'away'
                ? 'bg-[#0F2138] border-[#22C55E]'
                : 'bg-[#0B1A2F] border-white/10 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-12 h-12 rounded-xl border-2 flex items-center justify-center shrink-0 shadow-md"
                  style={{
                    backgroundColor: awayLite.kitPrimary,
                    borderColor: awayLite.kitSecondary,
                  }}
                >
                  <Shield className="w-6 h-6" style={{ color: awayLite.kitSecondary }} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
                    Opponent · Away
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-white truncate leading-tight">
                    {awayLite.clubName}
                  </p>
                  <p className="text-[11px] text-[#94A3B8] truncate">
                    {awayLite.formation} · {awayStars.join(', ')}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display text-3xl font-extrabold text-white tabular-nums leading-none">
                  {awayLite.ovr}
                </p>
                <p className="text-[10px] text-[#64748B] font-mono">OVR</p>
              </div>
            </div>
          </button>
        </div>

        {/* Difficulty + Kick Off Action Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <div className="grid grid-cols-3 gap-1.5 bg-[#0F2138] p-1 rounded-xl sm:w-auto sm:min-w-[260px]">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  gameAudio.playClick();
                  onSelectDifficulty(d.id);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  difficulty === d.id
                    ? 'bg-[#FACC15] text-[#071324]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onKickOff}
            className="min-h-[48px] px-7 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-extrabold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shadow-lg shadow-[#15803D]/25"
          >
            <Play className="w-4 h-4 fill-current" />
            Kick Off Match
          </button>
        </div>
      </div>

      {/* Controls Bar: Slot Toggle + Region Tabs + My Club Chip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#071324] p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setRegionFilter('all');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              regionFilter === 'all' ? 'bg-white/15 text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            All ({WORLD_CLUBS.length})
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setRegionFilter('europe');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              regionFilter === 'europe' ? 'bg-white/15 text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Europe ({europeCount})
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setRegionFilter('africa');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              regionFilter === 'africa' ? 'bg-white/15 text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Africa ({africaCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-[#94A3B8]">
            Tap a club to set:
          </span>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setPickSlot('home');
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
              pickSlot === 'home'
                ? 'bg-[#FACC15] text-[#071324] border-[#FACC15]'
                : 'bg-[#071324] text-[#CBD5E1] border-white/15'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              setPickSlot('away');
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
              pickSlot === 'away'
                ? 'bg-[#22C55E] text-[#071324] border-[#22C55E]'
                : 'bg-[#071324] text-[#CBD5E1] border-white/15'
            }`}
          >
            Away
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              if (pickSlot === 'home') {
                onSelectHome('my-club');
              } else {
                onSelectAway('my-club');
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
              (pickSlot === 'home' && selectedHomeId === 'my-club') ||
              (pickSlot === 'away' && selectedAwayId === 'my-club')
                ? 'bg-[#0F2138] text-[#FACC15] border-[#FACC15]/60'
                : 'bg-[#071324] text-[#E2E8F0] border-white/15 hover:border-white/35'
            }`}
          >
            My Club ({myClub.shortName})
          </button>
        </div>
      </div>

      {/* Full World & African Clubs Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 max-h-[420px] overflow-y-auto pr-1">
        {visibleClubs.map((wc) => {
          const isHome = selectedHomeId === wc.id;
          const isAway = selectedAwayId === wc.id;
          const borderClass = isHome
            ? 'border-[#FACC15] bg-[#132946]'
            : isAway
              ? 'border-[#22C55E] bg-[#0F2E28]'
              : 'border-white/10 bg-[#071324] hover:border-white/25 hover:bg-[#0D1E35]';

          return (
            <button
              key={wc.id}
              type="button"
              onClick={() => handleClubTap(wc)}
              className={`text-left rounded-xl border p-3 transition-colors cursor-pointer flex flex-col gap-2 ${borderClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="w-9 h-9 rounded-lg border-2 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: wc.kitPrimary,
                    borderColor: wc.kitSecondary,
                  }}
                >
                  <Shield className="w-4 h-4" style={{ color: wc.kitSecondary }} />
                </span>
                <div className="text-right">
                  {isHome && (
                    <span className="block text-[9px] font-extrabold tracking-wider text-[#FACC15]">
                      HOME
                    </span>
                  )}
                  {isAway && (
                    <span className="block text-[9px] font-extrabold tracking-wider text-[#4ADE80]">
                      AWAY
                    </span>
                  )}
                  <span className="font-display text-xl font-extrabold text-white tabular-nums leading-none">
                    {wc.ovr}
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <p className="font-display text-base font-bold text-white truncate leading-tight">
                  {wc.clubName}
                </p>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  {wc.league} · {wc.formation}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
