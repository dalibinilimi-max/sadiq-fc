import React, { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Clock, Copy, Share2, X } from 'lucide-react';
import { formatNairaExact, formatPhoneDisplay } from '../data/plans';
import type { TransactionRecord } from '../types';
import { NetworkBadge } from './NetworkBadge';

interface Props {
  tx: TransactionRecord;
  onClose: () => void;
}

export const ReceiptModal: React.FC<Props> = ({ tx, onClose }) => {
  const [copied, setCopied] = useState(false);

  const dateStr = new Date(tx.createdAtMs).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(tx.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleShare = async () => {
    const text = [
      'DR. SADIQ DATA Receipt',
      tx.planName,
      tx.phone ? formatPhoneDisplay(tx.phone) : '',
      formatNairaExact(tx.amount),
      `Ref: ${tx.reference}`,
      dateStr,
    ]
      .filter(Boolean)
      .join('\n');

    if (navigator.share) {
      try {
        await navigator.share({ title: 'DR. SADIQ DATA Receipt', text });
      } catch {
        // cancelled
      }
    } else {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const statusColor =
    tx.status === 'failed'
      ? 'text-[#B91C1C]'
      : tx.status === 'pending'
        ? 'text-[#A16207]'
        : 'text-[#0F766E]';

  const StatusIcon =
    tx.status === 'failed' ? AlertCircle : tx.status === 'pending' ? Clock : CheckCircle2;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0A1E3D]/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="sheet-enter w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#0A1E3D] via-[#C9971A] to-[#0A1E3D]" />
        <div className="flex items-center justify-between px-6 pt-4 pb-2">
          <span className="text-sm font-bold text-[#0F172A]">Receipt</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[#475569] hover:bg-[#EAF0F8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6">
          <div className="flex flex-col items-center text-center pt-1 pb-5 border-b border-[#EEF2F6]">
            <div className={`mb-2 flex items-center gap-1.5 ${statusColor}`}>
              <StatusIcon className="w-5 h-5" />
              <span className="text-xs font-bold capitalize">{tx.status}</span>
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
              {tx.type === 'wallet_credit' ? '+' : ''}{formatNairaExact(tx.amount)}
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm">
              <NetworkBadge network={tx.network} size="sm" />
              <span className="font-semibold text-[#0F172A]">{tx.planName}</span>
            </div>
          </div>

          <dl className="divide-y divide-[#EEF2F6] text-sm mt-1">
            {tx.phone && (
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#64748B]">Phone</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {formatPhoneDisplay(tx.phone)}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between py-3 gap-4">
              <dt className="text-[#64748B] shrink-0">Reference</dt>
              <dd className="font-mono text-xs text-[#0F172A] truncate">{tx.reference}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-[#64748B]">Date</dt>
              <dd className="text-xs font-medium text-[#0F172A]">{dateStr}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-[#64748B]">Mode</dt>
              <dd className="text-xs font-semibold text-[#0A1E3D]">
                {tx.deliveryMode === 'live_api' ? 'SMEplug Live' : 'Preview'}
              </dd>
            </div>
          </dl>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#EAF0F8] text-[#0A1E3D] text-xs font-bold hover:bg-[#DCE6F3] cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-[#0F766E]" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy Ref'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#0A1E3D] text-white text-xs font-bold hover:bg-[#12305E] cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#EAB308]" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
