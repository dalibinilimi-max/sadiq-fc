import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { NIGERIAN_PHONE_REGEX, generateReference } from '../data/plans';
import type {
  AppMode,
  CustomPrice,
  DataPlan,
  Language,
  NetworkId,
  TransactionRecord,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeSafeId(prefix: string): string {
  const raw = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function getEffectivePricing(
  plan: DataPlan,
  customPrices: Record<string, CustomPrice>,
  mode: AppMode,
  defaultMarkupNgn: number
): { wholesaleCost: number; sellingPrice: number; profit: number; retailSavings: number } {
  const override = customPrices[plan.id];
  const wholesaleCost = override ? override.wholesalePrice : plan.wholesalePrice;
  const sellingPrice =
    mode === 'personal'
      ? wholesaleCost
      : override
        ? override.resellerPrice
        : wholesaleCost + Math.max(0, Math.round(defaultMarkupNgn));
  const profit = mode === 'reseller' ? Math.max(0, sellingPrice - wholesaleCost) : 0;
  const retailSavings = Math.max(0, plan.retailRefPrice - sellingPrice);
  return { wholesaleCost, sellingPrice, profit, retailSavings };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: user.uid,
        displayName: String(d.displayName || user.displayName || 'DR. SADIQ DATA User'),
        email: String(d.email || user.email || ''),
        walletBalance: Number(d.walletBalance ?? 0),
        mode: d.mode === 'reseller' ? 'reseller' : 'personal',
        language: d.language === 'en' ? 'en' : 'ha',
        defaultMarkupNgn: Number(d.defaultMarkupNgn ?? 30),
        bankName: typeof d.bankName === 'string' ? d.bankName : '',
        accountNumber: typeof d.accountNumber === 'string' ? d.accountNumber : '',
        accountName: typeof d.accountName === 'string' ? d.accountName : '',
      };
    }

    const displayName = (user.displayName || user.email?.split('@')[0] || 'DR. SADIQ DATA User').slice(0, 80);
    const email = (user.email || '').slice(0, 160);
    const initial: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      email,
      walletBalance: 0,
      mode: 'personal',
      language: 'en',
      defaultMarkupNgn: 30,
      bankName: '',
      accountNumber: '',
      accountName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initial);
    return {
      uid: user.uid,
      displayName,
      email,
      walletBalance: 0,
      mode: 'personal',
      language: 'en',
      defaultMarkupNgn: 30,
      bankName: '',
      accountNumber: '',
      accountName: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateProfileSettings(
  uid: string,
  updates: {
    displayName?: string;
    mode?: AppMode;
    language?: Language;
    defaultMarkupNgn?: number;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    payload.displayName = updates.displayName.trim().slice(0, 80) || 'SaukiData User';
  }
  if (updates.mode !== undefined) payload.mode = updates.mode;
  if (updates.language !== undefined) payload.language = updates.language;
  if (updates.defaultMarkupNgn !== undefined) {
    payload.defaultMarkupNgn = Math.max(0, Math.min(5000, Math.round(updates.defaultMarkupNgn)));
  }
  if (updates.bankName !== undefined) payload.bankName = updates.bankName.trim().slice(0, 80);
  if (updates.accountNumber !== undefined) payload.accountNumber = updates.accountNumber.replace(/\D/g, '').slice(0, 20);
  if (updates.accountName !== undefined) payload.accountName = updates.accountName.trim().slice(0, 100);

  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addSavedNumber(
  uid: string,
  input: { label: string; phone: string; network: NetworkId }
): Promise<void> {
  const cleanPhone = input.phone.replace(/\D/g, '');
  if (!NIGERIAN_PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Invalid phone number');
  }
  const id = makeSafeId('num');
  const path = `users/${uid}/savedNumbers/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedNumbers', id), {
      ownerId: uid,
      label: input.label.trim().slice(0, 50) || cleanPhone,
      phone: cleanPhone,
      network: input.network,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSavedNumber(uid: string, numberId: string): Promise<void> {
  const path = `users/${uid}/savedNumbers/${numberId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedNumbers', numberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordWalletCredit(
  uid: string,
  amount: number,
  note: string
): Promise<TransactionRecord> {
  const rounded = Math.round(amount);
  if (!Number.isFinite(rounded) || rounded <= 0 || rounded > 10000000) {
    throw new Error('Invalid credit amount');
  }
  const txId = makeSafeId('tx');
  const reference = generateReference('FD');
  const cleanNote = (note.trim() || 'Zero-fee bank transfer credit').slice(0, 160);
  const userRef = doc(db, 'users', uid);
  const txRef = doc(collection(db, 'users', uid, 'transactions'), txId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Profile not found');
      }
      const current = Number(userSnap.data().walletBalance ?? 0);
      const next = Math.min(100000000, current + rounded);
      tx.update(userRef, {
        walletBalance: next,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        ownerId: uid,
        reference,
        type: 'wallet_credit',
        network: 'WALLET',
        planName: 'Wallet Funding',
        planType: 'FUNDING',
        phone: '',
        amount: rounded,
        wholesaleCost: 0,
        profit: 0,
        fee: 0,
        deliveryMode: 'preview_ledger',
        status: 'completed',
        note: cleanNote,
        createdAt: serverTimestamp(),
      });
    });

    return {
      id: txId,
      ownerId: uid,
      reference,
      type: 'wallet_credit',
      network: 'WALLET',
      planName: 'Wallet Funding',
      planType: 'FUNDING',
      phone: '',
      amount: rounded,
      wholesaleCost: 0,
      profit: 0,
      fee: 0,
      deliveryMode: 'preview_ledger',
      status: 'completed',
      note: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
  }
}

export async function recordDataPurchase(
  uid: string,
  params: {
    network: NetworkId;
    phone: string;
    plan: DataPlan;
    amount: number;
    wholesaleCost: number;
    profit: number;
    deliveryMode: 'live_api' | 'preview_ledger';
    note: string;
    reference: string;
  }
): Promise<TransactionRecord> {
  const cleanPhone = params.phone.replace(/\D/g, '');
  if (!NIGERIAN_PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Invalid phone number');
  }
  const txId = makeSafeId('tx');
  const userRef = doc(db, 'users', uid);
  const txRef = doc(collection(db, 'users', uid, 'transactions'), txId);
  const planName = `${params.network} ${params.plan.size} ${params.plan.type}`.slice(0, 80);
  const cleanNote = params.note.trim().slice(0, 160);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Profile not found');
      }
      const current = Number(userSnap.data().walletBalance ?? 0);
      if (current < params.amount) {
        throw new Error('INSUFFICIENT_BALANCE');
      }
      tx.update(userRef, {
        walletBalance: current - params.amount,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        ownerId: uid,
        reference: params.reference,
        type: 'data_purchase',
        network: params.network,
        planName,
        planType: params.plan.type,
        phone: cleanPhone,
        amount: Math.round(params.amount),
        wholesaleCost: Math.round(params.wholesaleCost),
        profit: Math.round(params.profit),
        fee: 0,
        deliveryMode: params.deliveryMode,
        status: 'completed',
        note: cleanNote,
        createdAt: serverTimestamp(),
      });
    });

    return {
      id: txId,
      ownerId: uid,
      reference: params.reference,
      type: 'data_purchase',
      network: params.network,
      planName,
      planType: params.plan.type,
      phone: cleanPhone,
      amount: Math.round(params.amount),
      wholesaleCost: Math.round(params.wholesaleCost),
      profit: Math.round(params.profit),
      fee: 0,
      deliveryMode: params.deliveryMode,
      status: 'completed',
      note: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
  }
}

