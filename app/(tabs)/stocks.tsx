import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/auth';
import { useWatchlist } from '@/context/watchlist';
import {
  createFinnhubSocket,
  fetchQuotes,
  Quote,
  SearchResult,
  searchSymbols,
  WsTrade,
} from '@/lib/finnhub';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const ACCENT = '#00C896';
const BG = '#0B0E11';
const SURFACE = '#141A21';
const BORDER = '#1E2A35';
const MUTED = '#4A5568';
const TEXT = '#E2E8F0';
const TEXT_DIM = '#718096';
const RED = '#FC5A5A';

type StockRow = Quote & { symbol: string; livePrice?: number; failed?: boolean };

export default function Dashboard() {
  const router = useRouter();
  const { user, logOut } = useAuth();
  const { symbols, addSymbol, removeSymbol, hasSymbol, isFull, loaded } = useWatchlist();
  const [showFullModal, setShowFullModal] = useState(false);

  const [quotes, setQuotes] = useState<Record<string, StockRow>>({});
  const [failedSymbols, setFailedSymbols] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadQuotes = useCallback(async (syms: string[]) => {
    if (!syms.length) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const data = await fetchQuotes(syms);
      const nowFailed: string[] = [];
      setQuotes((prev) => {
        const next: Record<string, StockRow> = { ...prev };
        for (const s of syms) {
          const q = data[s];
          if (q && (q.c !== 0 || q.o !== 0 || q.h !== 0)) {
            next[s] = { ...q, symbol: s, livePrice: prev[s]?.livePrice };
          } else {
            nowFailed.push(s);
          }
        }
        return next;
      });

      if (nowFailed.length > 0) {
        setFailedSymbols((prev) => {
          const next = new Set(prev);
          console.log(nowFailed);
          nowFailed.forEach((s) => next.add(s));
          return next;
        });
      }
    } catch (e) {
      console.warn('Failed to load quotes', e);
      setFailedSymbols((prev) => {
        const next = new Set(prev);
        syms.forEach((s) => next.add(s));
        return next;
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Load quotes whenever the watchlist changes (new symbol added)
  useEffect(() => {
    if (!loaded) return;
    const missing = symbols.filter((s) => !quotes[s]);
    if (missing.length > 0) loadQuotes(missing);
    else if (symbols.length === 0) setLoading(false);
  }, [symbols, loaded, loadQuotes, quotes]);

  // Initial full load
  useEffect(() => {
    if (!loaded) return;
    setLoading(true);
    loadQuotes(symbols);
  }, [loadQuotes, loaded, symbols]);

  // WebSocket live prices
  useEffect(() => {
    if (!loaded || symbols.length === 0) return;
    const close = createFinnhubSocket(symbols, (trades: WsTrade[]) => {
      setQuotes((prev) => {
        const next = { ...prev };
        for (const trade of trades) {
          if (next[trade.s]) next[trade.s] = { ...next[trade.s], livePrice: trade.p };
        }
        return next;
      });
    });
    return close;
  }, [symbols, loaded]);

  // Debounced symbol search
  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    setSearching(true);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchSymbols(search.trim());
        setSearchResults(results.slice(0, 8));
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
  }, [search]);

  const handleAddSymbol = (symbol: string) => {
    if (isFull) {
      setShowFullModal(true);
      return;
    }
    addSymbol(symbol);
    setSearch('');
    setSearchResults([]);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadQuotes(symbols);
  };

  const rows = useMemo(
    () =>
      symbols.map((s) => ({
        ...(quotes[s] ?? { symbol: s, c: 0, o: 0, h: 0, l: 0, pc: 0, dp: 0, d: 0, t: 0 }),
        symbol: s,
        failed: failedSymbols.has(s) && !quotes[s],
      })),
    [symbols, quotes, failedSymbols],
  );

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Good morning 👋</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>
        <Pressable onPress={logOut} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={22} color={TEXT_DIM} />
        </Pressable>
      </View>

      {/* Search */}
      <View style={styles.searchWrapper}>
        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={18} color={MUTED} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Add a stock to your watchlist…"
            placeholderTextColor={MUTED}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="characters"
            returnKeyType="search"
          />
          {search.length > 0 && (
            <Pressable
              onPress={() => {
                setSearch('');
                setSearchResults([]);
              }}
            >
              <Ionicons name="close-circle" size={18} color={MUTED} />
            </Pressable>
          )}
        </View>

        {/* Dropdown */}
        {(searchResults.length > 0 || searching) && (
          <View style={styles.dropdown}>
            {searching ? (
              <ActivityIndicator color={ACCENT} style={{ padding: 14 }} />
            ) : (
              searchResults.map((r) => {
                const already = hasSymbol(r.symbol);
                return (
                  <Pressable
                    key={r.symbol}
                    style={({ pressed }) => [styles.dropdownRow, pressed && { opacity: 0.7 }]}
                    onPress={() => !already && handleAddSymbol(r.symbol)}
                  >
                    <View style={styles.dropdownLeft}>
                      <Text style={styles.dropdownSymbol}>{r.displaySymbol}</Text>
                      <Text style={styles.dropdownName} numberOfLines={1}>
                        {r.description}
                      </Text>
                    </View>
                    {already ? (
                      <View style={styles.addedBadge}>
                        <Ionicons name="checkmark" size={12} color={ACCENT} />
                        <Text style={styles.addedText}>Added</Text>
                      </View>
                    ) : (
                      <View style={styles.addBtn}>
                        <Ionicons name="add" size={16} color={ACCENT} />
                      </View>
                    )}
                  </Pressable>
                );
              })
            )}
          </View>
        )}
      </View>

      {/* Watchlist */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Watchlist</Text>
          <Text style={styles.sectionCount}>{symbols.length} stocks (Max: 5)</Text>
        </View>

        {loading && symbols.length > 0 ? (
          <ActivityIndicator color={ACCENT} style={{ marginTop: 40 }} />
        ) : symbols.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="bar-chart-outline" size={40} color={MUTED} />
            <Text style={styles.emptyTitle}>No stocks yet</Text>
            <Text style={styles.emptySubtitle}>Search above to add stocks to your watchlist</Text>
          </View>
        ) : (
          rows.map((row) => {
            const price = row.livePrice ?? row.c;
            const isUp = row.dp >= 0;
            const isLive = row.livePrice !== undefined;

            return (
              <ReanimatedSwipeable
                key={row.symbol}
                containerStyle={{ position: 'relative' }}
                friction={2}
                overshootRight={false}
                renderRightActions={() => (
                  <Pressable style={styles.deleteAction} onPress={() => removeSymbol(row.symbol)}>
                    <Ionicons name="trash-outline" size={20} color="#fff" />
                    <Text style={styles.deleteActionText}>Remove</Text>
                  </Pressable>
                )}
              >
                {row.failed ? (
                  <View style={[styles.card, styles.cardError]}>
                    <View style={styles.cardLeft}>
                      <View style={[styles.symbolBadge, styles.symbolBadgeError]}>
                        <Ionicons name="alert-circle-outline" size={20} color={RED} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.symbol}>{row.symbol}</Text>
                        <Text style={styles.errorMsg}>
                          Error loading data · swipe to remove
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                    onPress={() => router.push(`/stock/${row.symbol}`)}
                  >
                    <View style={styles.cardLeft}>
                      <View style={styles.symbolBadge}>
                        <Text style={styles.symbolBadgeText}>{row.symbol.slice(0, 2)}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.symbolRow}>
                          <Text style={styles.symbol}>{row.symbol}</Text>
                          {isLive && <View style={styles.liveDot} />}
                        </View>
                        <Text style={styles.ohlLabel} numberOfLines={1} ellipsizeMode="tail">
                          O: <Text style={styles.ohlVal}>${row.o.toFixed(2)}</Text>
                          {'  '}H: <Text style={styles.ohlVal}>${row.h.toFixed(2)}</Text>
                          {'  '}L: <Text style={styles.ohlVal}>${row.l.toFixed(2)}</Text>
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardRight}>
                      <Text style={styles.price}>${price.toFixed(2)}</Text>
                      <View
                        style={[
                          styles.changeBadge,
                          { backgroundColor: isUp ? '#0D2818' : '#1A0A0A' },
                        ]}
                      >
                        <Ionicons
                          name={isUp ? 'trending-up' : 'trending-down'}
                          size={12}
                          color={isUp ? ACCENT : RED}
                        />
                        <Text style={[styles.changeText, { color: isUp ? ACCENT : RED }]}>
                          {isUp ? '+' : ''}
                          {row.dp.toFixed(2)}%
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                )}
              </ReanimatedSwipeable>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={showFullModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFullModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="alert-circle" size={32} color={ACCENT} />
            </View>
            <Text style={styles.modalTitle}>Watchlist Full</Text>
            <Text style={styles.modalBody}>
              You can track up to 5 stocks at a time. Remove a stock from your watchlist to add a
              new one.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.modalBtn, pressed && { opacity: 0.8 }]}
              onPress={() => setShowFullModal(false)}
            >
              <Text style={styles.modalBtnText}>Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  greeting: { fontSize: 18, fontWeight: '700', color: TEXT },
  email: { fontSize: 12, color: TEXT_DIM, marginTop: 2 },
  logoutBtn: {
    padding: 8,
    backgroundColor: SURFACE,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  searchWrapper: { paddingHorizontal: 20, marginBottom: 8, zIndex: 10 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    height: 46,
  },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 15, color: TEXT },
  dropdown: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
    zIndex: 20,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 0.5,
    borderBottomColor: BORDER,
    gap: 10,
  },
  dropdownLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dropdownSymbol: { fontSize: 13, fontWeight: '700', color: TEXT, width: 60 },
  dropdownName: { fontSize: 12, color: TEXT_DIM, flex: 1 },
  addBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#0D2818',
    borderWidth: 1,
    borderColor: '#1A3D2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#0D2818',
  },
  addedText: { fontSize: 11, color: ACCENT, fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 32 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_DIM,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  sectionCount: { fontSize: 12, color: MUTED },
  emptyState: {
    alignItems: 'center',
    paddingTop: 64,
    gap: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: TEXT_DIM },
  emptySubtitle: { fontSize: 13, color: MUTED, textAlign: 'center', maxWidth: 220 },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: SURFACE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
  },
  cardPressed: { opacity: 0.75 },
  cardError: { borderColor: '#3D1A1A' },
  symbolBadgeError: { backgroundColor: '#1A0A0A', borderColor: '#3D1A1A' },
  errorMsg: { fontSize: 11, color: RED, marginTop: 3 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  symbolBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#0D1F18',
    borderWidth: 1,
    borderColor: '#1A3D2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbolBadgeText: { fontSize: 13, fontWeight: '800', color: ACCENT },
  symbolRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  symbol: { fontSize: 15, fontWeight: '700', color: TEXT },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ACCENT },
  ohlLabel: { fontSize: 11, color: MUTED, marginTop: 3 },
  ohlVal: { color: TEXT_DIM },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  price: { fontSize: 16, fontWeight: '700', color: TEXT },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  changeText: { fontSize: 12, fontWeight: '600' },
  deleteAction: {
    backgroundColor: RED,
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    borderRadius: 14,
    marginBottom: 10,
    gap: 4,
  },
  deleteActionText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  modalCard: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 28,
    alignItems: 'center',
    width: '100%',
  },
  modalIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#0D2818',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT,
    marginBottom: 10,
  },
  modalBody: {
    fontSize: 14,
    color: TEXT_DIM,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  modalBtn: {
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 40,
  },
  modalBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000',
  },
});
