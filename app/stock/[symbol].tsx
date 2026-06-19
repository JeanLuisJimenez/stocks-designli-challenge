import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useWatchlist } from '@/context/watchlist';
import {
  Candle,
  CompanyProfile,
  Quote,
  fetchCandles,
  fetchProfile,
  fetchQuote,
} from '@/lib/finnhub';

const ACCENT = '#00C896';
const BG = '#0B0E11';
const SURFACE = '#141A21';
const BORDER = '#1E2A35';
const MUTED = '#4A5568';
const TEXT = '#E2E8F0';
const TEXT_DIM = '#718096';
const RED = '#FC5A5A';

type Range = { label: string; days: number; resolution: 'D' | 'W' };

const RANGES: Range[] = [
  { label: '1W', days: 7, resolution: 'D' },
  { label: '1M', days: 30, resolution: 'D' },
  { label: '3M', days: 90, resolution: 'D' },
  { label: '6M', days: 180, resolution: 'W' },
];

// ─── Line chart drawn with rotated Views ──────────────────────────────────────

function LineChart({
  data,
  width,
  height,
  positive,
}: {
  data: number[];
  width: number;
  height: number;
  positive: boolean;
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

  const lineColor = positive ? ACCENT : RED;

  const segments = points.slice(0, -1).map((p1, i) => {
    const p2 = points[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    return { midX: (p1.x + p2.x) / 2, midY: (p1.y + p2.y) / 2, length, angle };
  });

  // Area bars: thin vertical lines from each point to the bottom
  const areaBars = points.map((p) => ({
    x: p.x,
    y: p.y,
    barH: height - p.y,
  }));

  const barWidth = width / (data.length - 1);

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      {/* Area fill */}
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
      {/* Line segments */}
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

// ─── Stat cell ────────────────────────────────────────────────────────────────

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function StockDetail() {
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const router = useRouter();
  const { hasSymbol, addSymbol, removeSymbol, isFull } = useWatchlist();

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [candle, setCandle] = useState<Candle | null>(null);
  const [range, setRange] = useState<Range>(RANGES[1]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingChart, setLoadingChart] = useState(true);
  const [chartWidth, setChartWidth] = useState(0);

  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertHigh, setAlertHigh] = useState('');
  const [alertLow, setAlertLow] = useState('');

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
    fetchCandles(symbol, range.resolution, range.days)
      .then((c) => setCandle(c.s === 'ok' ? c : null))
      .catch(() => setCandle(null))
      .finally(() => setLoadingChart(false));
  }, [symbol, range]);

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
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={22} color={TEXT} />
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
            color={inWatchlist ? ACCENT : !inWatchlist && isFull ? MUTED : TEXT_DIM}
          />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loadingMeta ? (
          <ActivityIndicator color={ACCENT} style={{ marginTop: 48 }} />
        ) : (
          <>
            {/* Company info */}
            <View style={styles.card}>
              <View style={styles.companyRow}>
                {profile?.logo ? (
                  <Image source={{ uri: profile.logo }} style={styles.logo} contentFit="contain" />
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
                <Text style={styles.price}>{fmt(quote?.c)}</Text>
                <View
                  style={[
                    styles.changeBadge,
                    { backgroundColor: isUp ? '#0D2818' : '#1A0A0A' },
                  ]}
                >
                  <Ionicons
                    name={isUp ? 'trending-up' : 'trending-down'}
                    size={14}
                    color={isUp ? ACCENT : RED}
                  />
                  <Text style={[styles.changeText, { color: isUp ? ACCENT : RED }]}>
                    {quote?.d != null ? (quote.d >= 0 ? '+' : '') + quote.d.toFixed(2) : '—'}{' '}
                    ({quote?.dp != null ? (quote.dp >= 0 ? '+' : '') + quote.dp.toFixed(2) : '—'}%)
                  </Text>
                </View>
              </View>
              <View style={styles.statsGrid}>
                <StatCell label="Open" value={fmt(quote?.o)} />
                <StatCell label="High" value={fmt(quote?.h)} />
                <StatCell label="Low" value={fmt(quote?.l)} />
                <StatCell label="Prev Close" value={fmt(quote?.pc)} />
                <StatCell label="Market Cap" value={fmtB(profile?.marketCapitalization)} />
                <StatCell label="Currency" value={profile?.currency ?? '—'} />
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
                  <ActivityIndicator color={ACCENT} />
                ) : candle && candle.c.length > 1 ? (
                  <LineChart
                    data={candle.c}
                    width={chartWidth}
                    height={160}
                    positive={isUp}
                  />
                ) : (
                  <View style={styles.chartEmpty}>
                    <Ionicons name="bar-chart-outline" size={28} color={MUTED} />
                    <Text style={styles.chartEmptyText}>No chart data</Text>
                  </View>
                )}
              </View>

              {/* Y-axis labels */}
              {candle && candle.c.length > 1 && !loadingChart && (
                <View style={styles.chartLabels}>
                  <Text style={styles.chartLabel}>
                    ${Math.max(...candle.c).toFixed(2)}
                  </Text>
                  <Text style={styles.chartLabel}>
                    ${Math.min(...candle.c).toFixed(2)}
                  </Text>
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
                      color={alertEnabled ? ACCENT : TEXT_DIM}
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
                  onPress={() => setAlertEnabled((v) => !v)}
                  style={[styles.toggleTrack, alertEnabled && styles.toggleTrackActive]}
                >
                  <View style={[styles.toggleThumb, alertEnabled && styles.toggleThumbActive]} />
                </Pressable>
              </View>

              {alertEnabled && (
                <View style={styles.alertInputs}>
                  <View style={styles.alertInputGroup}>
                    <View style={styles.alertInputLabelRow}>
                      <Ionicons name="arrow-up-circle-outline" size={14} color={ACCENT} />
                      <Text style={styles.alertInputLabel}>Alert above</Text>
                    </View>
                    <View style={styles.alertInputWrap}>
                      <Text style={styles.alertInputPrefix}>$</Text>
                      <TextInput
                        style={styles.alertInput}
                        value={alertHigh}
                        onChangeText={setAlertHigh}
                        placeholder={quote ? quote.c.toFixed(2) : '0.00'}
                        placeholderTextColor={MUTED}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>
                  <View style={styles.alertInputDivider} />
                  <View style={styles.alertInputGroup}>
                    <View style={styles.alertInputLabelRow}>
                      <Ionicons name="arrow-down-circle-outline" size={14} color={RED} />
                      <Text style={styles.alertInputLabel}>Alert below</Text>
                    </View>
                    <View style={styles.alertInputWrap}>
                      <Text style={styles.alertInputPrefix}>$</Text>
                      <TextInput
                        style={styles.alertInput}
                        value={alertLow}
                        onChangeText={setAlertLow}
                        placeholder={quote ? quote.c.toFixed(2) : '0.00'}
                        placeholderTextColor={MUTED}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.alertSaveBtn, pressed && { opacity: 0.8 }]}
                  >
                    <Text style={styles.alertSaveBtnText}>Save Alert</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSymbol: { fontSize: 17, fontWeight: '700', color: TEXT },
  watchlistBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchlistBtnActive: { backgroundColor: '#0D2818', borderColor: '#1A3D2B' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 16,
  },
  // Company
  companyRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logo: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#fff' },
  logoPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#0D1F18',
    borderWidth: 1,
    borderColor: '#1A3D2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPlaceholderText: { fontSize: 14, fontWeight: '800', color: ACCENT },
  companyName: { fontSize: 15, fontWeight: '700', color: TEXT, marginBottom: 3 },
  companyMeta: { fontSize: 12, color: TEXT_DIM },
  // Price
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  price: { fontSize: 32, fontWeight: '800', color: TEXT },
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
    borderTopColor: BORDER,
    paddingTop: 14,
  },
  statCell: { width: '33.33%', marginBottom: 14, paddingHorizontal: 2 },
  statLabel: { fontSize: 11, color: MUTED, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  statValue: { fontSize: 14, fontWeight: '600', color: TEXT },
  // Chart
  rangeRow: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  rangeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: BORDER,
  },
  rangeBtnActive: { backgroundColor: '#0D2818', borderColor: ACCENT },
  rangeBtnText: { fontSize: 13, fontWeight: '600', color: TEXT_DIM },
  rangeBtnTextActive: { color: ACCENT },
  chartArea: { height: 160, justifyContent: 'center', alignItems: 'center' },
  chartEmpty: { alignItems: 'center', gap: 8 },
  chartEmptyText: { fontSize: 13, color: MUTED },
  chartLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  chartLabel: { fontSize: 10, color: MUTED },
  // Alert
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
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { fontSize: 15, fontWeight: '700', color: TEXT },
  alertSubtitle: { fontSize: 12, color: TEXT_DIM, marginTop: 2 },
  toggleTrack: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: BORDER,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  toggleTrackActive: { backgroundColor: ACCENT },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  toggleThumbActive: { alignSelf: 'flex-end' },
  alertInputs: { marginTop: 16, gap: 0 },
  alertInputGroup: { paddingVertical: 12 },
  alertInputDivider: { height: 1, backgroundColor: BORDER },
  alertInputLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  alertInputLabel: { fontSize: 12, color: TEXT_DIM, fontWeight: '500' },
  alertInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BG,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 12,
    height: 44,
  },
  alertInputPrefix: { fontSize: 15, color: TEXT_DIM, marginRight: 4 },
  alertInput: { flex: 1, fontSize: 15, color: TEXT },
  alertSaveBtn: {
    marginTop: 16,
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  alertSaveBtnText: { fontSize: 15, fontWeight: '700', color: '#000' },
});
