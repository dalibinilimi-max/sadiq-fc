import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Phone,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  NETWORK_META,
  NETWORK_ORDER,
  NIGERIAN_PHONE_REGEX,
  detectNetworkFromPhone,
  formatNairaExact,
  formatPhoneDisplay,
  generateReference,
  normalizePhone,
} from '../data/plans';
import { deleteSavedNumber, recordLiveAirtimeReceipt } from '../lib/store';
import type { NetworkId, SavedNumber, TransactionRecord, UserProfile, VtuStatus } from '../types';
import { NetworkBadge } from './NetworkBadge';

interface Props {
  profile: UserProfile;
  savedNumbers: SavedNumber[];
  vtuStatus: VtuStatus;
  liveBalance: number | null;
  balanceLoading: boolean;
  hideBalance: boolean;
  onToggleHide: () => void;
  onRefreshBalance: () => void;
  onBack: () => void;
  onGoToWallet: () => void;
  onGoToHistory: () => void;
  onReceipt: (tx: TransactionRecord) => void;
  onToast: (msg: string) => void;
}

const AMOUNT_PRESETS = [50, 100, 200, 500, 1000];

export const AirtimeView: React.FC<Props> = ({
  profile,
  savedNumbers,
  vtuStatus,
  liveBalance,
  balanceLoading,
  hideBalance,
  onToggleHide,
  onRefreshBalance,
  onBack,
  onGoToWallet,
  onGoToHistory,
  onReceipt,
  onToast,
}) => {
  const isLive = vtuStatus.configured;
  const shownBalance = isLive ? liveBalance : profile.walletBalance;

  const [network, setNetwork] = useState<NetworkId>('MTN');
  const [phoneInput, setPhoneInput] = useState('');
  const [amountInput, setAmountInput] = useState('50');
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const normalizedPhone = useMemo(() => normalizePhone(phoneInput), [phoneInput]);
  const isPhoneValid = NIGERIAN_PHONE_REGEX.test(normalizedPhone);
  const numericAmount = Number(amountInput);
  const isAmountValid = Number.isFinite(numericAmount) && numericAmount >= 50 && numericAmount <= 50000;

  const insufficient =
    isLive && liveBalance !== null && isAmountValid
      ? liveBalance < numericAmount
      : !isLive && isAmountValid
        ? profile.walletBalance < numericAmount
        : false;

  const handlePhoneChange = (val: string) => {
    const digits = normalizePhone(val);
    setPhoneInput(digits);
    setErrorMsg(null);
    setErrorCode(null);
    const detected = detectNetworkFromPhone(digits);
    if (detected && detected !== network) {
      setNetwork(detected);
    }
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPhoneValid) {
      setErrorMsg('Enter an 11-digit phone number.');
      return;
    }
    if (!isAmountValid) {
      setErrorMsg('Amount must be at least ₦50.');
      return;
    }
    setErrorMsg(null);
    setErrorCode(null);
    setShowConfirm(true);
  };

  const handleConfirmSend = async () => {
    if (!isPhoneValid || !isAmountValid) return;
    setSubmitting(true);
    setErrorMsg(null);
    setErrorCode(null);

    try {
      const reference = generateReference('AT');
      const res = await fetch('/api/vtu/airtime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          network,
          phone: normalizedPhone,
          amount: Math.round(numericAmount),
          reference,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        mode?: 'live_api' | 'preview_ledger';
        status?: 'completed' | 'pending' | 'failed';
        reference?: string;
        error?: string;
        message?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorCode(data.code || null);
        setErrorMsg(data.error || 'Airtime purchase failed.');
        setSubmitting(false);
        return;
      }

      const tx = await recordLiveAirtimeReceipt(profile.uid, {
        network,
        phone: normalizedPhone,
        amount: Math.round(numericAmount),
        status: data.status || 'completed',
        deliveryMode: data.mode === 'live_api' ? 'live_api' : 'preview_ledger',
        note: data.message || 'Airtime purchase',
        reference: data.reference || reference,
      });

      setShowConfirm(false);
      if (data.mode === 'live_api') {
        onRefreshBalance();
      }
      onToast(data.status === 'pending' ? 'Airtime processing' : 'Airtime sent');
      onReceipt(tx);
    } catch {
      setErrorMsg('Could not send airtime.');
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
        <h1 className="text-base font-bold text-[#0F172A]">Buy Airtime</h1>
        <button
          type="button"
          onClick={onGoToHistory}
          aria-label="History"
          className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#0A1E3D] hover:bg-[#EAF0F8] cursor-pointer"
        >
          <Clock className="w-5 h-5" />
        </button>
      </div>

      {/* Compact Navy + Gold Balance Banner */}
      <div className="relative rounded-2xl overflow-hidden bg-[#0A1E3D] px-5 py-4 text-white flex items-center justify-between gap-4">
        <img
          src="/src/assets/images/sadiq_navy_gold_bg_1798464178640.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06142A]/90 via-[#0A1E3D]/60 to-[#0A1E3D]/45" />
        <div className="relative z-10">
          <div className="flex items-center gap-2 text-xs text-[#E2E8F0]">
            <span>{isLive ? 'Available Balance' : 'Preview Balance'}</span>
            <button
              type="button"
              onClick={onToggleHide}
              aria-label={hideBalance ? 'Show balance' : 'Hide balance'}
              className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
            >
              {hideBalance ? (
                <Eye className="w-3.5 h-3.5 text-[#EAB308]" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-[#EAB308]" />
              )}
            </button>
          </div>
          <p className="mt-0.5 text-2xl font-bold font-mono tabular-nums">
            {hideBalance
              ? '₦••••••'
              : shownBalance === null
                ? balanceLoading
                  ? 'Loading...'
                  : '—'
                : formatNairaExact(shownBalance)}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshBalance}
          disabled={balanceLoading}
          aria-label="Refresh balance"
          className="relative z-10 w-11 h-11 rounded-xl bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${balanceLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <form onSubmit={handleContinue} className="space-y-5">
        {/* Select Network */}
        <section>
          <h2 className="text-xs font-semibold text-[#475569] mb-2.5">Select Network</h2>
          <div className="grid grid-cols-4 gap-2.5">
            {NETWORK_ORDER.map((net) => {
              const active = network === net;
              return (
                <button
                  key={net}
                  type="button"
                  onClick={() => setNetwork(net)}
                  className={`min-h-[78px] rounded-2xl bg-white flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'ring-2 ring-[#0A1E3D] border border-[#C9971A]'
                      : 'border border-[#E1E8F0] hover:bg-[#F8FAFC]'
                  }`}
                  aria-pressed={active}
                >
                  <NetworkBadge network={net} size="md" />
                  <span className="text-xs font-bold text-[#0F172A] whitespace-nowrap">
                    {NETWORK_META[net].short.toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Phone Number */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="airtime-phone" className="text-xs font-semibold text-[#475569]">
              Phone Number
            </label>
            <button
              type="button"
              onClick={() => setShowSaved(true)}
              className="text-xs font-bold text-[#0A1E3D] hover:text-[#12305E] flex items-center gap-0.5 cursor-pointer"
            >
              <span>Beneficiaries</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="relative flex items-center">
            <Phone className="w-4 h-4 text-[#64748B] absolute left-4 pointer-events-none" />
            <input
              id="airtime-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={formatPhoneDisplay(phoneInput)}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="Enter Mobile Number"
              className="w-full min-h-[52px] pl-11 pr-4 rounded-2xl bg-white border border-[#E1E8F0] text-base font-mono tabular-nums font-medium text-[#0F172A] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0A1E3D]/25 focus:border-[#0A1E3D]"
            />
          </div>
        </section>

        {/* Amount */}
        <section>
          <label htmlFor="airtime-amount" className="block text-xs font-semibold text-[#475569] mb-2">
            Amount (₦)
          </label>
          <div className="grid grid-cols-5 gap-2 mb-3">
            {AMOUNT_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setAmountInput(String(amt));
                  setErrorMsg(null);
                }}
                className={`min-h-[40px] rounded-xl text-xs font-bold font-mono tabular-nums cursor-pointer transition-colors ${
                  Number(amountInput) === amt
                    ? 'bg-[#0A1E3D] text-white'
                    : 'bg-white border border-[#E1E8F0] text-[#0F172A] hover:bg-[#EAF0F8]'
                }`}
              >
                ₦{amt}
              </button>
            ))}
          </div>
          <input
            id="airtime-amount"
            type="number"
            min={50}
            max={50000}
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              setErrorMsg(null);
            }}
            className="w-full min-h-[52px] px-4 rounded-2xl bg-white border border-[#E1E8F0] text-lg font-mono tabular-nums font-bold text-[#0A1E3D] focus:outline-none focus:ring-2 focus:ring-[#0A1E3D]/25 focus:border-[#0A1E3D]"
          />
        </section>

        {errorMsg && !showConfirm && (
          <p className="text-xs font-medium text-[#B91C1C]" role="alert">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[52px] rounded-2xl bg-[#0A1E3D] text-white text-sm font-bold hover:bg-[#12305E] transition-colors cursor-pointer"
        >
          Continue · {isAmountValid ? formatNairaExact(numericAmount) : '₦0.00'}
        </button>
      </form>

      {/* Confirm Airtime Sheet */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white overflow-hidden">
            <div className="h-1 bg-gradient-to-r from-[#0A1E3D] via-[#C9971A] to-[#0A1E3D]" />
            <div className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">Confirm Airtime</h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirm(false);
                    setErrorMsg(null);
                    setErrorCode(null);
                  }}
                  aria-label="Close"
                  className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <dl className="mt-4 divide-y divide-[#EEF2F6] text-sm">
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#64748B]">Network</dt>
                  <dd className="flex items-center gap-2 font-semibold text-[#0F172A]">
                    <NetworkBadge network={network} size="sm" />
                    <span>{NETWORK_META[network].short}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#64748B]">Phone</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                    {formatPhoneDisplay(normalizedPhone)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#64748B]">Amount</dt>
                  <dd className="text-lg font-bold font-mono tabular-nums text-[#0A1E3D]">
                    {formatNairaExact(numericAmount)}
                  </dd>
                </div>
              </dl>

              {insufficient && (
                <p className="mt-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  Insufficient balance.
                </p>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className={`mt-3 rounded-xl px-3.5 py-3 text-xs space-y-2 ${
                    errorCode === 'SIM_NOT_LINKED'
                      ? 'bg-[#FDF6E3] border border-[#E5C97B] text-[#0F172A]'
                      : 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
                  }`}
                >
                  <p className="font-semibold">{errorMsg}</p>
                  {errorCode === 'SIM_NOT_LINKED' && (
                    <a
                      href="https://smeplug.ng/dashboard"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#0A1E3D] text-white font-bold"
                    >
                      <span>Open SMEplug</span>
                      <ExternalLink className="w-3 h-3 text-[#EAB308]" />
                    </a>
                  )}
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                {insufficient ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowConfirm(false);
                      onGoToWallet();
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold cursor-pointer"
                  >
                    Fund Wallet
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmSend}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#EAB308]" />
                    <span>{submitting ? 'Sending...' : 'Confirm & Send'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirm(false)}
                  className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Beneficiaries Sheet */}
      {showSaved && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">Beneficiaries</h3>
              <button
                type="button"
                onClick={() => setShowSaved(false)}
                aria-label="Close"
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {savedNumbers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#64748B]">No saved numbers yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#EEF2F6] max-h-72 overflow-y-auto">
                {savedNumbers.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2.5 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneInput(item.phone);
                        setNetwork(item.network);
                        setShowSaved(false);
                      }}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <NetworkBadge network={item.network} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">{item.label}</p>
                        <p className="text-xs font-mono tabular-nums text-[#64748B]">
                          {formatPhoneDisplay(item.phone)}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSavedNumber(profile.uid, item.id)}
                      aria-label="Remove"
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
