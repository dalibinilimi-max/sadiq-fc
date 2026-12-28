import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { attachFootballWsServer } from './src/server/gameServer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '64kb' }));

const ALLOWED_NETWORKS = new Set(['MTN', 'AIRTEL', 'GLO', '9MOBILE']);
const ALLOWED_VTUNG_HOSTS = new Set(['api.vtu.ng', 'sandbox.vtu.ng']);
const SMEPLUG_BASE_URL = 'https://smeplug.ng/api/v1';
const NIGERIAN_PHONE_RE = /^0[7-9][0-1][0-9]{8}$/;
const REF_RE = /^[a-zA-Z0-9_\-]{6,64}$/;

type AppNetwork = 'MTN' | 'AIRTEL' | 'GLO' | '9MOBILE';

type NormalizedPlan = {
  id: string;
  network: AppNetwork;
  type: 'SME' | 'CG' | 'GIFTING';
  size: string;
  sizeMb: number;
  validityDays: number;
  wholesalePrice: number;
  retailRefPrice: number;
  providerCode: string;
  planDetail?: string;
  dispenseMethod?: string;
};

// Default SMEplug network IDs (dynamically refreshed from GET /api/v1/networks)
let cachedSmePlugNetworks: Record<AppNetwork, number> = {
  MTN: 1,
  AIRTEL: 2,
  '9MOBILE': 3,
  GLO: 4,
};
let smePlugNetworksFetchedAt = 0;

function getSmePlugKey(): string {
  return process.env.SMEPLUG_API_KEY?.trim() || '';
}

function getVtuNgConfig(): {
  configured: boolean;
  apiKey: string;
  baseUrl: string;
  environment: 'live' | 'sandbox' | 'preview';
} {
  const apiKey = process.env.VTU_NG_API_KEY?.trim() || '';
  if (!apiKey) {
    return { configured: false, apiKey: '', baseUrl: '', environment: 'preview' };
  }
  const isSandboxKey = apiKey.startsWith('vtu_sk_test_');
  const defaultBase = isSandboxKey ? 'https://sandbox.vtu.ng/v1' : 'https://api.vtu.ng/v1';
  const rawBase = (process.env.VTU_NG_BASE_URL?.trim() || defaultBase).replace(/\/+$/, '');
  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== 'https:' || !ALLOWED_VTUNG_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { configured: false, apiKey: '', baseUrl: '', environment: 'preview' };
    }
    const env = parsed.hostname.toLowerCase().includes('sandbox') || isSandboxKey ? 'sandbox' : 'live';
    return { configured: true, apiKey, baseUrl: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''), environment: env };
  } catch {
    return { configured: false, apiKey: '', baseUrl: '', environment: 'preview' };
  }
}

function mapNetworkToVtuNgSlug(network: string): string {
  if (network === '9MOBILE') return 't2mobile';
  return network.toLowerCase();
}

function mapRawNetworkToApp(raw: unknown): AppNetwork | null {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('mtn')) return 'MTN';
  if (s.includes('airtel')) return 'AIRTEL';
  if (s.includes('glo')) return 'GLO';
  if (s === 't2' || /\bt2\b/.test(s) || s.includes('9mobile') || s.includes('t2mobile') || s.includes('etisalat')) {
    return '9MOBILE';
  }
  return null;
}

function inferPlanType(label: string): 'SME' | 'CG' | 'GIFTING' {
  const s = label.toLowerCase();
  if (s.includes('sme')) return 'SME';
  if (s.includes('corporate') || /\bcg\b/.test(s)) return 'CG';
  return 'GIFTING';
}

function parseSize(label: string): { size: string; sizeMb: number } {
  const gbMatch = label.match(/(\d+(?:\.\d+)?)\s*gb/i);
  if (gbMatch) {
    const gb = Number(gbMatch[1]);
    return { size: `${gb} GB`, sizeMb: Math.round(gb * 1024) };
  }
  const mbMatch = label.match(/(\d+(?:\.\d+)?)\s*mb/i);
  if (mbMatch) {
    const mb = Number(mbMatch[1]);
    return { size: `${mb} MB`, sizeMb: Math.round(mb) };
  }
  return { size: label.slice(0, 18), sizeMb: 0 };
}