export async function recordLiveDataReceipt(
  uid: string,
  params: {
    network: NetworkId;
    phone: string;
    plan: DataPlan;
    amount: number;
    wholesaleCost: number;
    profit: number;
    status: 'completed' | 'pending' | 'failed';
    note: string;
    reference: string;
  }
): Promise<TransactionRecord> {
  const cleanPhone = params.phone.replace(/\D/g, '');
  if (!NIGERIAN_PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Invalid phone number');
  }
  const txId = makeSafeId('tx');
  const planName = `${params.network} ${params.plan.size} ${params.plan.type}`.slice(0, 80);
  const cleanNote = params.note.trim().slice(0, 160);
  const safeRef = params.reference.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || generateReference('DT');

  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), {
      ownerId: uid,
      reference: safeRef,
      type: 'data_purchase',
      network: params.network,
      planName,
      planType: params.plan.type,
      phone: cleanPhone,
      amount: Math.round(params.amount),
      wholesaleCost: Math.round(params.wholesaleCost),
      profit: Math.round(params.profit),
      fee: 0,
      deliveryMode: 'live_api',
      status: params.status,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });

    return {
      id: txId,
      ownerId: uid,
      reference: safeRef,
      type: 'data_purchase',
      network: params.network,
      planName,
      planType: params.plan.type,
      phone: cleanPhone,
      amount: Math.round(params.amount),
      wholesaleCost: Math.round(params.wholesaleCost),
      profit: Math.round(params.profit),
      fee: 0,
      deliveryMode: 'live_api',
      status: params.status,
      note: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/transactions/${txId}`);
  }
}

export async function recordLiveAirtimeReceipt(
  uid: string,
  params: {
    network: NetworkId;
    phone: string;
    amount: number;
    status: 'completed' | 'pending' | 'failed';
    deliveryMode: 'live_api' | 'preview_ledger';
    note: string;
    reference: string;
  }
): Promise<TransactionRecord> {
  const cleanPhone = params.phone.replace(/\D/g, '');
  if (!NIGERIAN_PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Invalid phone number');
  }
  const rounded = Math.round(params.amount);
  const txId = makeSafeId('tx');
  const planName = `${params.network} ₦${rounded} Airtime`.slice(0, 80);
  const cleanNote = params.note.trim().slice(0, 160);
  const safeRef = params.reference.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || generateReference('AT');

  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), {
      ownerId: uid,
      reference: safeRef,
      type: 'data_purchase',
      network: params.network,
      planName,
      planType: 'GIFTING',
      phone: cleanPhone,
      amount: rounded,
      wholesaleCost: rounded,
      profit: 0,
      fee: 0,
      deliveryMode: params.deliveryMode,
      status: params.status,
      note: cleanNote,
      createdAt: serverTimestamp(),
    });

    return {
      id: txId,
      ownerId: uid,
      reference: safeRef,
      type: 'data_purchase',
      network: params.network,
      planName,
      planType: 'GIFTING',
      phone: cleanPhone,
      amount: rounded,
      wholesaleCost: rounded,
      profit: 0,
      fee: 0,
      deliveryMode: params.deliveryMode,
      status: params.status,
      note: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/transactions/${txId}`);
  }
}

export async function upsertCustomPrice(
  uid: string,
  planId: string,
  wholesalePrice: number,
  resellerPrice: number
): Promise<void> {
  const safePlanId = planId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const path = `users/${uid}/customPrices/${safePlanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'customPrices', safePlanId), {
      ownerId: uid,
      planId: safePlanId,
      wholesalePrice: Math.max(10, Math.min(500000, Math.round(wholesalePrice))),
      resellerPrice: Math.max(10, Math.min(500000, Math.round(resellerPrice))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function resetCustomPrice(uid: string, planId: string): Promise<void> {
  const safePlanId = planId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const path = `users/${uid}/customPrices/${safePlanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customPrices', safePlanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
