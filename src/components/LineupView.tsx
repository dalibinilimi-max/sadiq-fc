import React from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Play,
  Shield,
  SlidersHorizontal,
  Star,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import {
  type CardTier,
  type ClubLite,
  type DifficultyId,
  FORMATIONS,
} from '../game/types';

interface Props {
  competitionLabel: string;
  roundSubtitle: string;
  homeClub: ClubLite;
  awayClub: ClubLite;
  difficulty: DifficultyId;
  onSelectDifficulty: (d: DifficultyId) => void;
  onSwapSides: () => void;
  onOpenTeam: () => void;
  onOpenTransfers: () => void;
  onBack: () => void;
  onPlay: () => void;
}

function getSlotCardOvr(club: ClubLite, role: 'GK' | 'DEF' | 'MID' | 'FWD', idx: number): number {
  const base =
    role === 'GK'
      ? club.gkStat
      : role === 'DEF'
        ? club.defStat
        : role === 'MID'
          ? club.midStat
          : club.atkStat;
  return Math.max(66, Math.min(96, base + ((idx % 2 === 0 ? 1 : -1))));
}

function getCardTier(ovr: number): CardTier {
  if (ovr >= 82) return 'gold';
  if (ovr >= 74) return 'blue';
  return 'bronze';
}

function getStarCount(ovr: number): number {
  if (ovr >= 87) return 5;
  if (ovr >= 82) return 4;
  if (ovr >= 76) return 3;
  return 2;
}

const CARD_TIER_STYLES: Record<CardTier, string> = {
  gold: 'bg-gradient-to-b from-[#FDE047] via-[#EAB308] to-[#A16207] border-[#FEF08A] text-[#0F172A]',
  blue: 'bg-gradient-to-b from-[#38BDF8] via-[#0284C7] to-[#075985] border-[#BAE6FD] text-white',
  bronze: 'bg-gradient-to-b from-[#D97706] via-[#B45309] to-[#78350F] border-[#FDE68A]/70 text-white',
};

