export const colors = {
  surface: '#000000',
  onSurface: '#E1E1E1',
  surfaceSecondary: '#121212',
  onSurfaceSecondary: '#D4D4D8',
  surfaceTertiary: '#1C1C1E',
  onSurfaceTertiary: '#A1A1AA',
  surfaceInverse: '#F4F4F5',
  onSurfaceInverse: '#09090B',
  brand: '#10B981',
  brandPrimary: '#10B981',
  onBrandPrimary: '#022C22',
  brandSecondary: '#059669',
  brandTertiary: '#064E3B',
  onBrandTertiary: '#A7F3D0',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  onError: '#450A0A',
  info: '#3F3F46',
  border: '#27272A',
  borderStrong: '#3F3F46',
  divider: '#18181B',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

// System fonts with weight (no external font packages per project rules)
export const type = {
  displayBold: { fontWeight: '800' as const, letterSpacing: -0.5 },
  displaySemi: { fontWeight: '700' as const, letterSpacing: -0.3 },
  displayMed: { fontWeight: '600' as const, letterSpacing: -0.2 },
  textReg: { fontWeight: '400' as const },
  textMed: { fontWeight: '500' as const },
  textBold: { fontWeight: '700' as const },
};