function parseValidityDays(label: string): number {
  const s = label.toLowerCase();
  const m = s.match(/(\d+)\s*(day|days|wk|week|month|mo)/i);
  if (m) {
    const n = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (unit.startsWith('wk') || unit.startsWith('week')) return n * 7;
    if (unit.startsWith('mo')) return n * 30;
    return n;
  }
  if (s.includes('daily') || s.includes('night') || s.includes('1 day')) return 1;
  if (s.includes('weekly') || s.includes('7 day')) return 7;
  if (s.includes('monthly') || s.includes('30 day')) return 30;
  return 30;
}

function cleanPlanDetail(rawName: string): string {
  const cleaned = rawName
    .replace(/\[.*?\]/g, '')
    .replace(/\s*\*\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 60);
}

function extractPlanList(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.plans)) return inner.plans as Record<string, unknown>[];
      if (Array.isArray(inner.variations)) return inner.variations as Record<string, unknown>[];
      if (Array.isArray(inner.data)) return inner.data as Record<string, unknown>[];
    }
    if (Array.isArray(obj.plans)) return obj.plans as Record<string, unknown>[];
  }
  return [];
}

async function getSmePlugNetworkMap(apiKey: string): Promise<Record<AppNetwork, number>> {
  const now = Date.now();
  if (smePlugNetworksFetchedAt > 0 && now - smePlugNetworksFetchedAt < 6 * 60 * 60 * 1000) {
    return cachedSmePlugNetworks;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${SMEPLUG_BASE_URL}/networks`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const json = (await res.json()) as { networks?: Record<string, string> };
      if (json?.networks && typeof json.networks === 'object') {
        const next: Record<AppNetwork, number> = { ...cachedSmePlugNetworks };
        for (const [idStr, netName] of Object.entries(json.networks)) {
          const mapped = mapRawNetworkToApp(netName);
          const idNum = Number(idStr);
          if (mapped && Number.isInteger(idNum) && idNum > 0) {
            next[mapped] = idNum;
          }
        }
        cachedSmePlugNetworks = next;
        smePlugNetworksFetchedAt = now;
      }
    }
  } catch {
    // Keep cached fallback mapping
  }
  return cachedSmePlugNetworks;
}

function parseSmePlugPlans(rawJson: unknown, netMap: Record<AppNetwork, number>): NormalizedPlan[] {
  const idToNet = new Map<number, AppNetwork>();
  (Object.entries(netMap) as [AppNetwork, number][]).forEach(([net, id]) => idToNet.set(id, net));

  const plans: NormalizedPlan[] = [];
  const pushRow = (row: Record<string, unknown>, fallbackNet: AppNetwork | null) => {
    const rawNetId = Number(row.network_id ?? row.net_id ?? 0);
    const network =
      mapRawNetworkToApp(row.network ?? row.network_name) ||
      (Number.isInteger(rawNetId) ? idToNet.get(rawNetId) || null : null) ||
      fallbackNet;
    const planCode = String(row.id ?? row.plan_id ?? row.code ?? '').trim();
    const name = String(row.name ?? row.plan ?? row.plan_name ?? row.label ?? planCode).trim();
    const rawPrice = Number(row.price ?? row.amount ?? row.reseller_price ?? row.api_price ?? 0);
    if (!network || !planCode || !Number.isFinite(rawPrice) || rawPrice <= 0) return;

    const parsedSize = parseSize(name);
    const type = inferPlanType(`${row.type ?? ''} ${row.category ?? ''} ${row.plan_type ?? ''} ${name}`);
    const safeId = `sp-${network.toLowerCase()}-${planCode}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const dispenseMethod = String(row.dispense_method ?? '').trim().toUpperCase();

    plans.push({
      id: safeId,
      network,
      type,
      size: parsedSize.size,
      sizeMb: parsedSize.sizeMb,
      validityDays: parseValidityDays(String(row.validity ?? name)),
      wholesalePrice: Math.round(rawPrice),
      retailRefPrice: Math.round(rawPrice * 1.35),
      providerCode: planCode,
      planDetail: cleanPlanDetail(name),
      dispenseMethod: dispenseMethod || undefined,
    });
  };

  if (rawJson && typeof rawJson === 'object') {
    const obj = rawJson as Record<string, unknown>;
    const dataNode = obj.data ?? obj.plans ?? obj;

    if (Array.isArray(dataNode)) {
      for (const item of dataNode) {
        if (item && typeof item === 'object') pushRow(item as Record<string, unknown>, null);
      }
      plans.sort((a, b) => a.wholesalePrice - b.wholesalePrice);
      return plans;
    }

    if (dataNode && typeof dataNode === 'object') {
      // SMEplug commonly returns { data: { "1": [...], "2": [...], ... } }
      for (const [groupKey, groupVal] of Object.entries(dataNode as Record<string, unknown>)) {
        const keyNum = Number(groupKey);
        const fallbackNet =
          (Number.isInteger(keyNum) ? idToNet.get(keyNum) || null : null) ||
          mapRawNetworkToApp(groupKey);
        if (Array.isArray(groupVal)) {
          for (const item of groupVal) {
            if (item && typeof item === 'object') {
              pushRow(item as Record<string, unknown>, fallbackNet);
            }
          }
        }
      }
    }
  }
  plans.sort((a, b) => a.wholesalePrice - b.wholesalePrice);
  return plans;
}

function isSafeHttpsEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isGenericVtuConfigured(): boolean {
  const url = process.env.VTU_PROVIDER_URL?.trim() || '';
  const key = process.env.VTU_API_KEY?.trim() || '';
  return Boolean(url && key && isSafeHttpsEndpoint(url));
}

app.get('/api/vtu/status', (_req, res) => {
  if (getSmePlugKey()) {
    res.json({
      configured: true,
      mode: 'live_api',
      providerName: 'SMEplug',
      environment: 'live',
    });
    return;
  }

  const vtung = getVtuNgConfig();
  if (vtung.configured) {
    res.json({
      configured: true,
      mode: 'live_api',
      providerName: 'VTU.ng',
      environment: vtung.environment,
    });
    return;
  }

  const genericOk = isGenericVtuConfigured();
  res.json({
    configured: genericOk,
    mode: genericOk ? 'live_api' : 'preview_ledger',
    providerName: genericOk ? (process.env.VTU_PROVIDER_NAME?.trim() || 'Connected VTU API') : null,
    environment: genericOk ? 'live' : 'preview',
  });
});

app.get('/api/vtu/balance', async (_req, res) => {
  const smePlugKey = getSmePlugKey();
  if (!smePlugKey) {
    res.json({
      ok: true,
      configured: false,
      mode: 'preview_ledger',
      providerName: null,
      balance: null,
    });
    return;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const upstream = await fetch(`${SMEPLUG_BASE_URL}/account/balance`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${smePlugKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(502).json({
        ok: false,
        configured: true,
        mode: 'live_api',
        providerName: 'SMEplug',
        error: `SMEplug balance returned status ${upstream.status}.`,
        balance: null,
      });
      return;
    }

    const json = (await upstream.json()) as Record<string, unknown>;
    const raw =
      json.balance ??
      (json.data && typeof json.data === 'object'
        ? (json.data as Record<string, unknown>).balance
        : undefined);
    const numericBalance = Number(raw);

    if (!Number.isFinite(numericBalance)) {
      res.status(502).json({
        ok: false,
        configured: true,
        mode: 'live_api',
        providerName: 'SMEplug',
        error: 'Unexpected balance response from SMEplug.',
        balance: null,
      });
      return;
    }

    res.json({
      ok: true,
      configured: true,
      mode: 'live_api',
      providerName: 'SMEplug',
      balance: numericBalance,
    });
  } catch {
    res.status(504).json({
      ok: false,
      configured: true,
      mode: 'live_api',
      providerName: 'SMEplug',
      error: 'Unable to fetch SMEplug balance right now.',
      balance: null,
    });
  }
});

app.get('/api/vtu/diagnostics', async (_req, res) => {
  const smePlugKey = getSmePlugKey();
  if (!smePlugKey) {
    res.json({ ok: true, configured: false, providerName: null });
    return;
  }

  const headers = {
    Authorization: `Bearer ${smePlugKey}`,
    Accept: 'application/json',
  };

  const safeFetch = async (url: string) => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const r = await fetch(url, { method: 'GET', headers, signal: controller.signal });
      clearTimeout(timeout);
      const json = await r.json().catch(() => null);
      return { status: r.status, ok: r.ok, json };
    } catch {
      return { status: 0, ok: false, json: null };
    }
  };

  const [networks, devices, plans] = await Promise.all([
    safeFetch(`${SMEPLUG_BASE_URL}/networks`),
    safeFetch(`${SMEPLUG_BASE_URL}/devices`),
    safeFetch(`${SMEPLUG_BASE_URL}/data/plans`),
  ]);

  const methodsSummary: Record<string, number> = {};
  if (plans.json && typeof plans.json === 'object') {
    const dataNode = (plans.json as Record<string, unknown>).data;
    if (dataNode && typeof dataNode === 'object' && !Array.isArray(dataNode)) {
      for (const list of Object.values(dataNode as Record<string, unknown>)) {
        if (!Array.isArray(list)) continue;
        for (const item of list as Record<string, unknown>[]) {
          const price = Number(item.price ?? 0);
          if (!Number.isFinite(price) || price <= 0) continue;
          const m = String(item.dispense_method ?? 'UNKNOWN').toUpperCase();
          methodsSummary[m] = (methodsSummary[m] || 0) + 1;
        }
      }
    }
  }

  const devicesList = (devices.json as Record<string, unknown> | null)?.devices;
  const devicesCount = Array.isArray(devicesList) ? devicesList.length : 0;

  res.json({
    ok: true,
    configured: true,
    providerName: 'SMEplug',
    networksStatus: networks.status,
    devicesCount,
    methodsSummary,
    simOnlyWarning: devicesCount === 0 && (methodsSummary.SIM || 0) > 0 && !methodsSummary.WALLET,
  });
});

