import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/auth';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
const ERROR_COLOR = '#FC5A5A';

const FIREBASE_ERRORS: Record<string, string> = {
  'auth/invalid-email': 'Invalid email address.',
  'auth/user-not-found': 'No account found with this email.',
  'auth/wrong-password': 'Incorrect password.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Try again later.',
  'auth/invalid-credential': 'Invalid email or password.',
};

export default function Login() {
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isSignUp = mode === 'signup';

  const handleSubmit = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Please fill in all fields.');
      return;
    }
    setLoading(true);
    try {
      if (isSignUp) {
        await signUp(email.trim(), password);
      } else {
        await signIn(email.trim(), password);
      }
    } catch (e: any) {
      console.error(e);
      const msg = FIREBASE_ERRORS[e?.code] ?? 'Something went wrong. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
    setError('');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoRow}>
            <View style={styles.logoIcon}>
              <Ionicons name="trending-up" size={22} color={ACCENT} />
            </View>
            <Text style={styles.logoText}>StockTrack</Text>
          </View>
          <Text style={styles.title}>{isSignUp ? 'Create account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>
            {isSignUp ? 'Start tracking your portfolio' : 'Sign in to your portfolio'}
          </Text>
        </View>

        {/* Ticker tape */}
        <View style={styles.ticker}>
          {TICKERS.map((t, i) => (
            <View key={i} style={styles.tickerItem}>
              <Text style={styles.tickerSymbol}>{t.symbol}</Text>
              <Text style={[styles.tickerChange, { color: t.up ? ACCENT : ERROR_COLOR }]}>
                {t.up ? '▲' : '▼'} {t.change}
              </Text>
            </View>
          ))}
        </View>

        {/* Form */}
        <View style={styles.form}>
          {/* Error banner */}
          {!!error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={ERROR_COLOR} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.fieldWrapper}>
            <Text style={styles.label}>Email</Text>
            <View style={[styles.inputRow, focused === 'email' && styles.inputFocused]}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={focused === 'email' ? ACCENT : MUTED}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={MUTED}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
              />
            </View>
          </View>

          <View style={styles.fieldWrapper}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Password</Text>
              {!isSignUp && (
                <Pressable>
                  <Text style={styles.forgotText}>Forgot password?</Text>
                </Pressable>
              )}
            </View>
            <View style={[styles.inputRow, focused === 'password' && styles.inputFocused]}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={focused === 'password' ? ACCENT : MUTED}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={MUTED}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
              />
              <Pressable onPress={() => setShowPassword((v) => !v)} style={styles.eyeBtn}>
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={MUTED}
                />
              </Pressable>
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.submitBtn,
              pressed && styles.submitBtnPressed,
              loading && styles.submitBtnDisabled,
            ]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#000" size="small" />
            ) : (
              <>
                <Text style={styles.submitText}>{isSignUp ? 'Create Account' : 'Sign In'}</Text>
                <Ionicons name="arrow-forward" size={18} color="#000" />
              </>
            )}
          </Pressable>
        </View>

        <Pressable onPress={toggleMode}>
          <Text style={styles.footer}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <Text style={styles.toggleLink}>{isSignUp ? 'Sign in' : 'Sign up'}</Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const TICKERS = [
  { symbol: 'AAPL', change: '1.24%', up: true },
  { symbol: 'TSLA', change: '2.87%', up: false },
  { symbol: 'MSFT', change: '0.93%', up: true },
  { symbol: 'NVDA', change: '3.41%', up: true },
  { symbol: 'AMZN', change: '0.61%', up: false },
];

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 24,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 28,
  },
  logoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#0D2818',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1A3D2B',
  },
  logoText: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT,
    letterSpacing: 0.3,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: TEXT,
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    color: TEXT_DIM,
  },
  ticker: {
    flexDirection: 'row',
    gap: 16,
    backgroundColor: SURFACE,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
  },
  tickerItem: {
    alignItems: 'center',
    gap: 2,
  },
  tickerSymbol: {
    fontSize: 11,
    fontWeight: '700',
    color: TEXT_DIM,
    letterSpacing: 0.5,
  },
  tickerChange: {
    fontSize: 11,
    fontWeight: '600',
  },
  form: {
    gap: 16,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1A0A0A',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#3D1515',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    color: ERROR_COLOR,
    fontSize: 13,
    flex: 1,
  },
  fieldWrapper: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_DIM,
    letterSpacing: 0.3,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotText: {
    fontSize: 13,
    color: ACCENT,
    fontWeight: '500',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    height: 52,
  },
  inputFocused: {
    borderColor: ACCENT,
    backgroundColor: '#0D1F18',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: TEXT,
  },
  eyeBtn: {
    padding: 4,
    marginLeft: 8,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT,
    borderRadius: 12,
    height: 52,
    gap: 8,
    marginTop: 4,
  },
  submitBtnPressed: {
    opacity: 0.85,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    letterSpacing: 0.2,
  },
  footer: {
    textAlign: 'center',
    color: TEXT_DIM,
    fontSize: 14,
    marginTop: 32,
  },
  toggleLink: {
    color: ACCENT,
    fontWeight: '600',
  },
});
