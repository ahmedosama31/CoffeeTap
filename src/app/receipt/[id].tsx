import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, colors, Header, Notice, s, Screen } from '../../components/ui';
import { money } from '../../domain/wallet';
import { useWallet } from '../../state/WalletProvider';
export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { wallet, ready, error } = useWallet();
  const receipt = wallet.receipts.find(r => r.id === id);
  if (!ready || !receipt) return <Screen><Header back /><Notice>{error || (!ready ? 'Loading receipt…' : 'This receipt was not found on this phone.')}</Notice></Screen>;
  const points = receipt.pointsUsed ? [['Price', money(receipt.amount + (receipt.discount ?? 0))], ['Points used', `${receipt.pointsUsed} points (−${money(receipt.discount ?? 0)})`]] : [];
  const rows = [['Item', receipt.productName], ...points, ['Machine', receipt.machineName], ['Method', receipt.source === 'nfc' ? 'NFC tag scan' : 'Simulated tap'], ['When', new Date(receipt.createdAt).toLocaleString()], ['Wallet after purchase', money(receipt.balanceAfter)], ['Receipt', receipt.id]];
  return <Screen><Header back /><View style={{ alignItems: 'center', gap: 14, paddingVertical: 20 }}><View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 42, color: colors.ink }}>✓</Text></View><Text style={s.eyebrow}>DEMO PURCHASE COMPLETE</Text><Text style={[s.title, { textAlign: 'center' }]}>That’s a good tap.</Text><Text style={s.subtitle}>Payment successful · demo credits only</Text></View><View style={s.card}><Text style={[s.title, { textAlign: 'center' }]}>{money(receipt.amount)}</Text><View style={s.divider} />{rows.map(([label, value]) => <View key={label} style={s.row}><Text style={[s.note, { flex: 1 }]}>{label}</Text><Text selectable style={{ color: colors.ink, fontSize: 12, flex: 1.4, textAlign: 'right', fontWeight: '600' }}>{value}</Text></View>)}</View><Notice>{receipt.source === 'simulation' ? 'This purchase used a simulated tap, so the machine was not started. ' : 'The machine accepted your order. '}No real payment was made.</Notice><Button onPress={() => router.replace('/')}>Back to your wallet</Button><Button secondary onPress={() => router.replace('/history')}>View purchase history</Button></Screen>;
}
