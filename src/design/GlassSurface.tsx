import type { PropsWithChildren } from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView } from 'expo-glass-effect';
import { benchlessColors } from './tokens';

type GlassSurfaceProps = PropsWithChildren<{
  darkMode: boolean;
  liquidGlassEnabled: boolean;
  reduceTransparency: boolean;
  style?: StyleProp<ViewStyle>;
}>;

/** Native Liquid Glass where supported, with readable themed fallbacks elsewhere. */
export function GlassSurface({ darkMode, liquidGlassEnabled, reduceTransparency, style, children }: GlassSurfaceProps) {
  const colors = darkMode ? benchlessColors.dark : benchlessColors.light;
  const nativeGlass = liquidGlassEnabled && !reduceTransparency;
  const opaqueFallback = reduceTransparency || Platform.OS === 'android';

  return <GlassView
    glassEffectStyle={nativeGlass ? 'regular' : 'none'}
    isInteractive={nativeGlass}
    colorScheme={darkMode ? 'dark' : 'light'}
    style={[styles.surface, { backgroundColor: opaqueFallback ? colors.surface : nativeGlass ? 'transparent' : colors.glassFallback, borderColor: colors.border }, style]}
  >{children}</GlassView>;
}

const styles = StyleSheet.create({
  surface: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
