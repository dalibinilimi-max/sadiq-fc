import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNaira, formatPhoneDisplay } from '../data/plans';
import type { TransactionRecord } from '../types';
import { NetworkBadge } from './NetworkBadge';

interface Props {
  transactions: TransactionRecord[];
  onBack: () => void;
  onSelectReceipt: (tx: TransactionRecord) => void;
}

export const HistoryView: React.FC<Props> = ({ transactions, onBack, onSelectReceipt }) => {
  const [filter, setFilter] = useState<'all' | 'data_purchase' | 'wallet_credit'>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return transactions;
    return transactions.filter((tx) => tx.type === filter);
  }, [transactions, filter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#0F172A] hover:bg-[#EAF0F8] cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold text-[#0F172A]">History</h1>
        <div className="w-10" />
      </div>

      <div className="flex items-center gap-2">
        {(
          [
            ['all', 'All'],
            ['data_purchase', 'Data'],
            ['wallet_credit', 'Funding'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filter === key
                ? 'bg-[#0A1E3D] text-white'
                : 'bg-white border border-[#E1E8F0] text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="rounded-2xl bg-white border border-[#E1E8F0] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-[#64748B]">No transactions yet.</p>
        ) : (
          <ul className="divide-y divide-[#EEF2F6]">
            {filtered.map((tx) => {
              const isCredit = tx.type === 'wallet_credit';
              const dateStr = new Date(tx.createdAtMs).toLocaleDateString('en-NG', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onSelectReceipt(tx)}
                    className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <NetworkBadge network={tx.network} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">{tx.planName}</p>
                        <p className="text-xs text-[#64748B] truncate">
                          {tx.phone ? `${formatPhoneDisplay(tx.phone)} · ` : ''}
                          {dateStr}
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
