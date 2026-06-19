import { Platform } from 'react-native';

export const Colors = {
  dark: {
    // Backgrounds
    background: '#0B0E11',
    surface: '#141A21',
    surfaceRaised: '#1C2531',

    // Borders
    border: '#1E2A35',
    borderStrong: '#2A3A4A',

    // Text
    textPrimary: '#E2E8F0',
    textSecondary: '#718096',
    textMuted: '#4A5568',

    // Brand accent
    accent: '#00C896',
    accentSubtle: '#0D2818',

    // Semantic — gains / losses / warning
    gain: '#00C896',
    gainSubtle: '#0D2818',
    loss: '#FC5A5A',
    lossSubtle: '#1A0A0A',
    warning: '#F6AD55',
    warningSubtle: '#1A1200',

    // Legacy keys (used by expo-router ThemeProvider + useThemeColor)
    text: '#E2E8F0',
    tint: '#00C896',
    icon: '#718096',
    tabIconDefault: '#4A5568',
    tabIconSelected: '#00C896',
  },

  light: {
    // Backgrounds
    background: '#F4F6F9',
    surface: '#FFFFFF',
    surfaceRaised: '#EEF2F7',

    // Borders
    border: '#D8E0EA',
    borderStrong: '#B0BEC5',

    // Text
    textPrimary: '#0F1923',
    textSecondary: '#4A5568',
    textMuted: '#90A0B4',

    // Brand accent
    accent: '#00A87E',
    accentSubtle: '#E0F7F1',

    // Semantic — gains / losses / warning
    gain: '#00A87E',
    gainSubtle: '#E0F7F1',
    loss: '#E53E3E',
    lossSubtle: '#FFF5F5',
    warning: '#C05621',
    warningSubtle: '#FFFAF0',

    // Legacy keys (used by expo-router ThemeProvider + useThemeColor)
    text: '#0F1923',
    tint: '#00A87E',
    icon: '#4A5568',
    tabIconDefault: '#90A0B4',
    tabIconSelected: '#00A87E',
  },
} as const;

export type ColorScheme = typeof Colors.dark & typeof Colors.light;
export type ColorKey = keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 9999,
} as const;
