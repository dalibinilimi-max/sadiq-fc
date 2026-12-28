import React, { useEffect, useState } from 'react';
import { RefreshCw, Shield, Trophy } from 'lucide-react';
import type { ClubProfile, MatchHistoryRecord } from '../game/types';
import { fetchLeaderboard, fetchMatchHistory } from '../lib/clubStore';

interface Props {
  club: ClubProfile;
  isSignedIn: boolean;
}

export const LeaderboardView: React.FC<Props> = ({ club, isSignedIn }) => {
  const [clubs, setClubs] = useState<ClubProfile[]>([]);
  const [history, setHistory] = useState<MatchHistoryRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    if (!isSignedIn) {
      setClubs([club]);
      return;
    }
    setLoading(true);
    try {
      const [lb, hist] = await Promise.all([
        fetchLeaderboard(),
        fetchMatchHistory(club.uid),
      ]);
      setClubs(lb.length > 0 ? lb : [club]);
      setHistory(hist);
    } catch {
      setClubs([club]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, club.uid, club.points, club.wins]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-wide">
            Champions Table
          </h1>
          <p className="text-xs text-[#94A3B8]">
            {isSignedIn
              ? 'Live rankings synced across all signed-in friends'
              : 'Sign in with Google to join the shared friend table'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="w-10 h-10 rounded-xl bg-[#0F2138] border border-white/10 hover:border-[#FACC15]/40 flex items-center justify-center text-[#FACC15] cursor-pointer disabled:opacity-50"
          aria-label="Refresh table"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Rankings Table */}
      <section className="rounded-2xl bg-[#0F2138] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-semibold text-[#94A3B8]">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-2">Club</th>
                <th className="py-3 px-2 text-center">P</th>
                <th className="py-3 px-2 text-center">W</th>
                <th className="py-3 px-2 text-center">D</th>
                <th className="py-3 px-2 text-center">L</th>
                <th className="py-3 px-2 text-center">GD</th>
                <th className="py-3 px-4 text-right text-[#FACC15]">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-sm">
              {clubs.map((c, idx) => {
                const played = c.wins + c.draws + c.losses;
                const gd = c.goalsFor - c.goalsAgainst;
                const isMe = c.uid === club.uid;
                return (
                  <tr
                    key={c.uid}
                    className={isMe ? 'bg-[#FACC15]/10' : 'hover:bg-white/4'}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#94A3B8]">
                      {idx === 0 ? (
                        <Trophy className="w-4 h-4 text-[#FACC15]" />
                      ) : (
                        idx + 1
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2.5 min-w-[140px]">
                        <span
                          className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                          style={{ backgroundColor: c.kitPrimary, borderColor: c.kitSecondary }}
                        >
                          <Shield className="w-3.5 h-3.5" style={{ color: c.kitSecondary }} />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold truncate ${isMe ? 'text-[#FACC15]' : 'text-white'}`}>
                            {c.clubName}
                          </p>
                          <p className="text-[10px] text-[#94A3B8] truncate">
                            {c.managerName} · OVR {c.ovr}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-xs text-[#CBD5E1]">{played}</td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-xs text-[#4ADE80]">{c.wins}</td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-xs text-[#94A3B8]">{c.draws}</td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-xs text-[#FCA5A5]">{c.losses}</td>
                    <td className="py-3 px-2 text-center font-mono tabular-nums text-xs text-[#CBD5E1]">
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-sm font-bold text-[#FACC15]">
                      {c.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Matches */}
      <section className="rounded-2xl bg-[#0F2138] border border-white/10 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-xl font-bold text-white tracking-wide">Recent Matches</h2>
        </div>

        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[#94A3B8]">
            No matches played yet. Kick off a match to start climbing!
          </p>
        ) : (
          <ul className="divide-y divide-white/6">
            {history.map((m) => (
              <li key={m.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    vs {m.opponentName}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {m.mode === 'online' ? 'Online Friend' : m.mode === 'local' ? 'Local 2P' : 'AI Match'} · +{m.coinsEarned} Coins
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-display text-xl font-extrabold text-white tabular-nums">
                    {m.goalsFor} — {m.goalsAgainst}
                  </span>
                  <span
                    className={`w-7 text-center font-mono text-xs font-bold ${
                      m.result === 'W'
                        ? 'text-[#4ADE80]'
                        : m.result === 'L'
                          ? 'text-[#FCA5A5]'
                          : 'text-[#FACC15]'
                    }`}
                  >
                    {m.result}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
