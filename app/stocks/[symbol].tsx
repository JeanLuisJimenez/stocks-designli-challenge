import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useWatchlist } from '@/context/watchlist';
import {
  CompanyProfile,
  fetchProfile,
  fetchQuote,
  fetchYahooChart,
  isMarketOpen,
  Quote,
  type YahooCandle,
  type YahooInterval,
  type YahooRange,
} from '@/lib/finnhub';
import { useColors } from '@/hooks/use-theme-color';
import {
  deleteAlert,
  getAlert,
  requestNotificationPermission,
  saveAlert,
  saveFcmToken,
} from '@/lib/notifications';
import { useAuth } from '@/context/auth';

type Range = { label: string; interval: YahooInterval; range: YahooRange };

const RANGES: Range[] = [
  { label: '1W', interval: '1d', range: '5d' },
  { label: '1M', interval: '1d', range: '1mo' },
  { label: '3M', interval: '1d', range: '3mo' },
  { label: '6M', interval: '1wk', range: '6mo' },
];

// --- Line chart drawn with rotated Views ------------------------------------

function LineChart({
  data,
  width,
  height,
  positive,
  colors,
}: {
  data: number[];
  width: number;
  height: number;
  positive: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  if (data.length < 2 || width === 0) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = 8;
  const chartH = height - pad * 2;

  const points = data.map((v, i) => ({
    x: (i / (data.length - 1)) * width,
    y: pad + chartH - ((v - min) / range) * chartH,
  }));

  const lineColor = positive ? colors.gain : colors.loss;

  const segments = points.slice(0, -1).map((p1, i) => {
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    return { midX: (p1.x + p2.x) / 2, midY: (p1.y + p2.y) / 2, length, angle };
  });

  const areaBars = points.map((p) => ({
    x: p.x,
    y: p.y,
    barH: height - p.y,
  }));

  const barWidth = width / (data.length - 1);

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      {areaBars.map((bar, i) => (
        <View
          key={`area-${i}`}
          style={{
            position: 'absolute',
            left: bar.x,
            top: bar.y,
            width: barWidth + 1,
            height: bar.barH,
            backgroundColor: positive ? 'rgba(0,200,150,0.06)' : 'rgba(252,90,90,0.06)',
          }}
        />
      ))}
      {segments.map((seg, i) => (
        <View
          key={`seg-${i}`}
          style={{
            position: 'absolute',
            left: seg.midX - seg.length / 2,
            top: seg.midY - 1,
            width: seg.length,
            height: 2,
            backgroundColor: lineColor,
            transform: [{ rotate: `${seg.angle}deg` }],
          }}
        />
      ))}
    </View>
  );
}

// --- Stat cell --------------------------------------------------------------

