import type { DataPlan, NetworkId } from '../types';

export const NETWORK_META: Record<
  NetworkId,
  {
    name: string;
    short: string;
    bg: string;
    fg: string;
    ring: string;
    softBg: string;
    prefixes: string[];
  }
> = {
  MTN: {
    name: 'MTN Nigeria',
    short: 'MTN',
    bg: '#FFCB05',
    fg: '#1A1A00',
    ring: '#E6B400',
    softBg: '#FFF9DE',
    prefixes: [
      '0803', '0806', '0703', '0706', '0813', '0816', '0810', '0814',
      '0903', '0906', '0913', '0916', '07025', '07026', '0704',
    ],
  },
  AIRTEL: {
    name: 'Airtel Nigeria',
    short: 'Airtel',
    bg: '#E40000',
    fg: '#FFFFFF',
    ring: '#C40000',
    softBg: '#FDECEC',
    prefixes: [
      '0802', '0808', '0708', '0812', '0701', '0902', '0901', '0904',
      '0907', '0912', '0911',
    ],
  },
  GLO: {
    name: 'Globacom (Glo)',
    short: 'Glo',
    bg: '#009E49',
    fg: '#FFFFFF',
    ring: '#007E3A',
    softBg: '#E6F5EC',
    prefixes: ['0805', '0807', '0705', '0815', '0811', '0905', '0915'],
  },
  '9MOBILE': {
    name: '9mobile',
    short: '9mobile',
    bg: '#00573F',
    fg: '#D6E800',
    ring: '#004230',
    softBg: '#E7F1EE',
    prefixes: ['0809', '0818', '0817', '0909', '0908'],
  },
};

export const NETWORK_ORDER: NetworkId[] = ['MTN', 'AIRTEL', 'GLO', '9MOBILE'];

export const NIGERIAN_PHONE_REGEX = /^0[7-9][0-1][0-9]{8}$/;

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits.slice(0, 11);
}

export function formatPhoneDisplay(phone: string): string {
  const clean = phone.replace(/\D/g, '');
  if (clean.length <= 4) return clean;
  if (clean.length <= 7) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
  return `${clean.slice(0, 4)} ${clean.slice(4, 7)} ${clean.slice(7, 11)}`;
}

export function detectNetworkFromPhone(phone: string): NetworkId | null {
  const clean = normalizePhone(phone);
  if (clean.length < 4) return null;
  const p5 = clean.slice(0, 5);
  const p4 = clean.slice(0, 4);
  for (const net of NETWORK_ORDER) {
    if (NETWORK_META[net].prefixes.includes(p5)) return net;
  }
  for (const net of NETWORK_ORDER) {
    if (NETWORK_META[net].prefixes.includes(p4)) return net;
  }
  return null;
}

export function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function formatNairaExact(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateReference(prefix = 'SD'): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `${prefix}-${ts}-${rand}`;
}