app.get('/api/vtu/plans', async (req, res) => {
  // Primary: SMEplug (free API key!)
  const smePlugKey = getSmePlugKey();
  if (smePlugKey) {
    try {
      const netMap = await getSmePlugNetworkMap(smePlugKey);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`${SMEPLUG_BASE_URL}/data/plans`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${smePlugKey}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({
          ok: false,
          mode: 'live_api',
          providerName: 'SMEplug',
          error: `SMEplug plans request returned status ${upstream.status}.`,
          plans: [],
        });
        return;
      }

      const rawJson = (await upstream.json()) as unknown;
      const plans = parseSmePlugPlans(rawJson, netMap);

      res.json({
        ok: true,
        mode: 'live_api',
        providerName: 'SMEplug',
        environment: 'live',
        plans,
      });
      return;
    } catch {
      res.status(504).json({
        ok: false,
        mode: 'live_api',
        providerName: 'SMEplug',
        error: 'Unable to fetch live plans from SMEplug right now.',
        plans: [],
      });
      return;
    }
  }

  // Secondary: VTU.ng
  const vtung = getVtuNgConfig();
  if (!vtung.configured) {
    res.json({ ok: true, mode: 'preview_ledger', providerName: null, plans: [] });
    return;
  }

  const requestedNet = typeof req.query.network === 'string' ? req.query.network.toUpperCase() : '';
  const qs = ALLOWED_NETWORKS.has(requestedNet)
    ? `?network=${encodeURIComponent(mapNetworkToVtuNgSlug(requestedNet))}`
    : '';

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const upstream = await fetch(`${vtung.baseUrl}/bills/data-plans${qs}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${vtung.apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(502).json({
        ok: false,
        mode: 'live_api',
        providerName: 'VTU.ng',
        error: `VTU.ng plans request returned status ${upstream.status}.`,
        plans: [],
      });
      return;
    }

    const rawJson = (await upstream.json()) as unknown;
    const rows = extractPlanList(rawJson);
    const plans: NormalizedPlan[] = [];

    for (const row of rows) {
      const network = mapRawNetworkToApp(row.network ?? row.service_id ?? row.provider ?? requestedNet);
      const code = String(row.variation_code ?? row.variation_id ?? row.code ?? row.plan_id ?? '').trim();
      const name = String(row.name ?? row.label ?? row.data_plan ?? code).trim();
      const rawPrice = Number(row.amount ?? row.price ?? row.reseller_price ?? row.variation_amount ?? 0);
      if (!network || !code || !Number.isFinite(rawPrice) || rawPrice <= 0) continue;

      const parsedSize = parseSize(name);
      const type = inferPlanType(`${row.category ?? ''} ${row.type ?? ''} ${name}`);
      const safeId = `vtung-${network.toLowerCase()}-${code}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

      plans.push({
        id: safeId,
        network,
        type,
        size: parsedSize.size,
        sizeMb: parsedSize.sizeMb,
        validityDays: parseValidityDays(String(row.validity ?? name)),
        wholesalePrice: Math.round(rawPrice),
        retailRefPrice: Math.round(rawPrice * 1.35),
        providerCode: code,
      });
    }

    res.json({
      ok: true,
      mode: 'live_api',
      providerName: 'VTU.ng',
      environment: vtung.environment,
      plans,
    });
  } catch {
    res.status(504).json({
      ok: false,
      mode: 'live_api',
      providerName: 'VTU.ng',
      error: 'Unable to fetch live plans from VTU.ng right now.',
      plans: [],
    });
  }
});

