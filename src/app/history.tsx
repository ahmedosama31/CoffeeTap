import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, colors, Header, Notice, s, Screen } from '../components/ui';
import { money } from '../domain/wallet';
import { useWallet } from '../state/WalletProvider';
export default function History() {
  const { wallet, ready, error } = useWallet();
  return <Screen><Header back /><View style={{ gap: 8 }}><Text style={s.eyebrow}>YOUR DEMO PURCHASES</Text><Text style={s.title}>A little history.</Text><Text style={s.subtitle}>Every tap, saved on this phone.</Text></View>
    {error ? <Notice>{error}</Notice> : !ready ? <Text style={s.note}>Loading your wallet…</Text> : wallet.receipts.length === 0 ? <View style={s.card}><Text style={s.heading}>Your first cup awaits.</Text><Text style={s.subtitle}>Make an NFC or simulated purchase to see your receipt here.</Text><Button onPress={() => router.replace('/')}>Choose something good</Button></View> : wallet.receipts.map(r => <Pressable accessibilityRole="button" accessibilityLabel={`View receipt for ${r.productName}`} key={r.id} onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: r.id } })} style={s.card}><View style={s.row}><Text style={s.heading}>{r.productName}</Text><Text style={{ color: colors.ink, fontWeight: '700' }}>−{money(r.amount)}</Text></View><View style={s.row}><Text style={s.note}>{new Date(r.createdAt).toLocaleString()}</Text><Text style={[s.note, { color: r.source === 'nfc' ? colors.ink : colors.orange }]}>{r.source === 'nfc' ? 'NFC scan' : 'Simulated tap'} ↗</Text></View>{r.pointsUsed ? <Text style={s.note}>{r.pointsUsed} points used · −{money(r.discount ?? 0)}</Text> : null}</Pressable>)}
    <Notice>All purchases use fake credits. No money is charged. Only NFC purchases start the machine.</Notice>
  </Screen>;
}
