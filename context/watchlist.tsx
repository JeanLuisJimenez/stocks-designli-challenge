import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'watchlist:symbols';
const MAX_WATCHLIST = 5;

const DEFAULT_SYMBOLS = ['AMZN', 'GOOGL', 'META'];

type WatchlistContextValue = {
  symbols: string[];
  addSymbol: (symbol: string) => boolean;
  removeSymbol: (symbol: string) => void;
  hasSymbol: (symbol: string) => boolean;
  reorder: (symbols: string[]) => void;
  isFull: boolean;
  loaded: boolean;
};

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

export function WatchlistProvider({ children }: { children: React.ReactNode }) {
  const [symbols, setSymbols] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSymbols(parsed);
            setLoaded(true);
            return;
          }
        } catch {}
      }
      setSymbols(DEFAULT_SYMBOLS);
      setLoaded(true);
    });
  }, []);

  const persist = useCallback((next: string[]) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const addSymbol = useCallback(
    (symbol: string): boolean => {
      const upper = symbol.toUpperCase();
      let added = false;
      setSymbols((prev) => {
        if (prev.includes(upper) || prev.length >= MAX_WATCHLIST) return prev;
        const next = [upper, ...prev];
        persist(next);
        added = true;
        return next;
      });
      return added;
    },
    [persist],
  );

  const removeSymbol = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase();
      setSymbols((prev) => {
        const next = prev.filter((s) => s !== upper);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const hasSymbol = useCallback(
    (symbol: string) => symbols.includes(symbol.toUpperCase()),
    [symbols],
  );

  const reorder = useCallback(
    (next: string[]) => {
      setSymbols(next);
      persist(next);
    },
    [persist],
  );

  const isFull = symbols.length >= MAX_WATCHLIST;

  return (
    <WatchlistContext.Provider
      value={{ symbols, addSymbol, removeSymbol, hasSymbol, reorder, isFull, loaded }}
    >
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist() {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error('useWatchlist must be used within WatchlistProvider');
  return ctx;
}
