const TP_BASE = `${process.env.TP_BASE_URL}/post/api/v1` || 'https://trackapi.thailandpost.co.th/post/api/v1';

let TOKEN: { token: string; expiresAt: number } | null = null;
let RESERVOIR = 10;
const RESERVOIR_MAX = 10;
const RESERVOIR_REFRESH_INTERVAL_MS = 3000;
let lastRefill = Date.now();

function refillReservoirIfNeeded() {
  const now = Date.now();
  const elapsed = now - lastRefill;
  if (elapsed >= RESERVOIR_REFRESH_INTERVAL_MS) {
    RESERVOIR = RESERVOIR_MAX;
    lastRefill = now;
  }
}

function acquireSlot(): boolean {
  refillReservoirIfNeeded();
  if (RESERVOIR > 0) {
    RESERVOIR--;
    return true;
  }
  return false;
}

export async function getToken(): Promise<string> {
  const now = Date.now();
  const margin = Number(process.env.TP_TOKEN_EXPIRE_MARGIN_MS ?? 60_000);

  if (TOKEN && now < TOKEN.expiresAt - margin) {
    return TOKEN.token;
  }

  const apiKey = process.env.TP_API_KEY;
  if (!apiKey) {
    throw new Error("TP_API_KEY not configured");
  }

  const resp = await fetch(`${TP_BASE}/authenticate/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${apiKey}`,
    },
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`ThailandPost token request failed: ${resp.status} ${text}`);
  }

  const json = await resp.json();
  const token =
    json?.token ?? json?.access_token ?? json?.data?.token ?? json?.data?.access_token;
  if (!token) {
    throw new Error("ThailandPost token not found in response: " + JSON.stringify(json));
  }

  const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
  TOKEN = { token, expiresAt };
  return token;
}

export async function trackByBarcode(barcodes: string[] | string) {
  const codes = Array.isArray(barcodes) ? barcodes : [barcodes];
  if (codes.length === 0) throw new Error("No barcodes provided for tracking");

  let tries = 0;
  const maxTries = 8;
  while (!acquireSlot()) {
    await new Promise((resolve) => setTimeout(resolve, 400 + tries * 200));
    tries++;
    if (tries >= maxTries) {
      throw new Error("ThailandPost rate limit exceeded, please try again later");
    }
  }

  const token = await getToken();
  const resp = await fetch(`${TP_BASE}/track`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify({ status: "all", language: "EN", barcode: codes }),
  });

  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`ThailandPost track returned non-JSON: ${text}`);
  }

  if (!resp.ok) {
    throw new Error(`ThailandPost track failed: ${resp.status} ${JSON.stringify(json)}`);
  }
  
  return json;
}

function parseEntry(entry: any) {
  const code = entry?.barcode ?? entry?.trackingNumber ?? entry?.trackId ?? entry?.code ?? null;
  const statusText = entry?.status ?? entry?.currentStatus ?? entry?.latest_status ?? "";
  const recipient = entry?.recipientName ?? entry?.addressee ?? entry?.receiver ?? null;

  const rawEvents = entry?.events ?? entry?.trackinfo ?? entry?.history ?? [];
  const events = Array.isArray(rawEvents)
    ? rawEvents.map((e: any) => {
        const date = e?.date ?? e?.eventDate ?? (e?.time?.split?.("T")?.[0] ?? null);
        const time = e?.time ?? e?.eventTime ?? null;
        const description = e?.detail ?? e?.description ?? e?.status ?? JSON.stringify(e);
        const location = e?.location ?? e?.office ?? null;
        return { date, time, description, location };
      })
    : [];

  return { code, statusText, recipient, events, raw: entry };
}


export function normalizeTpResponse(raw: any): Array<any> {
  const out: any[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      out.push(parseEntry(entry));
    }
    return out;
  }

  const arr = raw?.items ?? raw?.result ?? raw?.data ?? raw?.track ?? null;
  if (Array.isArray(arr)) {
    for (const entry of arr) out.push(parseEntry(entry));
    return out;
  }

  out.push(parseEntry(raw));
  return out;
}
