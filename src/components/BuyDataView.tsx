import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  DATA_PLANS,
  NETWORK_META,
  NETWORK_ORDER,
  NIGERIAN_PHONE_REGEX,
  detectNetworkFromPhone,
  formatNairaExact,
  formatPhoneDisplay,
  generateReference,
  normalizePhone,
} from '../data/plans';
import {
  addSavedNumber,
  deleteSavedNumber,
  getEffectivePricing,
  recordDataPurchase,
  recordLiveDataReceipt,
  resetCustomPrice,
  upsertCustomPrice,
} from '../lib/store';
import type {
  CustomPrice,
  DataPlan,
  NetworkId,
  PlanType,
  SavedNumber,
  TransactionRecord,
  UserProfile,
  VtuDiagnostics,
  VtuStatus,
} from '../types';
import { NetworkBadge } from './NetworkBadge';

interface Props {
  profile: UserProfile;
  savedNumbers: SavedNumber[];
  customPrices: Record<string, CustomPrice>;
  vtuStatus: VtuStatus;
  diagnostics: VtuDiagnostics | null;
  livePlans: DataPlan[];
  plansLoading: boolean;
  plansError: string | null;
  smeplugMode: 'default' | 'wallet';
  liveBalance: number | null;
  balanceLoading: boolean;
  hideBalance: boolean;
  onToggleHide: () => void;
  onRefreshBalance: () => void;
  onRetryPlans: () => void;
  onBack: () => void;
  onGoToWallet: () => void;
  onGoToHistory: () => void;
  onGoToProfile: () => void;
  onReceipt: (tx: TransactionRecord) => void;
  onToast: (msg: string) => void;
}