app.post('/api/vtu/purchase', async (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;
  const network = typeof body?.network === 'string' ? body.network.toUpperCase() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.replace(/\s+/g, '') : '';
  const planId = typeof body?.planId === 'string' ? body.planId.trim() : '';
  const planCode = typeof body?.planCode === 'string' ? body.planCode.trim() : '';
  const reference = typeof body?.reference === 'string' ? body.reference.trim() : '';
  const amount = typeof body?.amount === 'number' ? body.amount : Number(body?.amount);
  const ported = Boolean(body?.ported);

  if (!ALLOWED_NETWORKS.has(network)) {
    res.status(400).json({ ok: false, error: 'Invalid network selected.' });
    return;
  }
  if (!NIGERIAN_PHONE_RE.test(phone)) {
    res.status(400).json({ ok: false, error: 'Phone number must be 11 Nigerian digits.' });
    return;
  }
  if (!planId || planId.length > 64) {
    res.status(400).json({ ok: false, error: 'Invalid data plan.' });
    return;
  }
  if (!REF_RE.test(reference)) {
    res.status(400).json({ ok: false, error: 'Invalid transaction reference.' });
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    res.status(400).json({ ok: false, error: 'Invalid purchase amount.' });
    return;
  }

  // Primary: SMEplug Live API v1
  const smePlugKey = getSmePlugKey();
  if (smePlugKey) {
    const netMap = await getSmePlugNetworkMap(smePlugKey);
    const networkId = netMap[network as AppNetwork];
    const numericPlanId = Number(planCode);
    const finalPlanId = Number.isInteger(numericPlanId) && numericPlanId > 0 ? numericPlanId : planCode;

    if (!networkId) {
      res.status(400).json({ ok: false, mode: 'live_api', error: 'Unknown SMEplug network mapping.' });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const smeplugPayload: Record<string, unknown> = {
        network_id: networkId,
        plan_id: finalPlanId,
        phone,
        customer_reference: reference,
      };
      if (body?.smeplugMode === 'wallet') {
        smeplugPayload.mode = 'wallet';
      }

      const upstreamRes = await fetch(`${SMEPLUG_BASE_URL}/data/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${smePlugKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(smeplugPayload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      const apiSucceeded = upstreamRes.ok && upstreamJson?.status !== false;
      const dataObj =
        upstreamJson?.data && typeof upstreamJson.data === 'object'
          ? (upstreamJson.data as Record<string, unknown>)
          : {};

      if (!apiSucceeded) {
        const rawErrMsg =
          (typeof upstreamJson?.message === 'string' && upstreamJson.message) ||
          (typeof dataObj?.msg === 'string' && dataObj.msg) ||
          (typeof upstreamJson?.msg === 'string' && upstreamJson.msg) ||
          `SMEplug returned status ${upstreamRes.status}.`;
        const isSimNotLinked = rawErrMsg.toLowerCase().includes('no phone number added');
        res.status(502).json({
          ok: false,
          mode: 'live_api',
          code: isSimNotLinked ? 'SIM_NOT_LINKED' : 'UPSTREAM_ERROR',
          providerName: 'SMEplug',
          error: isSimNotLinked
            ? `SMEplug has no ${network} SIM linked. Open smeplug.ng to switch delivery to Wallet mode or connect a ${network} SIM device.`
            : rawErrMsg,
          rawError: rawErrMsg,
        });
        return;
      }

      const currentStatus = String(dataObj.current_status ?? dataObj.status ?? 'completed').toLowerCase();
      const normalizedStatus =
        currentStatus.includes('pend') || currentStatus.includes('process') || currentStatus.includes('queue')
          ? 'pending'
          : currentStatus.includes('fail')
            ? 'failed'
            : 'completed';

      res.json({
        ok: normalizedStatus !== 'failed',
        mode: 'live_api',
        providerName: 'SMEplug',
        environment: 'live',
        status: normalizedStatus,
        reference: String(dataObj.reference ?? reference).slice(0, 40),
        message: String(dataObj.msg ?? upstreamJson?.message ?? 'Dispatched via SMEplug.'),
      });
      return;
    } catch {
      res.status(504).json({
        ok: false,
        mode: 'live_api',
        providerName: 'SMEplug',
        error: 'Unable to reach SMEplug right now. Check your SMEplug dashboard before retrying.',
      });
      return;
    }
  }

  // Secondary: VTU.ng Partner REST API v1
  const vtung = getVtuNgConfig();
  if (vtung.configured) {
    const idempotencyKey = crypto.randomUUID();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const upstreamRes = await fetch(`${vtung.baseUrl}/bills/data`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${vtung.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          network: mapNetworkToVtuNgSlug(network),
          phone,
          variation_code: planCode || planId,
          ported,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (!upstreamRes.ok) {
        const msg =
          (typeof upstreamJson?.message === 'string' && upstreamJson.message) ||
          (typeof upstreamJson?.error === 'string' && upstreamJson.error) ||
          `VTU.ng returned status ${upstreamRes.status}.`;
        res.status(502).json({
          ok: false,
          mode: 'live_api',
          providerName: 'VTU.ng',
          error: msg,
        });
        return;
      }

      const inner = (upstreamJson?.data && typeof upstreamJson.data === 'object'
        ? (upstreamJson.data as Record<string, unknown>)
        : upstreamJson) || {};
      const statusRaw = String(inner.status ?? upstreamJson?.status ?? 'completed').toLowerCase();
      const normalizedStatus = statusRaw.includes('pend') || statusRaw.includes('process')
        ? 'pending'
        : statusRaw.includes('fail')
          ? 'failed'
          : 'completed';

      res.json({
        ok: normalizedStatus !== 'failed',
        mode: 'live_api',
        providerName: 'VTU.ng',
        environment: vtung.environment,
        status: normalizedStatus,
        reference: String(inner.reference ?? inner.request_id ?? reference).slice(0, 40),
        message:
          typeof upstreamJson?.message === 'string'
            ? upstreamJson.message
            : 'Dispatched via VTU.ng.',
      });
      return;
    } catch {
      res.status(504).json({
        ok: false,
        mode: 'live_api',
        providerName: 'VTU.ng',
        error: 'Unable to reach VTU.ng right now. Check your VTU.ng dashboard before retrying.',
      });
      return;
    }
  }

  // Tertiary: Generic configured VTU provider
  if (isGenericVtuConfigured()) {
    const providerUrl = process.env.VTU_PROVIDER_URL!.trim();
    const apiKey = process.env.VTU_API_KEY!.trim();
    const secretKey = process.env.VTU_SECRET_KEY?.trim() || '';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
      if (secretKey) headers['secret-key'] = secretKey;

      const upstreamRes = await fetch(providerUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          network,
          phone,
          plan_id: planCode || planId,
          request_id: reference,
          amount,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstreamRes.ok) {
        res.status(502).json({
          ok: false,
          mode: 'live_api',
          error: `VTU provider returned status ${upstreamRes.status}.`,
        });
        return;
      }

      res.json({
        ok: true,
        mode: 'live_api',
        status: 'completed',
        reference,
        message: 'Dispatched via connected VTU provider.',
      });
      return;
    } catch {
      res.status(504).json({
        ok: false,
        mode: 'live_api',
        error: 'Unable to reach VTU provider right now. Check provider status before retrying.',
      });
      return;
    }
  }

  // Honest preview ledger mode when no API key is configured
  res.json({
    ok: true,
    mode: 'preview_ledger',
    status: 'completed',
    reference,
    message: 'Preview ledger mode: add SMEPLUG_API_KEY in server secrets to dispatch live SMEplug data.',
  });
});

app.post('/api/vtu/airtime', async (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;
  const network = typeof body?.network === 'string' ? body.network.toUpperCase() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.replace(/\s+/g, '') : '';
  const reference = typeof body?.reference === 'string' ? body.reference.trim() : '';
  const amount = typeof body?.amount === 'number' ? body.amount : Number(body?.amount);

  if (!ALLOWED_NETWORKS.has(network)) {
    res.status(400).json({ ok: false, error: 'Invalid network selected.' });
    return;
  }
  if (!NIGERIAN_PHONE_RE.test(phone)) {
    res.status(400).json({ ok: false, error: 'Phone number must be 11 Nigerian digits.' });
    return;
  }
  if (!REF_RE.test(reference)) {
    res.status(400).json({ ok: false, error: 'Invalid transaction reference.' });
    return;
  }
  if (!Number.isFinite(amount) || amount < 50 || amount > 50000) {
    res.status(400).json({ ok: false, error: 'Airtime amount must be between ₦50 and ₦50,000.' });
    return;
  }

  const smePlugKey = getSmePlugKey();
  if (smePlugKey) {
    const netMap = await getSmePlugNetworkMap(smePlugKey);
    const networkId = netMap[network as AppNetwork];
    if (!networkId) {
      res.status(400).json({ ok: false, mode: 'live_api', error: 'Unknown SMEplug network mapping.' });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const upstreamRes = await fetch(`${SMEPLUG_BASE_URL}/airtime/purchase`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${smePlugKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          network_id: networkId,
          amount: Math.round(amount),
          phone,
          customer_reference: reference,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      const apiSucceeded = upstreamRes.ok && upstreamJson?.status !== false;
      const dataObj =
        upstreamJson?.data && typeof upstreamJson.data === 'object'
          ? (upstreamJson.data as Record<string, unknown>)
          : {};

      if (!apiSucceeded) {
        const rawErrMsg =
          (typeof upstreamJson?.message === 'string' && upstreamJson.message) ||
          (typeof dataObj?.msg === 'string' && dataObj.msg) ||
          (typeof upstreamJson?.msg === 'string' && upstreamJson.msg) ||
          `SMEplug returned status ${upstreamRes.status}.`;
        const isSimNotLinked = rawErrMsg.toLowerCase().includes('no phone number added');
        res.status(502).json({
          ok: false,
          mode: 'live_api',
          code: isSimNotLinked ? 'SIM_NOT_LINKED' : 'UPSTREAM_ERROR',
          providerName: 'SMEplug',
          error: isSimNotLinked
            ? `SMEplug has no ${network} SIM linked for airtime either. Contact SMEplug support (08149004532) or switch to CheapDataHub.`
            : rawErrMsg,
          rawError: rawErrMsg,
        });
        return;
      }

      const currentStatus = String(dataObj.current_status ?? dataObj.status ?? 'completed').toLowerCase();
      const normalizedStatus =
        currentStatus.includes('pend') || currentStatus.includes('process') || currentStatus.includes('queue')
          ? 'pending'
          : currentStatus.includes('fail')
            ? 'failed'
            : 'completed';

      res.json({
        ok: normalizedStatus !== 'failed',
        mode: 'live_api',
        providerName: 'SMEplug',
        environment: 'live',
        status: normalizedStatus,
        reference: String(dataObj.reference ?? reference).slice(0, 40),
        message: String(dataObj.msg ?? upstreamJson?.message ?? 'Airtime dispatched via SMEplug.'),
      });
      return;
    } catch {
      res.status(504).json({
        ok: false,
        mode: 'live_api',
        providerName: 'SMEplug',
        error: 'Unable to reach SMEplug right now. Check your SMEplug dashboard before retrying.',
      });
      return;
    }
  }

  res.json({
    ok: true,
    mode: 'preview_ledger',
    status: 'completed',
    reference,
    message: 'Preview ledger mode: connect a live API key to send real airtime.',
  });
});

async function startServer() {
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachFootballWsServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SADIQ FC server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
