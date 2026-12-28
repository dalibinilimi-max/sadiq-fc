import React, { useMemo, useState } from 'react';
import { Check, Coins, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import { gameAudio } from '../game/audio';
import {
  type ClubProfile,
  computeOvr,
  TRANSFER_MARKET,
  type TransferPlayer,
} from '../game/types';
import { assignStarToLineup, type ExtendedCareerProgress } from '../lib/careerStore';
import { signTransferPlayerInFirestore } from '../lib/clubStore';

interface Props {
  club: ClubProfile;
  isSignedIn: boolean;
  career: ExtendedCareerProgress;
  onClubUpdated: (next: ClubProfile) => void;
  onCareerUpdated: (next: ExtendedCareerProgress) => void;
  onToast: (msg: string) => void;
}

type RoleFilter = 'ALL' | 'FWD' | 'MID' | 'DEF' | 'GK';

export const TransfersView: React.FC<Props> = ({
  club,
  isSignedIn,
  career,
  onClubUpdated,
  onCareerUpdated,
  onToast,
}) => {
  const [filter, setFilter] = useState<RoleFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visiblePlayers = useMemo(() => {
    if (filter === 'ALL') return TRANSFER_MARKET;
    return TRANSFER_MARKET.filter((p) => p.slotRole === filter);
  }, [filter]);

  const handleSignPlayer = async (player: TransferPlayer) => {
    gameAudio.unlock();
    gameAudio.playClick();
    const effectiveCost = Math.max(25, player.price - career.transferCredit);
    if (club.coins < effectiveCost) {
      onToast(`Need ${effectiveCost} coins to sign ${player.name}.`);
      return;
    }

    setBusyId(player.id);
    try {
      let nextClub: ClubProfile;
      if (isSignedIn) {
        nextClub = await signTransferPlayerInFirestore(club, player.slotRole, effectiveCost);
      } else {
        const statKey =
          player.slotRole === 'GK'
            ? 'gkStat'
            : player.slotRole === 'DEF'
              ? 'defStat'
              : player.slotRole === 'MID'
                ? 'midStat'
                : 'atkStat';
        const nextStats = {
          atkStat: club.atkStat,
          midStat: club.midStat,
          defStat: club.defStat,
          gkStat: club.gkStat,
        };
        nextStats[statKey] = Math.min(99, nextStats[statKey] + 2);
        nextClub = {
          ...club,
          ...nextStats,
          ovr: computeOvr(nextStats.atkStat, nextStats.midStat, nextStats.defStat, nextStats.gkStat),
          coins: club.coins - effectiveCost,
        };
      }

      const discountUsed = player.price - effectiveCost;
      const nextStars = assignStarToLineup(career.activeSquadStars, player);
      const nextCareer: ExtendedCareerProgress = {
        ...career,
        signedIds: career.signedIds.includes(player.id)
          ? career.signedIds
          : [...career.signedIds, player.id],
        activeSquadStars: nextStars,
        transferCredit: Math.max(0, career.transferCredit - discountUsed),
      };

      onClubUpdated(nextClub);
      onCareerUpdated(nextCareer);
      onToast(`${player.name} joined ${club.shortName} starting XI!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipStar = (player: TransferPlayer) => {
    gameAudio.playClick();
    const nextStars = assignStarToLineup(career.activeSquadStars, player);
    onCareerUpdated({
      ...career,
      activeSquadStars: nextStars,
    });
    onToast(`${player.name} added to Starting XI`);
  };

  return (
    <div className="space-y-6">
      {/* Transfer Market Header */}
      <div className="rounded-3xl bg-[#0F2138] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">
            Transfer Market
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Sign star footballers to upgrade your rating and put their names on the 3D pitch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {career.transferCredit > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-[#15803D]/25 border border-[#4ADE80]/40 text-xs font-bold text-[#4ADE80] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              -{career.transferCredit} Daily Bonus Discount
            </div>
          )}
          <div className="px-4 py-2 rounded-xl bg-[#071324] border border-[#FACC15]/35 flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#FACC15]" />
            <span className="font-mono text-base font-extrabold text-white tabular-nums">
              {club.coins}
            </span>
          </div>
        </div>
      </div>

      {/* Role Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-[#0F2138] p-1 rounded-xl border border-white/10">
          {(['ALL', 'FWD', 'MID', 'DEF', 'GK'] as RoleFilter[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                gameAudio.playClick();
                setFilter(r);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filter === r ? 'bg-[#FACC15] text-[#071324]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <p className="text-xs text-[#94A3B8]">
          Active Stars:{' '}
          <span className="text-white font-semibold">{career.activeSquadStars.join(' · ')}</span>
        </p>
      </div>

      {/* Transfer Player Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visiblePlayers.map((p) => {
          const isSigned = career.signedIds.includes(p.id);
          const isInXI = career.activeSquadStars.includes(p.name);
          const effectiveCost = Math.max(25, p.price - career.transferCredit);
          const canAfford = club.coins >= effectiveCost;
          const isGold = p.tier === 'gold';

          return (
            <div
              key={p.id}
              className="rounded-2xl bg-[#0F2138] border border-white/10 p-4 flex flex-col justify-between gap-4 hover:border-white/25 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {/* DLS Player Card Badge */}
                  <div
                    className={`w-14 h-16 rounded-xl border flex flex-col items-center justify-center shrink-0 shadow-md ${
                      isGold
                        ? 'bg-gradient-to-b from-[#FDE047] via-[#EAB308] to-[#A16207] border-[#FEF08A] text-[#0F172A]'
                        : 'bg-gradient-to-b from-[#38BDF8] via-[#0284C7] to-[#075985] border-[#BAE6FD] text-white'
                    }`}
                  >
                    <span className="font-display text-2xl font-extrabold leading-none tabular-nums">
                      {p.ovr}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider">
                      {p.pos}
                    </span>
                  </div>

                  <div>
                    <p className="font-display text-xl font-extrabold text-white leading-tight">
                      {p.name}
                    </p>
                    <p className="text-xs text-[#94A3B8]">
                      {p.nationality} · {p.slotRole}
                    </p>
                  </div>
                </div>

                {!isSigned && (
                  <div className="text-right">
                    <span className="font-mono text-sm font-extrabold text-[#FACC15] tabular-nums">
                      {effectiveCost}
                    </span>
                    <span className="block text-[10px] text-[#64748B]">Coins</span>
                  </div>
                )}
              </div>

              {/* Attributes Bar */}
              <div className="grid grid-cols-4 gap-1.5 text-center bg-[#071324] rounded-xl p-2 border border-white/8">
                <div>
                  <span className="block text-[9px] text-[#64748B]">PAC</span>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    {p.pace}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#64748B]">SHO</span>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    {p.sho}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#64748B]">PAS</span>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    {p.pas}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[#64748B]">DEF</span>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    {p.def}
                  </span>
                </div>
              </div>

              {isSigned ? (
                <button
                  type="button"
                  disabled={isInXI}
                  onClick={() => handleEquipStar(p)}
                  className={`w-full min-h-[42px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                    isInXI
                      ? 'bg-[#15803D]/25 text-[#4ADE80] border border-[#22C55E]/35 cursor-default'
                      : 'bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {isInXI ? (
                    <>
                      <Check className="w-4 h-4" />
                      In Starting XI
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      Set as Starter
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford || busyId === p.id}
                  onClick={() => void handleSignPlayer(p)}
                  className="w-full min-h-[42px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-white/10 disabled:text-[#64748B] text-[#071324] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  {busyId === p.id ? 'Signing...' : `Sign · ${effectiveCost} Coins`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
