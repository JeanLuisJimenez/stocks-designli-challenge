import axios from 'axios';

// eslint-disable-next-line import/no-named-as-default-member
const client = axios.create({
  baseURL: 'https://finnhub.io/api/v1',
});

client.interceptors.request.use((config) => {
  const token = process.env.EXPO_PUBLIC_FINNHUB_API_KEY;
  console.log(token);
  config.params = { ...config.params, token };
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    return Promise.reject(err);
  },
);

// ─── Types ────────────────────────────────────────────────────────────────────

export type Quote = {
  c: number; // current price
  d: number; // change
  dp: number; // change %
  h: number; // high
  l: number; // low
  o: number; // open
  pc: number; // previous close
  t: number; // timestamp
};

export type SearchResult = {
  description: string;
  displaySymbol: string;
  symbol: string;
  type: string;
};

export type CompanyProfile = {
  country: string;
  currency: string;
  exchange: string;
  name: string;
  ticker: string;
  logo: string;
  marketCapitalization: number;
  shareOutstanding: number;
  weburl: string;
  finnhubIndustry: string;
};

export type Candle = {
  c: number[];
  h: number[];
  l: number[];
  o: number[];
  t: number[];
  v: number[];
  s: string; // 'ok' | 'no_data'
};

export type WsTrade = {
  p: number; // price
  s: string; // symbol
  t: number; // timestamp ms
  v: number; // volume
};

export type StockSymbol = {
  currency: string;
  description: string;
  displaySymbol: string;
  figi: string;
  isin: string | null;
  mic: string;
  symbol: string;
  type: string;
};

// ─── REST ─────────────────────────────────────────────────────────────────────

export async function fetchQuote(symbol: string): Promise<Quote | void> {
  return client
    .get<Quote>('/quote', { params: { symbol } })
    .then(({ data }) => data)
    .catch(console.log);
}

export async function fetchQuotes(symbols: string[]): Promise<Record<string, Quote | void>> {
  const results = await Promise.all(
    symbols.map(async (s) => ({ symbol: s, quote: await fetchQuote(s) })),
  );

  return Object.fromEntries(results.map(({ symbol, quote }) => [symbol, quote]));
}

export async function searchSymbols(query: string): Promise<SearchResult[]> {
  const { data } = await client.get<{ count: number; result: SearchResult[] }>('/search', {
    params: { q: query },
  });

  return data.result.filter((r) => r.type === 'Common Stock');
}

export async function fetchProfile(symbol: string): Promise<CompanyProfile> {
  const { data } = await client.get<CompanyProfile>('/stock/profile2', { params: { symbol } });
  return data;
}

export async function fetchCandles(
  symbol: string,
  resolution: '1' | '5' | '15' | '30' | '60' | 'D' | 'W' | 'M' = 'D',
  days = 30,
): Promise<Candle> {
  const to = Math.floor(Date.now() / 1000);
  const from = to - days * 24 * 60 * 60;
  const { data } = await client.get<Candle>('/stock/candle', {
    params: { symbol, resolution, from, to },
  });
  return data;
}

export async function fetchStockSymbols(exchange = 'US', mic?: string): Promise<StockSymbol[]> {
  const { data } = await client.get<StockSymbol[]>('/stock/symbol', {
    params: { exchange, ...(mic ? { mic } : {}) },
  });
  return data;
}

// ─── WebSocket ────────────────────────────────────────────────────────────────

export function createFinnhubSocket(
  symbols: string[],
  onTrade: (trades: WsTrade[]) => void,
): () => void {
  const ws = new WebSocket(`wss://ws.finnhub.io?token=${process.env.EXPO_PUBLIC_FINNHUB_API_KEY}`);

  ws.onopen = () => {
    symbols.forEach((s) => {
      ws.send(JSON.stringify({ type: 'subscribe', symbol: s }));
    });
  };

  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'trade' && Array.isArray(msg.data)) {
      onTrade(msg.data as WsTrade[]);
    } else if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', status: 200 }));
    }
  };

  ws.onerror = (e) => console.warn('[Finnhub WS] error', e);

  return () => {
    symbols.forEach((s) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'unsubscribe', symbol: s }));
      }
    });
    ws.close(0);
  };
}

// --- Yahoo Finance (free, unofficial) --------------------------------------

export type YahooInterval = '1d' | '1wk';
export type YahooRange = '5d' | '1mo' | '3mo' | '6mo';

export type YahooCandle = {
  timestamps: number[];
  closes: number[];
};

export async function fetchYahooChart(
  symbol: string,
  interval: YahooInterval = '1d',
  range: YahooRange = '1mo',
): Promise<YahooCandle> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) throw new Error(`Yahoo chart ${res.status}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error('No data');
  const closes: number[] = result.indicators.quote[0].close.map((v: number | null) => v ?? 0);
  return { timestamps: result.timestamp as number[], closes };
}

export async function isMarketOpen(exchange = 'US'): Promise<boolean> {
  return client
    .get<{ isOpen: boolean }>('/stock/market-status', { params: { exchange } })
    .then(({ data }) => data.isOpen)
    .catch(() => false);
}