const PitchHalfPanel: React.FC<{
  club: ClubLite;
  side: 'home' | 'away';
}> = ({ club, side }) => {
  const slots = FORMATIONS[club.formation] || FORMATIONS['4-3-3'];
  const stars = getStarCount(club.ovr);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {/* Perspective Angled Green Pitch Card */}
      <div className="relative w-full h-[290px] sm:h-[320px] rounded-2xl overflow-hidden border-2 border-[#34D399]/35 bg-gradient-to-b from-[#134E27] via-[#186A33] to-[#1D833E] shadow-2xl">
        {/* Mowed Grass Stripes & White Pitch Markings SVG */}
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 26px, transparent 26px, transparent 52px)',
          }}
        />
        <svg
          viewBox="0 0 320 280"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
        >
          <polygon
            points="36,12 284,12 308,268 12,268"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="2"
          />
          {/* Halfway top arc */}
          <path d="M 118 12 A 44 26 0 0 0 202 12" fill="none" stroke="#F8FAFC" strokeWidth="2" />
          {/* Penalty box at bottom */}
          <polygon
            points="84,268 92,208 228,208 236,268"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="2"
          />
          {/* Six-yard box */}
          <polygon
            points="122,268 126,244 194,244 198,268"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="1.5"
          />
        </svg>

        {/* Positioned Formation Player Cards (GK bottom -> FWD top) */}
        {slots.map((slot, idx) => {
          const cardOvr = getSlotCardOvr(club, slot.role, idx);
          const tier = getCardTier(cardOvr);
          const playerName = club.stars?.[idx] || `${slot.role} ${slot.number}`;

          // Map sim horizontal (hx: 0.05..0.72) to vertical pitch bottom->top (86% -> 16%)
          const bottomPct = Math.min(84, Math.max(10, slot.hx * 102 + 4));
          // Spread across width
          const leftPct = Math.min(84, Math.max(16, (side === 'home' ? slot.hy : 1 - slot.hy) * 100));

          return (
            <div
              key={`${club.uid}-${slot.number}-${idx}`}
              style={{
                left: `${leftPct}%`,
                bottom: `${bottomPct}%`,
                transform: 'translate(-50%, 50%)',
              }}
              className={`absolute w-[62px] sm:w-[68px] rounded-lg border shadow-lg px-1 py-1 flex flex-col items-center transition-transform hover:scale-105 ${CARD_TIER_STYLES[tier]}`}
            >
              <div className="w-full flex items-center justify-between px-0.5 leading-none">
                <span className="font-display text-xs sm:text-sm font-extrabold tabular-nums">
                  {cardOvr}
                </span>
                <span className="text-[8px] font-extrabold opacity-85">{slot.role}</span>
              </div>

              {/* Stylized Jersey + Crest Center */}
              <div
                className="my-0.5 w-7 h-6 rounded flex items-center justify-center border border-black/20 shadow-inner"
                style={{
                  backgroundColor: slot.role === 'GK' ? '#F59E0B' : club.kitPrimary,
                }}
              >
                <span
                  className="text-[9px] font-extrabold"
                  style={{
                    color:
                      slot.role === 'GK'
                        ? '#0F172A'
                        : club.kitSecondary,
                  }}
                >
                  {slot.number}
                </span>
              </div>

              <div className="w-full rounded bg-[#071324]/85 text-white text-center px-0.5 py-[1px]">
                <p className="text-[8px] sm:text-[9px] font-bold uppercase tracking-tight truncate">
                  {playerName}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Club Crest, Kit Shirt, Name & 5-Star Rating Footer */}
      <div className="w-full rounded-xl bg-[#0F2138] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 shadow"
            style={{ backgroundColor: club.kitPrimary, borderColor: club.kitSecondary }}
          >
            <Shield className="w-5 h-5" style={{ color: club.kitSecondary }} />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg sm:text-xl font-extrabold text-white truncate leading-tight">
              {club.clubName}
            </p>
            <div className="flex items-center gap-1 mt-0.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`w-3 h-3 ${
                    i < stars ? 'text-[#FACC15] fill-[#FACC15]' : 'text-[#334155]'
                  }`}
                />
              ))}
              <span className="ml-1 text-[10px] font-mono text-[#94A3B8]">
                {club.formation} · {club.ovr}
              </span>
            </div>
          </div>
        </div>

        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-1 rounded bg-[#071324] text-[#FACC15] border border-white/10 shrink-0">
          {side === 'home' ? 'HOME' : 'AWAY'}
        </span>
      </div>
    </div>
  );
};

export const LineupView: React.FC<Props> = ({
  competitionLabel,
  roundSubtitle,
  homeClub,
  awayClub,
  difficulty,
  onSelectDifficulty,
  onSwapSides,
  onOpenTeam,
  onOpenTransfers,
  onBack,
  onPlay,
}) => {
  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              onBack();
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#0F2138] border border-white/12 hover:border-white/25 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Hub
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-wide leading-none">
              Pre-Match Lineup
            </h1>
            <p className="text-xs text-[#FACC15] font-semibold">
              {competitionLabel} · {roundSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-[#0F2138] p-1 rounded-xl border border-white/10">
          {(['rookie', 'pro', 'legend'] as DifficultyId[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                gameAudio.playClick();
                onSelectDifficulty(d);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                difficulty === d
                  ? 'bg-[#FACC15] text-[#071324]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* DLS Side-by-Side Angled Pitch Lineup Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
        <PitchHalfPanel club={homeClub} side="home" />

        {/* Center Competition Emblem */}
        <div className="flex flex-row md:flex-col items-center justify-center gap-3 px-2 py-2">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-b from-[#0284C7] to-[#0A1E3D] border border-[#38BDF8]/40 flex flex-col items-center justify-center shadow-lg">
            <Trophy className="w-7 h-7 text-[#FACC15]" />
            <span className="text-[8px] font-extrabold text-white tracking-wider mt-0.5">
              CUP
            </span>
          </div>
          <div className="text-left md:text-center">
            <p className="font-display text-sm font-extrabold tracking-wider text-white uppercase">
              {competitionLabel}
            </p>
            <p className="text-[11px] font-semibold text-[#94A3B8]">{roundSubtitle}</p>
            <p className="text-[10px] text-[#64748B]">20:00 · Night Floodlit</p>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              onSwapSides();
            }}
            className="min-h-[34px] px-3 rounded-lg bg-[#0F2138] hover:bg-[#162F4F] border border-white/15 text-[11px] font-bold text-[#CBD5E1] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#FACC15]" />
            Swap
          </button>
        </div>

        <PitchHalfPanel club={awayClub} side="away" />
      </div>

      {/* Bottom DLS Action Bar: TEAM | TRANSFERS | PLAY */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              onOpenTeam();
            }}
            className="min-h-[48px] px-5 rounded-xl bg-[#0F2138] hover:bg-[#162E4D] border border-white/15 text-sm font-bold text-white flex items-center gap-2 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#FACC15]" />
            TEAM
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playClick();
              onOpenTransfers();
            }}
            className="min-h-[48px] px-5 rounded-xl bg-[#0F2138] hover:bg-[#162E4D] border border-white/15 text-sm font-bold text-white flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#38BDF8]" />
            TRANSFERS
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            gameAudio.unlock();
            gameAudio.playClick();
            onPlay();
          }}
          className="min-h-[52px] px-10 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] text-base font-extrabold tracking-wide flex items-center justify-center gap-2.5 cursor-pointer shadow-xl shadow-[#22C55E]/25"
        >
          <Play className="w-5 h-5 fill-current" />
          PLAY 3D MATCH
        </button>
      </div>
    </div>
  );
};