export const BuyDataView: React.FC<Props> = ({
  profile,
  savedNumbers,
  customPrices,
  vtuStatus,
  diagnostics,
  livePlans,
  plansLoading,
  plansError,
  smeplugMode,
  liveBalance,
  balanceLoading,
  hideBalance,
  onToggleHide,
  onRefreshBalance,
  onRetryPlans,
  onBack,
  onGoToWallet,
  onGoToHistory,
  onGoToProfile,
  onReceipt,
  onToast,
}) => {
  const isLive = vtuStatus.configured;
  // Never silently fall back to benchmark DATA_PLANS when a live API is configured
  const catalogPlans = isLive ? livePlans : DATA_PLANS;
  const shownBalance = isLive ? liveBalance : profile.walletBalance;

  const [network, setNetwork] = useState<NetworkId>('MTN');
  const [phoneInput, setPhoneInput] = useState('');
  const [ported, setPorted] = useState(false);
  const [category, setCategory] = useState<'ALL' | PlanType>('ALL');
  const [confirmPlan, setConfirmPlan] = useState<DataPlan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Beneficiaries modal
  const [showSaved, setShowSaved] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [savingNumber, setSavingNumber] = useState(false);

  // Edit price modal
  const [editingPlan, setEditingPlan] = useState<DataPlan | null>(null);
  const [editWholesale, setEditWholesale] = useState('');
  const [editReseller, setEditReseller] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  const normalizedPhone = useMemo(() => normalizePhone(phoneInput), [phoneInput]);
  const isPhoneValid = NIGERIAN_PHONE_REGEX.test(normalizedPhone);

  const networkPlans = useMemo(() => {
    return catalogPlans
      .filter((p) => p.network === network)
      .sort((a, b) => a.wholesalePrice - b.wholesalePrice);
  }, [catalogPlans, network]);

  const availableCategories = useMemo(
    () => Array.from(new Set(networkPlans.map((p) => p.type))),
    [networkPlans]
  );

  const filteredPlans = useMemo(() => {
    if (category === 'ALL') return networkPlans;
    return networkPlans.filter((p) => p.type === category);
  }, [networkPlans, category]);

  const confirmPricing = confirmPlan
    ? getEffectivePricing(confirmPlan, customPrices, profile.mode, profile.defaultMarkupNgn)
    : null;

  const handlePhoneChange = (val: string) => {
    const digits = normalizePhone(val);
    setPhoneInput(digits);
    setErrorMsg(null);
    setErrorCode(null);
    const detected = detectNetworkFromPhone(digits);
    if (detected && detected !== network) {
      setNetwork(detected);
      setCategory('ALL');
    }
  };

  const handleSelectNetwork = (net: NetworkId) => {
    setNetwork(net);
    setCategory('ALL');
    setErrorMsg(null);
    setErrorCode(null);
  };

  const handlePickPlan = (plan: DataPlan) => {
    if (!isPhoneValid) {
      setErrorMsg('Enter an 11-digit phone number first.');
      setErrorCode(null);
      document.getElementById('phone-input')?.focus();
      return;
    }
    setErrorMsg(null);
    setErrorCode(null);
    setConfirmPlan(plan);
  };

  const handleConfirmPurchase = async (overrideMode?: 'default' | 'wallet') => {
    if (!confirmPlan || !confirmPricing || !isPhoneValid) return;
    setSubmitting(true);
    setErrorMsg(null);
    setErrorCode(null);

    const effectiveMode = overrideMode ?? smeplugMode;

    try {
      const reference = generateReference('DT');
      const res = await fetch('/api/vtu/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          network,
          phone: normalizedPhone,
          planId: confirmPlan.id,
          planCode: confirmPlan.providerCode,
          reference,
          amount: confirmPricing.sellingPrice,
          ported,
          smeplugMode: effectiveMode,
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
        setErrorMsg(data.error || 'Purchase failed. Try again.');
        setSubmitting(false);
        return;
      }

      const tx =
        data.mode === 'live_api'
          ? await recordLiveDataReceipt(profile.uid, {
              network,
              phone: normalizedPhone,
              plan: confirmPlan,
              amount: confirmPricing.sellingPrice,
              wholesaleCost: confirmPricing.wholesaleCost,
              profit: confirmPricing.profit,
              status: data.status || 'completed',
              note: data.message || 'Dispatched via SMEplug',
              reference: data.reference || reference,
            })
          : await recordDataPurchase(profile.uid, {
              network,
              phone: normalizedPhone,
              plan: confirmPlan,
              amount: confirmPricing.sellingPrice,
              wholesaleCost: confirmPricing.wholesaleCost,
              profit: confirmPricing.profit,
              deliveryMode: 'preview_ledger',
              note: 'Preview ledger',
              reference,
            });

      setConfirmPlan(null);
      if (data.mode === 'live_api') {
        onRefreshBalance();
      }
      onToast(data.status === 'pending' ? 'Order processing' : 'Data sent');
      onReceipt(tx);
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
        setErrorMsg('Insufficient balance.');
      } else {
        setErrorMsg('Could not complete order.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPhoneValid) return;
    setSavingNumber(true);
    try {
      await addSavedNumber(profile.uid, {
        label: saveLabel.trim() || `${NETWORK_META[network].short} ${normalizedPhone.slice(-4)}`,
        phone: normalizedPhone,
        network,
      });
      setSaveLabel('');
      setShowSaveForm(false);
      onToast('Saved');
    } catch {
      onToast('Save failed');
    } finally {
      setSavingNumber(false);
    }
  };

  const openEditPrice = (plan: DataPlan, e: React.MouseEvent) => {
    e.stopPropagation();
    const effective = getEffectivePricing(plan, customPrices, 'reseller', profile.defaultMarkupNgn);
    setEditingPlan(plan);
    setEditWholesale(String(effective.wholesaleCost));
    setEditReseller(String(effective.sellingPrice));
  };

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    const w = Number(editWholesale);
    const r = Number(editReseller);
    if (!Number.isFinite(w) || w < 10 || !Number.isFinite(r) || r < 10) return;
    setSavingPrice(true);
    try {
      await upsertCustomPrice(profile.uid, editingPlan.id, w, r);
      setEditingPlan(null);
      onToast('Price updated');
    } catch {
      onToast('Save failed');
    } finally {
      setSavingPrice(false);
    }
  };

  const handleResetPrice = async () => {
    if (!editingPlan) return;
    setSavingPrice(true);
    try {
      await resetCustomPrice(profile.uid, editingPlan.id);
      setEditingPlan(null);
      onToast('Price reset');
    } catch {
      onToast('Reset failed');
    } finally {
      setSavingPrice(false);
    }
  };

  const insufficient =
    !isLive && confirmPricing
      ? profile.walletBalance < confirmPricing.sellingPrice
      : isLive && liveBalance !== null && confirmPricing
        ? liveBalance < confirmPricing.wholesaleCost
        : false;

  const categoryLabel = (c: 'ALL' | PlanType) => {
    if (c === 'ALL') return 'All';
    if (c === 'CG') return 'Corporate';
    if (c === 'GIFTING') return 'Gifting';
    return 'SME';
  };

  return (
    <div className="space-y-5">
      {/* Sub-header */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-[#EAF0F8] cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A]">Buy Data</h1>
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

      {/* Clear SMEplug SIM warning if 0 devices linked */}
      {isLive && diagnostics?.simOnlyWarning && (
        <button
          type="button"
          onClick={onGoToProfile}
          className="w-full rounded-2xl bg-[#FDF6E3] border border-[#E5C97B] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FCF0CF] cursor-pointer"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#A16207] shrink-0 mt-0.5" />
            <p className="text-xs text-[#0F172A]">
              <span className="font-bold">0 SIM devices linked on SMEplug.</span>{' '}
              Tap to view setup.
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-[#A16207] shrink-0" />
        </button>
      )}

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
                onClick={() => handleSelectNetwork(net)}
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
          <label htmlFor="phone-input" className="text-xs font-semibold text-[#475569]">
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
          <Smartphone className="w-4 h-4 text-[#64748B] absolute left-4 pointer-events-none" />
          <input
            id="phone-input"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={formatPhoneDisplay(phoneInput)}
            onChange={(e) => handlePhoneChange(e.target.value)}
            placeholder="Enter Mobile Number"
            className="w-full min-h-[52px] pl-11 pr-12 rounded-2xl bg-white border border-[#E1E8F0] text-base font-mono tabular-nums font-medium text-[#0F172A] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0A1E3D]/25 focus:border-[#0A1E3D]"
          />
          {isPhoneValid && (
            <button
              type="button"
              onClick={() => setShowSaveForm(true)}
              aria-label="Save number"
              className="absolute right-2 w-9 h-9 rounded-xl flex items-center justify-center text-[#0A1E3D] hover:bg-[#EAF0F8] cursor-pointer"
            >
              <BookmarkPlus className="w-4 h-4" />
            </button>
          )}
        </div>

        {errorMsg && !confirmPlan && (
          <p className="mt-2 text-xs font-medium text-[#B91C1C]" role="alert">
            {errorMsg}
          </p>
        )}
      </section>

      {/* Data Category Tabs */}
      {availableCategories.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold text-[#475569] mb-2.5">Data Category</h2>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['ALL', ...availableCategories] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0A1E3D] text-white'
                      : 'bg-white border border-[#E1E8F0] text-[#0F172A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {categoryLabel(cat)}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Available Plans — Clean Vertical Rows with real plan details */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold text-[#475569]">Available Plans</h2>
          <span className="text-[11px] font-medium text-[#64748B]">
            {plansLoading ? 'Loading...' : `${filteredPlans.length} plans`}
          </span>
        </div>

        {isLive && plansLoading && catalogPlans.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E1E8F0] py-10 text-center text-sm text-[#475569]">
            Loading live plans...
          </div>
        ) : isLive && plansError && catalogPlans.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E1E8F0] p-6 text-center space-y-3">
            <p className="text-sm text-[#B91C1C] font-medium">{plansError}</p>
            <button
              type="button"
              onClick={onRetryPlans}
              className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-xl bg-[#0A1E3D] text-white text-xs font-bold cursor-pointer"
            >
              Retry Plans
            </button>
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E1E8F0] py-10 text-center text-sm text-[#475569]">
            No plans available.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredPlans.map((plan) => {
              const pricing = getEffectivePricing(
                plan,
                customPrices,
                profile.mode,
                profile.defaultMarkupNgn
              );
              const detailLine = plan.planDetail
                ? plan.planDetail
                : `${plan.type} · ${plan.validityDays} ${plan.validityDays === 1 ? 'day' : 'days'}`;
              return (
                <div
                  key={plan.id}
                  className="w-full min-h-[72px] rounded-2xl bg-white border border-[#E1E8F0] px-4 py-3 flex items-center justify-between gap-2 hover:border-[#0A1E3D]/40 transition-all"
                >
                  <button
                    type="button"
                    onClick={() => handlePickPlan(plan)}
                    className="flex items-center justify-between gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <NetworkBadge network={plan.network} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F172A] leading-tight">
                          {plan.size}
                          <span className="ml-1.5 text-[11px] font-medium text-[#64748B]">
                            {plan.validityDays}d
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] truncate">
                          {detailLine}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-base font-bold font-mono tabular-nums text-[#0A1E3D]">
                        {formatNairaExact(pricing.sellingPrice)}
                      </p>
                      {profile.mode === 'reseller' && pricing.profit > 0 && (
                        <p className="text-[11px] font-mono tabular-nums text-[#A16207]">
                          +₦{pricing.profit}
                        </p>
                      )}
                    </div>
                  </button>

                  {profile.mode === 'reseller' && (
                    <button
                      type="button"
                      onClick={(e) => openEditPrice(plan, e)}
                      aria-label="Edit price"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#EAF0F8] cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0 pointer-events-none" />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirm Order Sheet */}
      {confirmPlan && confirmPricing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <div className="sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white overflow-hidden">
            <div className="h-1 bg-gradient-to-r from-[#0A1E3D] via-[#C9971A] to-[#0A1E3D]" />
            <div className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0F172A]">Confirm Purchase</h3>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmPlan(null);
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
                <div className="flex items-start justify-between py-3 gap-4">
                  <dt className="text-[#64748B] shrink-0">Plan</dt>
                  <dd className="font-semibold text-[#0F172A] text-right">
                    {confirmPlan.planDetail || `${confirmPlan.size} ${confirmPlan.type}`}
                    <span className="block text-xs font-normal text-[#64748B]">
                      {confirmPlan.type} · {confirmPlan.validityDays}{' '}
                      {confirmPlan.validityDays === 1 ? 'day' : 'days'}
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-[#64748B]">Amount</dt>
                  <dd className="text-lg font-bold font-mono tabular-nums text-[#0A1E3D]">
                    {formatNairaExact(confirmPricing.sellingPrice)}
                  </dd>
                </div>
              </dl>

              <label className="mt-3 flex items-center gap-2.5 text-xs text-[#475569] min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ported}
                  onChange={(e) => setPorted(e.target.checked)}
                  className="w-4 h-4 accent-[#0A1E3D] rounded"
                />
                <span>Ported number</span>
              </label>

              {insufficient && (
                <p className="mt-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  Insufficient balance. Fund wallet first.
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
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href="https://smeplug.ng/dashboard"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#0A1E3D] text-white font-bold"
                      >
                        <span>Open SMEplug</span>
                        <ExternalLink className="w-3 h-3 text-[#EAB308]" />
                      </a>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleConfirmPurchase('wallet')}
                        className="inline-flex items-center min-h-[34px] px-3 rounded-lg bg-white border border-[#C9971A] text-[#0A1E3D] font-bold cursor-pointer"
                      >
                        Try Wallet Mode
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                {insufficient ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmPlan(null);
                      onGoToWallet();
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] cursor-pointer"
                  >
                    Fund Wallet
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmPurchase()}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#EAB308]" />
                    <span>{submitting ? 'Sending...' : 'Confirm & Send'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setConfirmPlan(null);
                    setErrorMsg(null);
                    setErrorCode(null);
                  }}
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
                        setCategory('ALL');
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

      {/* Save Number Sheet */}
      {showSaveForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSaveNumber}
            className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">Save Number</h3>
              <button
                type="button"
                onClick={() => setShowSaveForm(false)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs font-mono tabular-nums text-[#64748B]">
              {NETWORK_META[network].short} · {formatPhoneDisplay(normalizedPhone)}
            </p>
            <input
              type="text"
              value={saveLabel}
              onChange={(e) => setSaveLabel(e.target.value)}
              maxLength={50}
              placeholder="Label (e.g. My Line)"
              autoFocus
              className="mt-3 w-full min-h-[48px] px-4 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A1E3D]/25 focus:border-[#0A1E3D]"
            />
            <button
              type="submit"
              disabled={savingNumber}
              className="mt-4 w-full min-h-[46px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] disabled:opacity-60 cursor-pointer"
            >
              Save
            </button>
          </form>
        </div>
      )}

      {/* Edit Price Sheet */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSavePrice}
            className="sheet-enter w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">Custom Price</h3>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              {NETWORK_META[editingPlan.network].short} {editingPlan.size} {editingPlan.type}
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#0F172A]">Cost (₦)</label>
                <input
                  type="number"
                  min={10}
                  max={500000}
                  value={editWholesale}
                  onChange={(e) => setEditWholesale(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#0F172A]">Selling Price (₦)</label>
                <input
                  type="number"
                  min={10}
                  max={500000}
                  value={editReseller}
                  onChange={(e) => setEditReseller(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] font-mono tabular-nums text-sm"
                />
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <button
                type="submit"
                disabled={savingPrice}
                className="w-full min-h-[44px] rounded-xl bg-[#0A1E3D] text-white text-sm font-semibold hover:bg-[#12305E] cursor-pointer"
              >
                Save Price
              </button>
              {customPrices[editingPlan.id] && (
                <button
                  type="button"
                  onClick={handleResetPrice}
                  className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
                >
                  Reset Default
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
