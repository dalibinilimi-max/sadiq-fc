import React, { useState } from 'react';
import { ArrowUp, Check, Coins, Save, Shield } from 'lucide-react';
import { gameAudio } from '../game/audio';
import {
  type ClubProfile,
  FORMATIONS,
  type FormationId,
  KIT_PRESETS,
} from '../game/types';
import { getUpgradeCost, updateClubIdentity, upgradeClubStat } from '../lib/clubStore';

interface Props {
  club: ClubProfile;
  isSignedIn: boolean;
  onClubUpdated: (club: ClubProfile) => void;
  onToast: (msg: string) => void;
}

const FORMATION_LIST: { id: FormationId; style: string }[] = [
  { id: '4-3-3', style: 'Attacking' },
  { id: '4-4-2', style: 'Balanced' },
  { id: '3-5-2', style: 'Possession' },
];

export const ClubView: React.FC<Props> = ({ club, isSignedIn, onClubUpdated, onToast }) => {
  const [clubName, setClubName] = useState(club.clubName);
  const [shortName, setShortName] = useState(club.shortName);
  const [managerName, setManagerName] = useState(club.managerName);
  const [kitPrimary, setKitPrimary] = useState(club.kitPrimary);
  const [kitSecondary, setKitSecondary] = useState(club.kitSecondary);
  const [formation, setFormation] = useState<FormationId>(club.formation);
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    gameAudio.playClick();
    if (!clubName.trim() || clubName.trim().length < 2) {
      onToast('Club name too short.');
      return;
    }
    const cleanShort = shortName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SFC';
    setSaving(true);
    try {
      if (isSignedIn) {
        await updateClubIdentity(club.uid, {
          clubName: clubName.trim(),
          shortName: cleanShort,
          managerName: managerName.trim() || 'Manager',
          kitPrimary,
          kitSecondary,
          formation,
        });
      }
      onClubUpdated({
        ...club,
        clubName: clubName.trim().slice(0, 28),
        shortName: cleanShort,
        managerName: (managerName.trim() || 'Manager').slice(0, 40),
        kitPrimary,
        kitSecondary,
        formation,
      });
      onToast('Club saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpgrade = async (key: 'atkStat' | 'midStat' | 'defStat' | 'gkStat', label: string) => {
    gameAudio.playClick();
    const cost = getUpgradeCost(club[key]);
    if (club[key] >= 99) {
      onToast(`${label} already maxed`);
      return;
    }
    if (club.coins < cost) {
      onToast(`Need ${cost} coins`);
      return;
    }
    setUpgrading(key);
    try {
      if (isSignedIn) {
        const updated = await upgradeClubStat(club, key);
        onClubUpdated(updated);
      } else {
        const nextVal = Math.min(99, club[key] + 1);
        const next = { ...club, [key]: nextVal, coins: club.coins - cost };
        next.ovr = Math.round((next.atkStat + next.midStat + next.defStat + next.gkStat) / 4);
        onClubUpdated(next);
      }
      onToast(`${label} upgraded to ${Math.min(99, club[key] + 1)}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upgrade failed.');
    } finally {
      setUpgrading(null);
    }
  };

  const statRows: { key: 'atkStat' | 'midStat' | 'defStat' | 'gkStat'; label: string; desc: string }[] = [
    { key: 'atkStat', label: 'Attack', desc: 'Shot power & sprint speed' },
    { key: 'midStat', label: 'Midfield', desc: 'Pass accuracy & stamina' },
    { key: 'defStat', label: 'Defense', desc: 'Tackle reach & recovery' },
    { key: 'gkStat', label: 'Goalkeeper', desc: 'Diving speed & save reach' },
  ];

  const formationSlots = FORMATIONS[formation];

  return (
    <div className="space-y-6">
      {/* Club Header Card */}
      <div className="rounded-2xl bg-[#0F2138] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-lg"
            style={{ backgroundColor: kitPrimary, borderColor: kitSecondary }}
          >
            <Shield className="w-8 h-8" style={{ color: kitSecondary }} />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-wide text-white leading-none">
              {clubName || club.clubName}
            </h1>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {shortName || club.shortName} · Manager {managerName || club.managerName} · {formation}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right">
            <p className="text-[11px] text-[#94A3B8]">Team OVR</p>
            <p className="font-display text-3xl font-extrabold text-[#FACC15] tabular-nums leading-none">
              {club.ovr}
            </p>
          </div>
          <div className="h-9 w-px bg-white/10" />
          <div className="text-right">
            <p className="text-[11px] text-[#94A3B8] flex items-center justify-end gap-1">
              <Coins className="w-3 h-3 text-[#FACC15]" />
              Coins
            </p>
            <p className="font-mono text-xl font-bold text-white tabular-nums leading-tight">
              {club.coins}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Tactical Formation + Upgrades */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Mini Tactical Pitch Preview */}
        <section className="lg:col-span-5 rounded-2xl bg-[#0F2138] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white tracking-wide">Formation</h2>
            <span className="text-xs font-mono text-[#FACC15]">{formation}</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-[#071324] p-1 rounded-xl">
            {FORMATION_LIST.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  gameAudio.playClick();
                  setFormation(f.id);
                }}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  formation === f.id
                    ? 'bg-[#FACC15] text-[#071324]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {f.id}
              </button>
            ))}
          </div>

          {/* Live Pitch Visualizer */}
          <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-gradient-to-b from-[#166534] via-[#15803D] to-[#166534] border border-white/20">
            <div className="absolute inset-x-0 top-1/2 h-px bg-white/40" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border border-white/40" />
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-28 h-10 border-x border-b border-white/40" />
            <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-28 h-10 border-x border-t border-white/40" />

            {formationSlots.map((slot) => {
              // Map horizontal hx (0=own goal) to vertical pitch bottom->top
              const leftPct = 10 + slot.hy * 80;
              const topPct = 90 - slot.hx * 82;
              return (
                <div
                  key={slot.number}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                >
                  <div
                    className="w-8 h-8 rounded-full border-2 flex items-center justify-center font-display text-xs font-extrabold shadow-md"
                    style={{
                      backgroundColor: slot.role === 'GK' ? '#EAB308' : kitPrimary,
                      borderColor: slot.role === 'GK' ? '#071324' : kitSecondary,
                      color: slot.role === 'GK' ? '#071324' : '#FFFFFF',
                    }}
                  >
                    {slot.number}
                  </div>
                  <span className="mt-0.5 text-[9px] font-bold text-white drop-shadow">
                    {slot.role}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            Style: {FORMATION_LIST.find((f) => f.id === formation)?.style} · 6-a-side tactical setup
          </p>
        </section>

        {/* Player Stat Training & Upgrades */}
        <section className="lg:col-span-7 rounded-2xl bg-[#0F2138] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white tracking-wide">Squad Training</h2>
            <span className="text-xs text-[#94A3B8]">Win matches to earn coins</span>
          </div>

          <div className="divide-y divide-white/8">
            {statRows.map((row) => {
              const val = club[row.key];
              const cost = getUpgradeCost(val);
              const canAfford = club.coins >= cost && val < 99;
              return (
                <div key={row.key} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-white">{row.label}</span>
                      <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums">
                        {val}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mb-1.5">{row.desc}</p>
                    <div className="h-2 rounded-full bg-[#071324] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#15803D] to-[#FACC15] transition-all duration-300"
                        style={{ width: `${((val - 60) / 39) * 100}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford || upgrading === row.key}
                    onClick={() => void handleUpgrade(row.key, row.label)}
                    className={`shrink-0 min-h-[42px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      canAfford
                        ? 'bg-[#FACC15] text-[#071324] hover:bg-[#EAB308]'
                        : 'bg-white/8 text-[#64748B] cursor-not-allowed'
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    {val >= 99 ? 'MAX' : `${cost}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Club Identity & Kit Picker */}
      <form onSubmit={handleSave} className="rounded-2xl bg-[#0F2138] border border-white/10 p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-white tracking-wide">Club Identity &amp; Kit</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#CBD5E1]">Club Name</span>
            <input
              type="text"
              maxLength={28}
              value={clubName}
              onChange={(e) => setClubName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071324] border border-white/12 text-sm text-white focus:border-[#FACC15] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#CBD5E1]">Short Code</span>
            <input
              type="text"
              maxLength={4}
              value={shortName}
              onChange={(e) => setShortName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071324] border border-white/12 text-sm font-mono uppercase text-white focus:border-[#FACC15] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#CBD5E1]">Manager Name</span>
            <input
              type="text"
              maxLength={40}
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#071324] border border-white/12 text-sm text-white focus:border-[#FACC15] focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#CBD5E1] block">Home Kit Colors</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {KIT_PRESETS.map((kit) => {
              const selected = kitPrimary === kit.primary && kitSecondary === kit.secondary;
              return (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => {
                    gameAudio.playClick();
                    setKitPrimary(kit.primary);
                    setKitSecondary(kit.secondary);
                  }}
                  className={`min-h-[48px] px-3 rounded-xl border flex items-center gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-white/10 border-[#FACC15] text-white'
                      : 'bg-[#071324] border-white/10 text-[#94A3B8] hover:border-white/25'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full border-2 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: kit.primary, borderColor: kit.secondary }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-[#FACC15]" />}
                  </span>
                  <span className="text-xs font-semibold truncate">{kit.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#071324] text-sm font-extrabold flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Club'}
          </button>
        </div>
      </form>
    </div>
  );
};
