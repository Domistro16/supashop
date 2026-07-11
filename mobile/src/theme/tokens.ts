import { Platform, TextStyle, ViewStyle } from 'react-native';

/**
 * Native representation of the Tailwind token system in app/globals.css.
 * Keeping these values together makes visual changes stay in lock-step with
 * the existing SupaShop web experience.
 */
export const palette = {
  white: '#ffffff',
  black: '#101828',
  brand: {
    25: '#f2f7ff',
    50: '#ecf3ff',
    100: '#dde9ff',
    200: '#c2d6ff',
    300: '#9cb9ff',
    400: '#7592ff',
    500: '#465fff',
    600: '#3641f5',
    700: '#2a31d8',
    800: '#252dae',
    900: '#262e89',
    950: '#161950',
  },
  gray: {
    25: '#fcfcfd',
    50: '#f9fafb',
    100: '#f2f4f7',
    200: '#e4e7ec',
    300: '#d0d5dd',
    400: '#98a2b3',
    500: '#667085',
    600: '#475467',
    700: '#344054',
    800: '#1d2939',
    900: '#101828',
    950: '#0c111d',
    dark: '#1a2231',
  },
  success: { 25: '#f6fef9', 50: '#ecfdf3', 100: '#d1fadf', 300: '#6ce9a6', 500: '#12b76a', 600: '#039855', 700: '#027a48', 900: '#054f31' },
  error: { 25: '#fffbfa', 50: '#fef3f2', 100: '#fee4e2', 300: '#fda29b', 500: '#f04438', 600: '#d92d20', 700: '#b42318', 900: '#7a271a' },
  warning: { 25: '#fffcf5', 50: '#fffaeb', 100: '#fef0c7', 300: '#fec84b', 500: '#f79009', 600: '#dc6803', 700: '#b54708', 900: '#7a271a' },
  orange: { 50: '#fff6ed', 100: '#ffead5', 300: '#feb273', 500: '#fb6514', 600: '#ec4a0a', 700: '#c4320a' },
  purple: '#7a5af8',
  pink: '#ee46bc',
} as const;

export type Theme = {
  dark: boolean;
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  divider: string;
  brand: string;
  brandPressed: string;
  brandSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
};

export const lightTheme: Theme = {
  dark: false,
  background: palette.gray[50],
  surface: palette.white,
  surfaceMuted: palette.gray[50],
  surfaceRaised: palette.white,
  text: palette.gray[900],
  textMuted: palette.gray[600],
  textSubtle: palette.gray[500],
  border: palette.gray[200],
  divider: palette.gray[100],
  brand: palette.brand[500],
  brandPressed: palette.brand[600],
  brandSoft: palette.brand[50],
  success: palette.success[600],
  successSoft: palette.success[50],
  warning: palette.warning[600],
  warningSoft: palette.warning[50],
  danger: palette.error[600],
  dangerSoft: palette.error[50],
  overlay: 'rgba(16, 24, 40, 0.46)',
};

export const darkTheme: Theme = {
  dark: true,
  background: palette.gray[900],
  surface: palette.gray.dark,
  surfaceMuted: palette.gray[800],
  surfaceRaised: palette.gray[800],
  text: '#f9fafb',
  textMuted: palette.gray[300],
  textSubtle: palette.gray[400],
  border: palette.gray[700],
  divider: palette.gray[800],
  brand: palette.brand[400],
  brandPressed: palette.brand[300],
  brandSoft: 'rgba(70, 95, 255, 0.16)',
  success: palette.success[300],
  successSoft: 'rgba(18, 183, 106, 0.14)',
  warning: palette.warning[300],
  warningSoft: 'rgba(247, 144, 9, 0.14)',
  danger: palette.error[300],
  dangerSoft: 'rgba(240, 68, 56, 0.14)',
  overlay: 'rgba(0, 0, 0, 0.62)',
};

export const font = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
  extrabold: 'Outfit_800ExtraBold',
} as const;

export const type = {
  display: { fontFamily: font.bold, fontSize: 30, lineHeight: 38 } satisfies TextStyle,
  title: { fontFamily: font.bold, fontSize: 24, lineHeight: 32 } satisfies TextStyle,
  heading: { fontFamily: font.semibold, fontSize: 20, lineHeight: 30 } satisfies TextStyle,
  subheading: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24 } satisfies TextStyle,
  body: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
  bodyMedium: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 } satisfies TextStyle,
  label: { fontFamily: font.medium, fontSize: 12, lineHeight: 18 } satisfies TextStyle,
  caption: { fontFamily: font.regular, fontSize: 12, lineHeight: 18 } satisfies TextStyle,
} as const;

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, xxxl: 40 } as const;
export const radius = { sm: 8, md: 10, lg: 12, xl: 16, xxl: 20, pill: 999 } as const;

export const shadow = {
  xs: Platform.select<ViewStyle>({
    ios: { shadowColor: '#101828', shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
    android: { elevation: 1 },
    default: {},
  }),
  sm: Platform.select<ViewStyle>({
    ios: { shadowColor: '#101828', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
    android: { elevation: 2 },
    default: {},
  }),
  md: Platform.select<ViewStyle>({
    ios: { shadowColor: '#101828', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 4 },
    default: {},
  }),
} as const;

export const getStatusColors = (theme: Theme, status?: string | null) => {
  const normalized = (status || '').toLowerCase();
  if (['completed', 'paid', 'active', 'accepted', 'ready_for_collection'].some((value) => normalized.includes(value))) {
    return { text: theme.success, background: theme.successSoft };
  }
  if (['pending', 'review', 'draft', 'payment'].some((value) => normalized.includes(value))) {
    return { text: theme.warning, background: theme.warningSoft };
  }
  if (['cancelled', 'failed', 'overdue', 'error'].some((value) => normalized.includes(value))) {
    return { text: theme.danger, background: theme.dangerSoft };
  }
  return { text: theme.textMuted, background: theme.surfaceMuted };
};