// Benchmark Nigerian wholesale SME / CG / Gifting data prices (owner can customize per plan)
export const DATA_PLANS: DataPlan[] = [
  // MTN
  { id: 'mtn-sme-500mb', network: 'MTN', type: 'SME', size: '500 MB', sizeMb: 500, validityDays: 30, wholesalePrice: 140, retailRefPrice: 300, providerCode: 'MTN_SME_500MB' },
  { id: 'mtn-sme-1gb', network: 'MTN', type: 'SME', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 265, retailRefPrice: 500, providerCode: 'MTN_SME_1GB' },
  { id: 'mtn-sme-2gb', network: 'MTN', type: 'SME', size: '2 GB', sizeMb: 2048, validityDays: 30, wholesalePrice: 530, retailRefPrice: 1000, providerCode: 'MTN_SME_2GB' },
  { id: 'mtn-sme-3gb', network: 'MTN', type: 'SME', size: '3 GB', sizeMb: 3072, validityDays: 30, wholesalePrice: 795, retailRefPrice: 1500, providerCode: 'MTN_SME_3GB' },
  { id: 'mtn-sme-5gb', network: 'MTN', type: 'SME', size: '5 GB', sizeMb: 5120, validityDays: 30, wholesalePrice: 1325, retailRefPrice: 2500, providerCode: 'MTN_SME_5GB' },
  { id: 'mtn-sme-10gb', network: 'MTN', type: 'SME', size: '10 GB', sizeMb: 10240, validityDays: 30, wholesalePrice: 2650, retailRefPrice: 4500, providerCode: 'MTN_SME_10GB' },
  { id: 'mtn-cg-1gb', network: 'MTN', type: 'CG', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 290, retailRefPrice: 550, providerCode: 'MTN_CG_1GB' },
  { id: 'mtn-cg-2gb', network: 'MTN', type: 'CG', size: '2 GB', sizeMb: 2048, validityDays: 30, wholesalePrice: 580, retailRefPrice: 1100, providerCode: 'MTN_CG_2GB' },
  { id: 'mtn-cg-5gb', network: 'MTN', type: 'CG', size: '5 GB', sizeMb: 5120, validityDays: 30, wholesalePrice: 1450, retailRefPrice: 2600, providerCode: 'MTN_CG_5GB' },
  { id: 'mtn-gift-1500mb', network: 'MTN', type: 'GIFTING', size: '1.5 GB', sizeMb: 1536, validityDays: 30, wholesalePrice: 960, retailRefPrice: 1200, providerCode: 'MTN_GIFT_1500' },
  { id: 'mtn-gift-4500mb', network: 'MTN', type: 'GIFTING', size: '4.5 GB', sizeMb: 4608, validityDays: 30, wholesalePrice: 1920, retailRefPrice: 2400, providerCode: 'MTN_GIFT_4500' },

  // AIRTEL
  { id: 'airtel-cg-500mb', network: 'AIRTEL', type: 'CG', size: '500 MB', sizeMb: 500, validityDays: 30, wholesalePrice: 150, retailRefPrice: 300, providerCode: 'AIRTEL_CG_500MB' },
  { id: 'airtel-cg-1gb', network: 'AIRTEL', type: 'CG', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 280, retailRefPrice: 500, providerCode: 'AIRTEL_CG_1GB' },
  { id: 'airtel-cg-2gb', network: 'AIRTEL', type: 'CG', size: '2 GB', sizeMb: 2048, validityDays: 30, wholesalePrice: 560, retailRefPrice: 1000, providerCode: 'AIRTEL_CG_2GB' },
  { id: 'airtel-cg-5gb', network: 'AIRTEL', type: 'CG', size: '5 GB', sizeMb: 5120, validityDays: 30, wholesalePrice: 1400, retailRefPrice: 2500, providerCode: 'AIRTEL_CG_5GB' },
  { id: 'airtel-cg-10gb', network: 'AIRTEL', type: 'CG', size: '10 GB', sizeMb: 10240, validityDays: 30, wholesalePrice: 2800, retailRefPrice: 4500, providerCode: 'AIRTEL_CG_10GB' },
  { id: 'airtel-sme-1gb', network: 'AIRTEL', type: 'SME', size: '1 GB', sizeMb: 1024, validityDays: 7, wholesalePrice: 240, retailRefPrice: 400, providerCode: 'AIRTEL_SME_1GB' },
  { id: 'airtel-sme-3gb', network: 'AIRTEL', type: 'SME', size: '3 GB', sizeMb: 3072, validityDays: 30, wholesalePrice: 820, retailRefPrice: 1500, providerCode: 'AIRTEL_SME_3GB' },
  { id: 'airtel-gift-1500mb', network: 'AIRTEL', type: 'GIFTING', size: '1.5 GB', sizeMb: 1536, validityDays: 30, wholesalePrice: 970, retailRefPrice: 1200, providerCode: 'AIRTEL_GIFT_1500' },

  // GLO
  { id: 'glo-cg-500mb', network: 'GLO', type: 'CG', size: '500 MB', sizeMb: 500, validityDays: 30, wholesalePrice: 145, retailRefPrice: 300, providerCode: 'GLO_CG_500MB' },
  { id: 'glo-cg-1gb', network: 'GLO', type: 'CG', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 270, retailRefPrice: 500, providerCode: 'GLO_CG_1GB' },
  { id: 'glo-cg-2gb', network: 'GLO', type: 'CG', size: '2 GB', sizeMb: 2048, validityDays: 30, wholesalePrice: 540, retailRefPrice: 1000, providerCode: 'GLO_CG_2GB' },
  { id: 'glo-cg-3gb', network: 'GLO', type: 'CG', size: '3 GB', sizeMb: 3072, validityDays: 30, wholesalePrice: 810, retailRefPrice: 1500, providerCode: 'GLO_CG_3GB' },
  { id: 'glo-cg-5gb', network: 'GLO', type: 'CG', size: '5 GB', sizeMb: 5120, validityDays: 30, wholesalePrice: 1350, retailRefPrice: 2500, providerCode: 'GLO_CG_5GB' },
  { id: 'glo-cg-10gb', network: 'GLO', type: 'CG', size: '10 GB', sizeMb: 10240, validityDays: 30, wholesalePrice: 2700, retailRefPrice: 4000, providerCode: 'GLO_CG_10GB' },
  { id: 'glo-gift-2gb', network: 'GLO', type: 'GIFTING', size: '2.5 GB', sizeMb: 2560, validityDays: 30, wholesalePrice: 950, retailRefPrice: 1000, providerCode: 'GLO_GIFT_2500' },

  // 9MOBILE
  { id: '9m-sme-500mb', network: '9MOBILE', type: 'SME', size: '500 MB', sizeMb: 500, validityDays: 30, wholesalePrice: 115, retailRefPrice: 300, providerCode: '9M_SME_500MB' },
  { id: '9m-sme-1gb', network: '9MOBILE', type: 'SME', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 210, retailRefPrice: 500, providerCode: '9M_SME_1GB' },
  { id: '9m-sme-2gb', network: '9MOBILE', type: 'SME', size: '2 GB', sizeMb: 2048, validityDays: 30, wholesalePrice: 420, retailRefPrice: 1000, providerCode: '9M_SME_2GB' },
  { id: '9m-sme-5gb', network: '9MOBILE', type: 'SME', size: '5 GB', sizeMb: 5120, validityDays: 30, wholesalePrice: 1050, retailRefPrice: 2000, providerCode: '9M_SME_5GB' },
  { id: '9m-cg-1gb', network: '9MOBILE', type: 'CG', size: '1 GB', sizeMb: 1024, validityDays: 30, wholesalePrice: 250, retailRefPrice: 500, providerCode: '9M_CG_1GB' },
  { id: '9m-cg-3gb', network: '9MOBILE', type: 'CG', size: '3 GB', sizeMb: 3072, validityDays: 30, wholesalePrice: 750, retailRefPrice: 1500, providerCode: '9M_CG_3GB' },
];
