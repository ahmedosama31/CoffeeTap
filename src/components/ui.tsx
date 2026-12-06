import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
export const colors = { bg: '#F5F3EC', ink: '#173C33', muted: '#65766F', line: '#DEDFD5', white: '#FFFFFF', lime: '#DDF394', orange: '#C76E44' };
export function Screen({ children }: { children: React.ReactNode }) {
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><ScrollView contentContainerStyle={s.page}>{children}</ScrollView></SafeAreaView>;
}
export function Header({ back = false }: { back?: boolean }) {
  return <View style={s.row}>{back ? <Link href="/" style={s.back}>← Wallet</Link> : <Text style={s.brand}>coffee<Text style={{ color: colors.orange }}>tap</Text><Text style={{ fontSize: 17 }}> ↗</Text></Text>}<View style={s.pill}><View style={s.dot} /><Text style={s.pillText}>DEMO MODE</Text></View></View>;
}
export function Button({ children, onPress, disabled, secondary = false, style }: { children: React.ReactNode; onPress: () => void; disabled?: boolean; secondary?: boolean; style?: ViewStyle }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, disabled && { opacity: .45 }, pressed && { opacity: .78 }, style]}><Text style={[s.buttonText, secondary && { color: colors.ink }]}>{children}</Text></Pressable>;
}
export function Notice({ children }: { children: React.ReactNode }) { return <View accessibilityRole="alert" style={s.notice}><Text style={s.note}>{children}</Text></View>; }
export const s = StyleSheet.create({
  page: { padding: 24, paddingBottom: 40, width: '100%', maxWidth: 540, alignSelf: 'center', gap: 24 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { fontSize: 27, fontWeight: '800', letterSpacing: -1.5, color: colors.ink },
  back: { color: colors.ink, fontSize: 16, fontWeight: '600', paddingVertical: 8 },
  pill: { borderWidth: 1, borderColor: colors.line, borderRadius: 30, paddingVertical: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillText: { fontSize: 9, letterSpacing: 1.4, fontWeight: '800', color: colors.ink },
  dot: { width: 5, height: 5, borderRadius: 5, backgroundColor: colors.orange },
  eyebrow: { fontSize: 10, letterSpacing: 2, fontWeight: '700', color: colors.muted },
  title: { fontSize: 36, lineHeight: 41, letterSpacing: -1.4, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 14, lineHeight: 22, color: colors.muted },
  heading: { fontSize: 20, fontWeight: '700', letterSpacing: -.4, color: colors.ink },
  note: { fontSize: 12, lineHeight: 19, color: colors.muted },
  button: { backgroundColor: colors.ink, minHeight: 54, borderRadius: 17, padding: 16, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line },
  notice: { borderRadius: 14, padding: 15, backgroundColor: '#F1E5D7' },
  card: { padding: 20, borderRadius: 22, backgroundColor: colors.white, gap: 18 },
  divider: { height: 1, backgroundColor: colors.line },
});
