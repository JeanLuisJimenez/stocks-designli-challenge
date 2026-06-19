import { Colors, ColorKey } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: ColorKey,
): string {
  const theme = useColorScheme() ?? 'dark';
  const colorFromProps = props[theme];
  return colorFromProps ?? Colors[theme][colorName];
}

export function useColors() {
  const theme = useColorScheme() ?? 'dark';
  return Colors[theme];
}
