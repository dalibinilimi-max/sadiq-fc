import React from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Phone,
  Plus,
  RefreshCw,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { formatNaira, formatNairaExact, formatPhoneDisplay } from '../data/plans';
import type { TabId, TransactionRecord, UserProfile, VtuDiagnostics, VtuStatus } from '../types';
import { NetworkBadge } from './NetworkBadge';

interface Props {
  profile: UserProfile;
  vtuStatus: VtuStatus;
  diagnostics: VtuDiagnostics | null;
  liveBalance: number | null;
  balanceLoading: boolean;
  balanceError: string | null;
  hideBalance: boolean;
  recentTx: TransactionRecord[];
  onToggleHide: () => void;
  onRefreshBalance: () => void;
  onNavigate: (tab: TabId) => void;
  onSelectReceipt: (tx: TransactionRecord) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const HomeView: React.FC<Props> = ({
  profile,
  vtuStatus,
  diagnostics,
  liveBalance,
  balanceLoading,
  balanceError,
  hideBalance,
  recentTx,
  onToggleHide,
  onRefreshBalance,
  onNavigate,
  onSelectReceipt,
}) => {
  const isLiveMode = vtuStatus.configured;
  const shownBalance = isLiveMode ? liveBalance : profile.walletBalance;
  const firstName = profile.displayName.split(' ')[0] || 'User';

  return (
    <div className="space-y-5">
      {/* Greeting Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#0A1E3D] border border-[#C9971A]/50 text-[#F8FAFC] font-bold text-sm flex items-center justify-center shrink-0">
            {firstName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-xs text-[#475569] truncate">
              {isLiveMode ? `${vtuStatus.providerName || 'SMEplug'} Connected` : 'Preview Mode'}
            </p>
          </div>
        </div>
      </div>

      {/* Hero Balance Card — Deep Navy Blue + Subtle Gold */}
      <section className="rounded-3xl bg-white border border-[#E1E8F0] p-2.5 shadow-sm shadow-[#0A1E3D]/5">
        <div className="relative rounded-2xl overflow-hidden bg-[#0A1E3D] px-5 py-6 text-white">
          <img
            src="/src/assets/images/sadiq_navy_gold_bg_1798464178640.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0A1E3D]/25 via-[#0A1E3D]/35 to-[#06142A]/85" />

          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onRefreshBalance}
                disabled={balanceLoading}
                aria-label="Refresh balance"
                className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-[#F8FAFC] ${balanceLoading ? 'animate-spin' : ''}`} />
              </button>

              <span className="text-xs font-medium text-[#E2E8F0] tracking-wide">
                {isLiveMode ? 'SMEplug Balance' : 'Wallet Balance'}
              </span>

              <button
                type="button"
                onClick={onToggleHide}
                aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
                className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors cursor-pointer"
              >
                {hideBalance ? (
                  <Eye className="w-4 h-4 text-[#EAB308]" />
                ) : (
                  <EyeOff className="w-4 h-4 text-[#EAB308]" />
                )}
              </button>
            </div>

            <div className="mt-4 text-center">
              <p className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight text-white">
                {hideBalance
                  ? '₦••••••'
                  : shownBalance === null
                    ? balanceLoading
                      ? 'Loading...'
                      : '—'
                    : formatNairaExact(shownBalance)}
              </p>
              <div className="mx-auto mt-2.5 h-[2px] w-10 rounded-full bg-[#C9971A]" />
              {balanceError && (
                <p className="mt-2 text-[11px] text-[#FDE047]">{balanceError}</p>
              )}
            </div>
          </div>
        </div>

        {/* 4 Clean Quick Actions */}
        <div className="grid grid-cols-4 divide-x divide-[#EEF2F6] py-3">
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-xl hover:bg-[#F3F6FA] transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="w-10 h-10 rounded-full bg-[#EAF0F8] text-[#0A1E3D] flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold text-[#0F172A] whitespace-nowrap">Fund</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('buy')}
            className="flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-xl hover:bg-[#F3F6FA] transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="w-10 h-10 rounded-full bg-[#0A1E3D] text-[#EAB308] flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-semibold text-[#0F172A] whitespace-nowrap">Data</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('airtime')}
            className="flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-xl hover:bg-[#F3F6FA] transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="w-10 h-10 rounded-full bg-[#FDF6E3] text-[#A16207] flex items-center justify-center">
              <Phone className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-semibold text-[#0F172A] whitespace-nowrap">Airtime</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-xl hover:bg-[#F3F6FA] transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="w-10 h-10 rounded-full bg-[#EAF0F8] text-[#0A1E3D] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-semibold text-[#0F172A] whitespace-nowrap">History</span>
          </button>
        </div>
      </section>

      {/* Honest Actionable Notice if SMEplug only exposes SIM-dispensed plans with 0 linked devices */}
      {isLiveMode && diagnostics?.simOnlyWarning && (
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="w-full rounded-2xl bg-[#FDF6E3] border border-[#E5C97B] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FCF0CF] transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#A16207] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F172A]">No SIM linked on SMEplug</p>
              <p className="text-[11px] text-[#475569]">
                Your SMEplug plans need a linked SIM or Wallet delivery mode.
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#A16207] shrink-0" />
        </button>
      )}

      {/* Services Grid */}
      <section>
        <h2 className="text-sm font-bold text-[#0F172A] mb-3">Services</h2>
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
          {(
            [
              { id: 'buy', label: 'Data', icon: Smartphone },
              { id: 'airtime', label: 'Airtime', icon: Phone },
              { id: 'wallet', label: 'Wallet', icon: Wallet },
              { id: 'history', label: 'History', icon: Clock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="min-h-[84px] rounded-2xl bg-white border border-[#E1E8F0] p-3 flex flex-col items-center justify-center gap-2 hover:border-[#0A1E3D]/30 hover:bg-[#F8FAFC] active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] text-[#0A1E3D] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="rounded-2xl bg-white border border-[#E1E8F0] overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between border-b border-[#EEF2F6]">
          <h2 className="text-sm font-bold text-[#0F172A]">Recent Activity</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-[#12305E] hover:text-[#0A1E3D] min-h-[32px] cursor-pointer"
          >
            View all
          </button>
        </div>

        {recentTx.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[#64748B]">No transactions yet.</p>
        ) : (
          <ul className="divide-y divide-[#EEF2F6]">
            {recentTx.slice(0, 4).map((tx) => {
              const isCredit = tx.type === 'wallet_credit';
              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onSelectReceipt(tx)}
                    className="w-full min-h-[64px] px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <NetworkBadge network={tx.network} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {tx.planName}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {tx.phone ? formatPhoneDisplay(tx.phone) : tx.note || 'Wallet credit'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          isCredit ? 'text-[#0F766E]' : 'text-[#0F172A]'
                        }`}
                      >
                        {isCredit ? '+' : '-'}{formatNaira(tx.amount)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
