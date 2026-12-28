import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { formatNairaExact } from '../data/plans';
import { recordWalletCredit } from '../lib/store';
import type { TransactionRecord, UserProfile, VtuStatus } from '../types';

interface Props {
  profile: UserProfile;
  vtuStatus: VtuStatus;
  liveBalance: number | null;
  balanceLoading: boolean;
  onRefreshBalance: () => void;
  onBack: () => void;
  onGoToProfile: () => void;
  onReceipt: (tx: TransactionRecord) => void;
  onToast: (msg: string) => void;
}

export const DEFAULT_SMEPLUG_BANK = {
  bankName: 'Rubies MFB',
  accountNumber: '8881911186',
  accountName: 'SmePlug / Sadiq Usman',
  opayHint: 'In OPay, select "Rubies MFB"',
};

const PRESETS = [500, 1000, 2000, 5000];

export const WalletView: React.FC<Props> = ({
  profile,
  vtuStatus,
  liveBalance,
  balanceLoading,
  onRefreshBalance,
  onBack,
  onGoToProfile,
  onReceipt,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'transfer' | 'smeplug'>(
    vtuStatus.configured ? 'smeplug' : 'transfer'
  );
  const [copied, setCopied] = useState(false);
  const [amountInput, setAmountInput] = useState('1000');
  const [submitting, setSubmitting] = useState(false);

  const hasCustomBank = Boolean(profile.bankName && profile.accountNumber);
  const activeBankName = hasCustomBank ? profile.bankName! : DEFAULT_SMEPLUG_BANK.bankName;
  const activeAccountNumber = hasCustomBank
    ? profile.accountNumber!
    : DEFAULT_SMEPLUG_BANK.accountNumber;
  const activeAccountName = hasCustomBank
    ? profile.accountName || profile.displayName
    : DEFAULT_SMEPLUG_BANK.accountName;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeAccountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleShare = async () => {
    const text = `${activeBankName}\n${activeAccountNumber}\n${activeAccountName}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Funding Account', text });
      } catch {
        // cancelled
      }
    } else {
      await navigator.clipboard.writeText(text);
      onToast('Copied');
    }
  };

  const handlePreviewCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountInput);
    if (!Number.isFinite(amount) || amount < 50) return;
    setSubmitting(true);
    try {
      const tx = await recordWalletCredit(profile.uid, amount, 'Manual entry');
      onToast('Balance updated');
      onReceipt(tx);
    } catch {
      onToast('Failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mobile Header */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-[#EAF0F8] cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A]">Fund Wallet</h1>
        <div className="w-10" />
      </div>

      {/* Segmented Switch */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#E4ECF5]">
        <button
          type="button"
          onClick={() => setSubTab('smeplug')}
          className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            subTab === 'smeplug'
              ? 'bg-[#0A1E3D] text-white shadow-xs'
              : 'text-[#475569]'
          }`}
        >
          SMEplug Live
        </button>
        <button
          type="button"
          onClick={() => setSubTab('transfer')}
          className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            subTab === 'transfer'
              ? 'bg-[#0A1E3D] text-white shadow-xs'
              : 'text-[#475569]'
          }`}
        >
          Bank Transfer
        </button>
      </div>

      {subTab === 'smeplug' && (
        <section className="rounded-3xl bg-white border border-[#E1E8F0] p-6 text-center space-y-5">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Live SMEplug Balance</p>
            <p className="mt-1.5 text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#0A1E3D]">
              {vtuStatus.configured
                ? liveBalance === null
                  ? balanceLoading
                    ? 'Loading...'
                    : '—'
                  : formatNairaExact(liveBalance)
                : 'Not Connected'}
            </p>
            <div className="mx-auto mt-2.5 h-[2px] w-10 rounded-full bg-[#C9971A]" />
            <p className="mt-2 text-xs text-[#64748B]">
              {vtuStatus.configured
                ? 'Synced directly from your SMEplug wallet'
                : 'Add SMEPLUG_API_KEY in Secrets'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onRefreshBalance}
              disabled={balanceLoading}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#EAF0F8] text-[#0A1E3D] text-xs font-bold hover:bg-[#DCE6F3] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${balanceLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <a
              href="https://smeplug.ng/dashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-xs font-bold hover:bg-[#12305E]"
            >
              <span>Open SMEplug</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#EAB308]" />
            </a>
          </div>

          {/* Direct quick account strip */}
          <div className="pt-4 border-t border-[#EEF2F6] flex items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#64748B]">{activeBankName}</p>
              <p className="text-sm font-bold font-mono tabular-nums text-[#0F172A]">
                {activeAccountNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#EAF0F8] text-[#0A1E3D] text-xs font-bold hover:bg-[#DCE6F3] cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {!vtuStatus.configured && (
            <form
              onSubmit={handlePreviewCredit}
              className="pt-5 border-t border-[#EEF2F6] text-left space-y-3"
            >
              <p className="text-xs font-semibold text-[#475569]">Preview Balance</p>
              <div className="grid grid-cols-4 gap-2">
                {PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(String(amt))}
                    className={`min-h-[38px] rounded-xl text-xs font-mono font-semibold cursor-pointer ${
                      Number(amountInput) === amt
                        ? 'bg-[#0A1E3D] text-white'
                        : 'bg-[#EAF0F8] text-[#0F172A]'
                    }`}
                  >
                    ₦{amt}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={50}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] font-mono tabular-nums text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A1E3D]/25"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Adding...' : 'Add Preview Balance'}
              </button>
            </form>
          )}
        </section>
      )}

      {subTab === 'transfer' && (
        <section className="space-y-4">
          <p className="text-xs text-[#475569] text-center">
            Transfer to fund your SMEplug wallet.
          </p>

          <div className="rounded-3xl bg-white border border-[#E1E8F0] overflow-hidden">
            <div className="h-1 bg-gradient-to-r from-[#0A1E3D] via-[#C9971A] to-[#0A1E3D]" />
            <div className="p-6 text-center">
              <p className="text-xs font-medium text-[#64748B]">Account Number</p>
              <p className="mt-2 text-3xl font-bold font-mono tabular-nums tracking-wider text-[#0A1E3D]">
                {activeAccountNumber}
              </p>

              <p className="mt-4 text-xs text-[#64748B]">Bank</p>
              <p className="mt-0.5 text-sm font-bold text-[#0F172A]">{activeBankName}</p>

              {!hasCustomBank && (
                <p className="mt-1 text-xs font-semibold text-[#A16207]">
                  {DEFAULT_SMEPLUG_BANK.opayHint}
                </p>
              )}

              <p className="mt-3 text-xs text-[#64748B]">Account Name</p>
              <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                {activeAccountName}
              </p>

              <p className="mt-3 text-[11px] text-[#64748B]">
                Deposit fees are charged by SMEplug / bank, not this app.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] rounded-xl bg-[#EAF0F8] text-[#0A1E3D] text-xs font-bold hover:bg-[#DCE6F3] cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#0F766E]" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied' : 'Copy Number'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-xs font-bold hover:bg-[#12305E] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#EAB308]" />
                  <span>Share Info</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onGoToProfile}
                className="mt-4 text-xs font-semibold text-[#475569] hover:text-[#0A1E3D] underline-offset-4 hover:underline cursor-pointer"
              >
                Edit Bank Details
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