function StatCell({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useColors>;
}) {
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

// --- Main screen ------------------------------------------------------------

export default function StockDetail() {
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const router = useRouter();
  const colors = useColors();
  const { user } = useAuth();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { hasSymbol, addSymbol, removeSymbol, isFull } = useWatchlist();

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [candle, setCandle] = useState<YahooCandle | null>(null);
  const [range, setRange] = useState<Range>(RANGES[1]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingChart, setLoadingChart] = useState(true);
  const [chartWidth, setChartWidth] = useState(0);

  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [marketOpen, setMarketOpen] = useState<boolean | null>(null);
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertHigh, setAlertHigh] = useState('');
  const [alertLow, setAlertLow] = useState('');
  const [savingAlert, setSavingAlert] = useState(false);

  const inWatchlist = hasSymbol(symbol ?? '');
  const isUp = (quote?.dp ?? 0) >= 0;

  useEffect(() => {
    if (!symbol) return;
    setLoadingMeta(true);
    Promise.all([fetchProfile(symbol), fetchQuote(symbol)])
      .then(([p, q]) => {
        setProfile(p);
        if (q) setQuote(q);
      })
      .finally(() => setLoadingMeta(false));
  }, [symbol]);

  useEffect(() => {
    if (!symbol) return;
    setLoadingChart(true);
    fetchYahooChart(symbol, range.interval, range.range)
      .then((c: YahooCandle) => setCandle(c.closes.length > 1 ? c : null))
      .catch(() => setCandle(null))
      .finally(() => setLoadingChart(false));
  }, [symbol, range]);

  // Request FCM permission and save token once
  useEffect(() => {
    if (!user) return;
    requestNotificationPermission().then((granted) => {
      if (granted) saveFcmToken(user.uid);
    });
  }, [user]);

  // Load existing alert from Firestore
  useEffect(() => {
    if (!user || !symbol) return;
    getAlert(user.uid, symbol).then((alert) => {
      if (!alert) return;
      setAlertEnabled(alert.enabled);
      setAlertHigh(alert.high != null ? String(alert.high) : '');
      setAlertLow(alert.low != null ? String(alert.low) : '');
    });
  }, [user, symbol]);

  useEffect(() => {
    if (!symbol) return;
    let id: ReturnType<typeof setInterval>;
    const start = async () => {
      const open = await isMarketOpen();
      setMarketOpen(open);
      if (!open) return;
      const poll = async () => {
        const q = await fetchQuote(symbol);
        if (!q) return;
        setLivePrice(q.c);
        setCandle((prev) => {
          if (!prev) return prev;
          return { ...prev, closes: [...prev.closes, q.c] };
        });
      };
      poll();
      id = setInterval(poll, 5000);
    };
    start();
    return () => clearInterval(id);
  }, [symbol]);

  const toggleWatchlist = () => {
    if (!symbol) return;
    if (inWatchlist) {
      removeSymbol(symbol);
    } else {
      addSymbol(symbol);
    }
  };

  const fmt = (n?: number) => (n != null ? `$${n.toFixed(2)}` : '—');
  const fmtB = (n?: number) => {
    if (n == null) return '—';
    if (n >= 1000) return `$${(n / 1000).toFixed(2)}B`;
    return `$${n.toFixed(0)}M`;
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
    >
      <View style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.headerSymbol}>{symbol}</Text>
          <Pressable
            onPress={toggleWatchlist}
            style={[styles.watchlistBtn, inWatchlist && styles.watchlistBtnActive]}
            disabled={!inWatchlist && isFull}
          >
            <Ionicons
              name={inWatchlist ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={
                inWatchlist
                  ? colors.accent
                  : !inWatchlist && isFull
                    ? colors.textMuted
                    : colors.textSecondary
              }
            />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {loadingMeta ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
          ) : (
            <>
              {/* Company info */}
              <View style={styles.card}>
                <View style={styles.companyRow}>
                  {profile?.logo ? (
                    <Image
                      source={{ uri: profile.logo }}
                      style={styles.logo}
                      contentFit="contain"
                    />
                  ) : (
                    <View style={styles.logoPlaceholder}>
                      <Text style={styles.logoPlaceholderText}>{symbol?.slice(0, 2)}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.companyName} numberOfLines={2}>
                      {profile?.name ?? symbol}
                    </Text>
                    <Text style={styles.companyMeta}>
                      {[profile?.exchange, profile?.finnhubIndustry].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Price */}
              <View style={styles.card}>
                <View style={styles.priceRow}>
                  <View style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.price}>{fmt(livePrice ?? quote?.c)}</Text>
                      {livePrice != null && <View style={styles.liveDot} />}
                    </View>
                    <View
                      style={[
                        styles.changeBadge,
                        { backgroundColor: isUp ? colors.gainSubtle : colors.lossSubtle },
                      ]}
                    >
                      <Ionicons
                        name={isUp ? 'trending-up' : 'trending-down'}
                        size={14}
                        color={isUp ? colors.gain : colors.loss}
                      />
                      <Text
                        style={[styles.changeText, { color: isUp ? colors.gain : colors.loss }]}
                      >
                        {quote?.d != null ? (quote.d >= 0 ? '+' : '') + quote.d.toFixed(2) : '—'} (
                        {quote?.dp != null ? (quote.dp >= 0 ? '+' : '') + quote.dp.toFixed(2) : '—'}
                        %)
                      </Text>
                    </View>
                  </View>
                  {marketOpen !== null && (
                    <View
                      style={[
                        styles.marketBadge,
                        { backgroundColor: marketOpen ? colors.gainSubtle : colors.lossSubtle },
                      ]}
                    >
                      <View
                        style={[
                          styles.marketDot,
                          { backgroundColor: marketOpen ? colors.gain : colors.loss },
                        ]}
                      />
                      <Text
                        style={[
                          styles.marketText,
                          { color: marketOpen ? colors.gain : colors.loss },
                        ]}
                      >
                        {marketOpen ? 'Market Open' : 'Market Closed'}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.statsGrid}>
                  <StatCell label="Open" value={fmt(quote?.o)} colors={colors} />
                  <StatCell label="High" value={fmt(quote?.h)} colors={colors} />
                  <StatCell label="Low" value={fmt(quote?.l)} colors={colors} />
                  <StatCell label="Prev Close" value={fmt(quote?.pc)} colors={colors} />
                  <StatCell
                    label="Market Cap"
                    value={fmtB(profile?.marketCapitalization)}
                    colors={colors}
                  />
                  <StatCell label="Currency" value={profile?.currency ?? '—'} colors={colors} />
                </View>
              </View>

              {/* Chart */}
              <View style={styles.card}>
                <View style={styles.rangeRow}>
                  {RANGES.map((r) => (
                    <Pressable
                      key={r.label}
                      onPress={() => setRange(r)}
                      style={[styles.rangeBtn, range.label === r.label && styles.rangeBtnActive]}
                    >
                      <Text
                        style={[
                          styles.rangeBtnText,
                          range.label === r.label && styles.rangeBtnTextActive,
                        ]}
                      >
                        {r.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View
                  style={styles.chartArea}
                  onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
                >
                  {loadingChart ? (
                    <ActivityIndicator color={colors.accent} />
                  ) : candle && candle.closes.length > 1 ? (
                    <LineChart
                      data={candle.closes}
                      width={chartWidth}
                      height={160}
                      positive={isUp}
                      colors={colors}
                    />
                  ) : (
                    <View style={styles.chartEmpty}>
                      <Ionicons name="bar-chart-outline" size={28} color={colors.textMuted} />
                      <Text style={styles.chartEmptyText}>No chart data</Text>
                    </View>
                  )}
                </View>

                {candle && candle.closes.length > 1 && !loadingChart && (
                  <View style={styles.chartLabels}>
                    <Text style={styles.chartLabel}>${Math.max(...candle.closes).toFixed(2)}</Text>
                    <Text style={styles.chartLabel}>${Math.min(...candle.closes).toFixed(2)}</Text>
                  </View>
                )}
              </View>

              {/* Price Alert */}
              <View style={styles.card}>
                <View style={styles.alertHeader}>
                  <View style={styles.alertTitleRow}>
                    <View style={styles.alertIconWrap}>
                      <Ionicons
                        name={alertEnabled ? 'notifications' : 'notifications-outline'}
                        size={20}
                        color={alertEnabled ? colors.accent : colors.textSecondary}
                      />
                    </View>
                    <View>
                      <Text style={styles.alertTitle}>Price Alert</Text>
                      <Text style={styles.alertSubtitle}>
                        {alertEnabled ? 'Active' : 'Get notified on price targets'}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={async () => {
                      const next = !alertEnabled;
                      setAlertEnabled(next);
                      if (!next && user && symbol) await deleteAlert(user.uid, symbol);
                    }}
                    style={[styles.toggleTrack, alertEnabled && styles.toggleTrackActive]}
                  >
                    <View style={[styles.toggleThumb, alertEnabled && styles.toggleThumbActive]} />
                  </Pressable>
                </View>

                {alertEnabled && (
                  <View style={styles.alertInputs}>
                    <View style={styles.alertInputGroup}>
                      <View style={styles.alertInputLabelRow}>
                        <Ionicons name="arrow-up-circle-outline" size={14} color={colors.gain} />
                        <Text style={styles.alertInputLabel}>Alert above</Text>
                      </View>
                      <View style={styles.alertInputWrap}>
                        <Text style={styles.alertInputPrefix}>$</Text>
                        <TextInput
                          style={styles.alertInput}
                          value={alertHigh}
                          onChangeText={setAlertHigh}
                          placeholder={quote ? quote.c.toFixed(2) : '0.00'}
                          placeholderTextColor={colors.textMuted}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                    <View style={styles.alertInputDivider} />
                    <View style={styles.alertInputGroup}>
                      <View style={styles.alertInputLabelRow}>
                        <Ionicons name="arrow-down-circle-outline" size={14} color={colors.loss} />
                        <Text style={styles.alertInputLabel}>Alert below</Text>
                      </View>
                      <View style={styles.alertInputWrap}>
                        <Text style={styles.alertInputPrefix}>$</Text>
                        <TextInput
                          style={styles.alertInput}
                          value={alertLow}
                          onChangeText={setAlertLow}
                          placeholder={quote ? quote.c.toFixed(2) : '0.00'}
                          placeholderTextColor={colors.textMuted}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                    <Pressable
                      style={({ pressed }) => [styles.alertSaveBtn, pressed && { opacity: 0.8 }]}
                      onPress={async () => {
                        if (!user || !symbol) return;
                        setSavingAlert(true);
                        try {
                          await saveAlert(user.uid, {
                            symbol,
                            enabled: alertEnabled,
                            high: alertHigh ? parseFloat(alertHigh) : undefined,
                            low: alertLow ? parseFloat(alertLow) : undefined,
                          });
                        } catch (err) {
                          console.log(err);
                          Alert.alert('Error', 'Failed to save alert. Please try again.');
                        } finally {
                          setSavingAlert(false);
                        }
                      }}
                      disabled={savingAlert}
                    >
                      <Text style={styles.alertSaveBtnText}>
                        {savingAlert ? 'Saving...' : 'Save Alert'}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerSymbol: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
    watchlistBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    watchlistBtnActive: { backgroundColor: colors.accentSubtle, borderColor: colors.accent },
    scroll: { flex: 1 },
    scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    companyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    logo: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#fff' },
    logoPlaceholder: {
      width: 48,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.accentSubtle,
      borderWidth: 1,
      borderColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoPlaceholderText: { fontSize: 14, fontWeight: '800', color: colors.accent },
    companyName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 3 },
    companyMeta: { fontSize: 12, color: colors.textSecondary },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 16,
      justifyContent: 'space-between',
    },
    price: { fontSize: 32, fontWeight: '800', color: colors.textPrimary },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
    marketBadge: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      alignSelf: 'flex-start' as const,
    },
    marketDot: { width: 6, height: 6, borderRadius: 3 },
    marketText: { fontSize: 12, fontWeight: '600' as const },
    changeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
    },
    changeText: { fontSize: 13, fontWeight: '600' },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 0,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 14,
    },
    statCell: { width: '33.33%', marginBottom: 14, paddingHorizontal: 2 },
    statLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 4,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    statValue: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    rangeRow: { flexDirection: 'row', gap: 6, marginBottom: 16 },
    rangeBtn: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rangeBtnActive: { backgroundColor: colors.accentSubtle, borderColor: colors.accent },
    rangeBtnText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    rangeBtnTextActive: { color: colors.accent },
    chartArea: { height: 160, justifyContent: 'center', alignItems: 'center' },
    chartEmpty: { alignItems: 'center', gap: 8 },
    chartEmptyText: { fontSize: 13, color: colors.textMuted },
    chartLabels: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 6,
    },
    chartLabel: { fontSize: 10, color: colors.textMuted },
    alertHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    alertTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    alertIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    alertTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    alertSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    toggleTrack: {
      width: 46,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.border,
      justifyContent: 'center',
      paddingHorizontal: 3,
    },
    toggleTrackActive: { backgroundColor: colors.accent },
    toggleThumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#fff',
    },
    toggleThumbActive: { alignSelf: 'flex-end' },
    alertInputs: { marginTop: 16, gap: 0 },
    alertInputGroup: { paddingVertical: 12 },
    alertInputDivider: { height: 1, backgroundColor: colors.border },
    alertInputLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    alertInputLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
    alertInputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      height: 44,
    },
    alertInputPrefix: { fontSize: 15, color: colors.textSecondary, marginRight: 4 },
    alertInput: { flex: 1, fontSize: 15, color: colors.textPrimary },
    alertSaveBtn: {
      marginTop: 16,
      backgroundColor: colors.accent,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    alertSaveBtnText: { fontSize: 15, fontWeight: '700', color: '#000' },
  });
}
