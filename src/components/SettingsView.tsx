import React, { useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  LogOut,
  Server,
  Sliders,
  Smartphone,
  X,
} from 'lucide-react';
import { updateProfileSettings } from '../lib/store';
import type { AppMode, UserProfile, VtuDiagnostics, VtuStatus } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { DEFAULT_SMEPLUG_BANK } from './WalletView';

interface Props {
  profile: UserProfile;
  vtuStatus: VtuStatus;
  diagnostics: VtuDiagnostics | null;
  smeplugMode: 'default' | 'wallet';
  onChangeSmeplugMode: (mode: 'default' | 'wallet') => void;
  onGoToHistory: () => void;
  onRefreshBalance: () => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

type ModalType = 'pricing' | 'bank' | 'api' | 'playstore' | null;

export const SettingsView: React.FC<Props> = ({
  profile,
  vtuStatus,
  diagnostics,
  smeplugMode,
  onChangeSmeplugMode,
  onGoToHistory,
  onRefreshBalance,
  onSignOut,
  onToast,
}) => {
  const [openModal, setOpenModal] = useState<ModalType>(null);
  const [mode, setMode] = useState<AppMode>(profile.mode);
  const [markup, setMarkup] = useState(String(profile.defaultMarkupNgn));
  const [bankName, setBankName] = useState(profile.bankName || '');
  const [accountNumber, setAccountNumber] = useState(profile.accountNumber || '');
  const [accountName, setAccountName] = useState(profile.accountName || '');
  const [saving, setSaving] = useState(false);

  const initials = (profile.displayName || 'SD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileSettings(profile.uid, {
        mode,
        defaultMarkupNgn: Number(markup) || 0,
      });
      setOpenModal(null);
      onToast('Saved');
    } catch {
      onToast('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileSettings(profile.uid, {
        bankName,
        accountNumber,
        accountName,
      });
      setOpenModal(null);
      onToast('Saved');
    } catch {
      onToast('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const methodSummaryText = diagnostics?.methodsSummary
    ? Object.entries(diagnostics.methodsSummary)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · ')
    : '—';

  const rows: {
    icon: typeof Clock;
    title: string;
    subtitle: string;
    onClick: () => void;
  }[] = [
    {
      icon: Clock,
      title: 'Transaction History',
      subtitle: 'Review past purchases',
      onClick: onGoToHistory,
    },
    {
      icon: Sliders,
      title: 'Pricing Mode',
      subtitle:
        profile.mode === 'personal'
          ? 'Personal (cost price)'
          : `Reseller (+₦${profile.defaultMarkupNgn})`,
      onClick: () => {
        setMode(profile.mode);
        setMarkup(String(profile.defaultMarkupNgn));
        setOpenModal('pricing');
      },
    },
    {
      icon: Building2,
      title: 'Bank Account',
      subtitle:
        profile.bankName && profile.accountNumber
          ? `${profile.bankName} · ${profile.accountNumber}`
          : `${DEFAULT_SMEPLUG_BANK.bankName} · ${DEFAULT_SMEPLUG_BANK.accountNumber}`,
      onClick: () => {
        setBankName(profile.bankName || DEFAULT_SMEPLUG_BANK.bankName);
        setAccountNumber(profile.accountNumber || DEFAULT_SMEPLUG_BANK.accountNumber);
        setAccountName(profile.accountName || DEFAULT_SMEPLUG_BANK.accountName);
        setOpenModal('bank');
      },
    },
    {
      icon: Server,
      title: 'API Connection',
      subtitle: vtuStatus.configured
        ? diagnostics?.simOnlyWarning
          ? `${vtuStatus.providerName || 'SMEplug'} · 0 SIMs linked`
          : `${vtuStatus.providerName || 'SMEplug'} Live`
        : 'Not connected',
      onClick: () => setOpenModal('api'),
    },
    {
      icon: Smartphone,
      title: 'Install & Play Store',
      subtitle: 'PWA ready for Android',
      onClick: () => setOpenModal('playstore'),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Profile Header Card */}
      <div className="rounded-2xl bg-white border border-[#E1E8F0] p-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-[#0A1E3D] border-2 border-[#C9971A]/60 text-white text-lg font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#0F172A] truncate">{profile.displayName}</h2>
          <p className="text-xs text-[#64748B] truncate">{profile.email}</p>
        </div>
      </div>

      {/* Separated Menu Rows */}
      <div className="space-y-2.5">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.title}
              type="button"
              onClick={row.onClick}
              className="w-full min-h-[70px] rounded-2xl bg-white border border-[#E1E8F0] px-4 py-3.5 flex items-center justify-between gap-3 hover:border-[#0A1E3D]/30 hover:bg-[#F8FAFC] text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] text-[#0A1E3D] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] truncate">{row.title}</p>
                  <p className="text-xs text-[#64748B] truncate">{row.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Logout Row */}
      <button
        type="button"
        onClick={onSignOut}
        className="w-full min-h-[56px] rounded-2xl bg-white border border-[#E1E8F0] px-5 flex items-center justify-between text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
      >
        <span className="text-sm font-bold flex items-center gap-2.5">
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </span>
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Pricing Modal */}
      {openModal === 'pricing' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSavePricing}
            className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">Pricing Mode</h3>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['personal', 'reseller'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`min-h-[52px] rounded-xl text-xs font-bold cursor-pointer ${
                    mode === m
                      ? 'bg-[#0A1E3D] text-white ring-2 ring-[#C9971A]'
                      : 'bg-[#EAF0F8] text-[#0F172A]'
                  }`}
                >
                  {m === 'personal' ? 'Personal Cost' : 'Reseller Mode'}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-semibold text-[#475569]">Default Markup (₦)</label>
              <input
                type="number"
                min={0}
                max={5000}
                value={markup}
                onChange={(e) => setMarkup(e.target.value)}
                className="mt-1 w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] font-mono tabular-nums text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-sm font-bold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>
      )}

      {/* Bank Account Modal */}
      {openModal === 'bank' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSaveBank}
            className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 space-y-3"
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-bold text-[#0F172A]">Bank Account</h3>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Bank Name"
              className="w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] text-sm"
            />
            <input
              type="text"
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
              placeholder="Account Number"
              className="w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] font-mono tabular-nums text-sm"
            />
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Account Name"
              className="w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-sm font-bold cursor-pointer mt-2"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </form>
        </div>
      )}

      {/* API Status & SMEplug Diagnostics Modal */}
      {openModal === 'api' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">API Connection</h3>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F3F6FA] border border-[#E1E8F0] p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Provider</span>
                <span className="font-bold text-[#0A1E3D]">
                  {vtuStatus.configured ? `${vtuStatus.providerName || 'SMEplug'} (Live)` : 'Preview Mode'}
                </span>
              </div>
              {diagnostics?.configured && (
                <>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Linked SIM Devices</span>
                    <span className="font-bold font-mono text-[#0F172A]">
                      {diagnostics.devicesCount}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B] shrink-0">Plan Delivery</span>
                    <span className="font-semibold text-[#0F172A] text-right">
                      {methodSummaryText}
                    </span>
                  </div>
                </>
              )}
            </div>

            {diagnostics?.simOnlyWarning && (
              <div className="rounded-xl bg-[#FDF6E3] border border-[#E5C97B] p-3.5 text-xs text-[#0F172A] space-y-1">
                <p className="font-bold">Why MTN data failed</p>
                <p className="text-[#475569]">
                  All active SMEplug plans on this key use SIM delivery, with 0 linked devices. Link a SIM or enable Wallet delivery in SMEplug.
                </p>
              </div>
            )}

            {vtuStatus.configured && (
              <div>
                <p className="text-xs font-semibold text-[#475569] mb-2">Delivery Request Mode</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['default', 'Auto (Default)'],
                      ['wallet', 'Force Wallet'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        onChangeSmeplugMode(val);
                        onToast(`Mode: ${label}`);
                      }}
                      className={`min-h-[42px] rounded-xl text-xs font-bold cursor-pointer ${
                        smeplugMode === val
                          ? 'bg-[#0A1E3D] text-white'
                          : 'bg-[#EAF0F8] text-[#0F172A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onRefreshBalance();
                  setOpenModal(null);
                }}
                className="min-h-[44px] rounded-xl bg-[#EAF0F8] text-[#0A1E3D] text-xs font-bold cursor-pointer"
              >
                Sync Balance
              </button>
              <a
                href="https://smeplug.ng/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-[#0A1E3D] text-white text-xs font-bold"
              >
                <span>SMEplug</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#EAB308]" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Play Store / Install Modal */}
      {openModal === 'playstore' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">Install & Play Store</h3>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-[#0F172A]">
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C9971A]" /><span>1. Publish app on HTTPS</span></div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C9971A]" /><span>2. Generate .aab at PWABuilder.com</span></div>
              <div className="flex items-center gap-2"><Check className="w-4 h-4 text-[#C9971A]" /><span>3. Upload to Google Play Console</span></div>
            </div>
            <PWAInstallButton lang="en" variant="primary" />
          </div>
        </div>
      )}
    </div>
  );
};
