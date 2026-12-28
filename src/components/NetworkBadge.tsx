import React from 'react';
import { Wallet } from 'lucide-react';
import { NETWORK_META } from '../data/plans';
import type { NetworkId } from '../types';

interface Props {
  network: NetworkId | 'WALLET';
  size?: 'sm' | 'md' | 'lg';
}

export const NetworkBadge: React.FC<Props> = ({ network, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[10px]'
      : size === 'lg'
        ? 'w-11 h-11 text-xs'
        : 'w-9 h-9 text-[10px]';

  if (network === 'WALLET') {
    return (
      <div
        className={`${dims} rounded-full bg-[#EAF0F8] text-[#0A1E3D] flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <Wallet className="w-4 h-4" />
      </div>
    );
  }

  const meta = NETWORK_META[network];
  const label = network === '9MOBILE' ? '9m' : network === 'AIRTEL' ? 'Air' : network === 'GLO' ? 'Glo' : 'MTN';

  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-extrabold tracking-tight shrink-0`}
      style={{ backgroundColor: meta.bg, color: meta.fg }}
      aria-label={meta.name}
    >
      {label}
    </div>
  );
};
