export type NetworkId = 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE';
export type PlanType = 'SME' | 'CG' | 'GIFTING';
export type AppMode = 'personal' | 'reseller';
export type Language = 'ha' | 'en';
export type TabId = 'home' | 'buy' | 'airtime' | 'wallet' | 'history' | 'profile';

export interface DataPlan {
  id: string;
  network: NetworkId;
  type: PlanType;
  size: string;
  sizeMb: number;
  validityDays: number;
  wholesalePrice: number;
  retailRefPrice: number;
  providerCode: string;
  planDetail?: string;
  dispenseMethod?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  walletBalance: number;
  mode: AppMode;
  language: Language;
  defaultMarkupNgn: number;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

export interface SavedNumber {
  id: string;
  ownerId: string;
  label: string;
  phone: string;
  network: NetworkId;
}

export interface TransactionRecord {
  id: string;
  ownerId: string;
  reference: string;
  type: 'data_purchase' | 'wallet_credit';
  network: NetworkId | 'WALLET';
  planName: string;
  planType: 'SME' | 'CG' | 'GIFTING' | 'FUNDING';
  phone: string;
  amount: number;
  wholesaleCost: number;
  profit: number;
  fee: number;
  deliveryMode: 'live_api' | 'preview_ledger';
  status: 'completed' | 'pending' | 'failed';
  note: string;
  createdAtMs: number;
}

export interface CustomPrice {
  planId: string;
  wholesalePrice: number;
  resellerPrice: number;
}

export interface VtuStatus {
  configured: boolean;
  mode: 'live_api' | 'preview_ledger';
  providerName: string | null;
  environment?: 'live' | 'sandbox' | 'preview';
}

export interface VtuDiagnostics {
  configured: boolean;
  providerName: string | null;
  devicesCount: number;
  methodsSummary: Record<string, number>;
  simOnlyWarning: boolean;
}
