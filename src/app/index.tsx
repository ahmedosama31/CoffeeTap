import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, colors, Header, Notice, s, Screen } from '../components/ui';
import { kinds, machines, money, POINT_CENTS, pointsDiscount, products, type Kind, type Product } from '../domain/wallet';
import { collectPointsFromMachine, orderFromMachine } from '../services/nfc';
import { useWallet } from '../state/WalletProvider';

const kindLabels: Record<Kind, string> = { coffee: 'Hot drinks', cold: 'Cold drinks', vending: 'Snacks', popcorn: 'Popcorn', charge: 'Charging' };

export default function Home() {
  const { wallet, ready, error: storageError, pay, topUp, collectPoints } = useWallet();
  const [kind, setKind] = useState<Kind>('coffee');
  const [selected, setSelected] = useState<Product>(products[0]);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [showDemo, setShowDemo] = useState(false);
  const [usePoints, setUsePoints] = useState(true);
  const [scanFor, setScanFor] = useState<'order' | 'points'>('order');
  const [collected, setCollected] = useState('');
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  const offer = pointsDiscount(wallet.points, selected.price); // what the points could take off this item
  const price = usePoints ? offer.amount : selected.price;
  async function buy(simulate: boolean) {
    if (lock.current || !ready) return;
    lock.current = true; setBusy(true); setError(''); setCollected(''); setShowDemo(false); setScanFor('order');
    const abort = new AbortController(); controller.current = abort;
    try {
      if (wallet.balance < price) throw new Error('Not enough demo credits. Add credits to your wallet first.');
      setScanning(!simulate);
      const machine = simulate ? machines.find(m => m.kinds.includes(selected.kind))! : await orderFromMachine(abort.signal, selected);
      if (mounted.current) setScanning(false);
      const receipt = await pay(selected.id, machine.id, simulate ? 'simulation' : 'nfc', usePoints);
      if (mounted.current) router.push({ pathname: '/receipt/[id]', params: { id: receipt.id } });
    } catch (e) {
      if (mounted.current && !abort.signal.aborted) setError(e instanceof Error ? e.message : 'The purchase could not be completed. Try again.');
    } finally {
      lock.current = false; controller.current = null;
      if (mounted.current) { setBusy(false); setScanning(false); }
    }
  }
  async function collect() {
    if (lock.current || !ready) return;
    lock.current = true; setBusy(true); setError(''); setCollected(''); setScanFor('points');
    const abort = new AbortController(); controller.current = abort;
    try {
      setScanning(true);
      const { points } = await collectPointsFromMachine(abort.signal);
      if (mounted.current) setScanning(false);
      if (points > 0) await collectPoints(points); // the machine has already cleared them: save even if this screen closed
      if (mounted.current) setCollected(points > 0 ? `Collected ${points} points` : 'No points to collect yet');
    } catch (e) {
      if (mounted.current && !abort.signal.aborted) setError(e instanceof Error ? e.message : 'Your points could not be collected. Try again.');
    } finally {
      lock.current = false; controller.current = null;
      if (mounted.current) { setBusy(false); setScanning(false); }
    }
  }
  async function addCredits() {
    try { setError(''); await topUp(); }
    catch { setError('Demo credits could not be saved. Please try again.'); }
  }
  return <Screen>
    <Header />
    <View style={{ gap: 8 }}><Text style={s.eyebrow}>YOUR EVERYDAY LITTLE PICK-ME-UP</Text><Text style={s.title}>Good coffee.{'\n'}One little tap.</Text><Text style={s.subtitle}>Pick something you love. We’ll handle the demo.</Text></View>
    <View style={local.wallet}>
      <View style={s.row}><Text style={local.walletLabel}>YOUR DEMO WALLET</Text><Text style={local.tap}>)))</Text></View>
      <View><Text style={local.balance}>{ready ? (wallet.balance / 100).toFixed(2) : '—'}<Text style={{ fontSize: 16, fontWeight: '400' }}> EGP</Text></Text><Text style={local.walletCaption}>Demo credits · no real money</Text><Text style={local.points}>{ready ? `${wallet.points} points · worth ${money(wallet.points * POINT_CENTS)}` : '—'}</Text></View>
      <View style={s.row}><Text style={local.walletFoot}>COFFEETAP / MEMBER 001</Text><Pressable accessibilityRole="button" disabled={!ready || busy} onPress={addCredits} style={local.topup}><Text style={{ fontWeight: '700', color: colors.ink, fontSize: 12 }}>+ Add 100</Text></Pressable></View>
    </View>
    {(storageError || error) ? <Notice>{storageError || error}</Notice> : null}
    <View style={{ gap: 16 }}>
      <View style={s.row}><Text style={s.heading}>What’s your mood?</Text><Text style={s.note}>01 / CHOOSE</Text></View>
      <View style={local.segment}>{kinds.map(k => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: kind === k }} disabled={busy} onPress={() => { setKind(k); setSelected(products.find(p => p.kind === k)!); setError(''); }} style={[local.segmentItem, kind === k && { backgroundColor: colors.white }]}><Text style={{ color: kind === k ? colors.ink : colors.muted, fontWeight: '600' }}>{kindLabels[k]}</Text></Pressable>)}</View>
      <View style={{ gap: 10 }}>{products.filter(p => p.kind === kind).map(p => <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ checked: selected.id === p.id }} accessibilityLabel={`${p.name}, ${money(p.price)}`} disabled={busy} onPress={() => setSelected(p)} style={[local.product, selected.id === p.id && { borderColor: colors.ink, backgroundColor: '#EBEEDC' }]}>
        <View style={local.icon}><Text style={{ fontSize: 25, color: colors.ink }}>{p.icon}</Text></View><View style={{ flex: 1, gap: 4 }}><Text style={local.productName}>{p.name}</Text><Text style={{ fontSize: 11, color: colors.muted }}>{p.description}</Text></View><View style={{ alignItems: 'flex-end', gap: 8 }}><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 13 }}>{money(p.price)}</Text><View style={[local.radio, selected.id === p.id && { borderColor: colors.ink, borderWidth: 5 }]} /></View>
      </Pressable>)}</View>
    </View>
    <View style={{ gap: 12 }}><View style={s.row}><Text style={s.note}>02 / TAP & ENJOY</Text><Text style={s.note}>{money(price)} demo credits</Text></View>
      {ready && offer.pointsUsed > 0 ? <Pressable accessibilityRole="switch" accessibilityState={{ checked: usePoints }} disabled={busy} onPress={() => setUsePoints(u => !u)} style={[local.product, usePoints && { borderColor: colors.ink, backgroundColor: '#EBEEDC' }]}><Text style={[local.productName, { flex: 1 }]}>Use {offer.pointsUsed} points (−{money(offer.discount)})</Text><View style={[local.toggle, usePoints && { backgroundColor: colors.ink, alignItems: 'flex-end' }]}><View style={local.knob} /></View></Pressable> : null}
      <Button disabled={!ready || busy} onPress={() => void buy(false)}>{busy ? 'Working…' : `Tap to pay · ${money(price)}  ↗`}</Button><Button secondary disabled={!ready || busy} onPress={() => setShowDemo(true)}>Try without NFC</Button><Text style={[s.note, { textAlign: 'center' }]}>Open the scan, then hold your phone near the machine.{ '\n' }The machine starts as soon as it accepts your order.</Text></View>
    <View style={{ gap: 12 }}><View style={s.row}><Text style={s.heading}>Play & earn</Text><Text style={s.note}>03 / PLAY & EARN</Text></View><Text style={s.subtitle}>Play the game on the machine’s screen, then tap to collect your points.</Text><Button secondary disabled={!ready || busy} onPress={() => void collect()}>Collect points from machine</Button>{collected ? <Text accessibilityLiveRegion="polite" style={[local.productName, { textAlign: 'center' }]}>{collected}</Text> : null}</View>
    <Pressable accessibilityRole="button" onPress={() => router.push('/history')} disabled={busy} style={[s.row, { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 20 }]}><View><Text style={s.heading}>Your little rituals</Text><Text style={s.note}>{wallet.receipts.length} demo purchases</Text></View><Text style={{ color: colors.ink, fontSize: 22 }}>↗</Text></Pressable>
    <Modal visible={scanning} transparent animationType="fade" onRequestClose={() => controller.current?.abort()}><View style={local.overlay}><View style={local.sheet}><View style={local.scanCircle}><Text style={{ color: colors.ink, fontSize: 44 }}>)))</Text></View><Text style={s.heading}>{scanFor === 'points' ? 'Ready to collect your points' : 'Ready for your tap'}</Text><Text style={[s.subtitle, { textAlign: 'center' }]}>Hold the top or back of your phone close to the machine’s NFC area{scanFor === 'points' ? ' to collect the points from your game.' : '.'}</Text><ActivityIndicator color={colors.ink} /><Button secondary onPress={() => controller.current?.abort()}>Cancel scan</Button></View></View></Modal>
    <Modal visible={showDemo} transparent animationType="fade" onRequestClose={() => setShowDemo(false)}><View style={local.overlay}><View style={local.sheet}><Text style={s.eyebrow}>SIMULATED TAP</Text><Text style={s.heading}>Try a demo purchase</Text><Text style={s.subtitle}>Buy {selected.name} for {money(price)} in fake credits. This skips the NFC scan and saves a receipt marked “Simulated tap”.</Text><Button onPress={() => void buy(true)}>Use demo credits</Button><Button secondary onPress={() => setShowDemo(false)}>Go back</Button></View></View></Modal>
  </Screen>;
}
const local = StyleSheet.create({
  wallet: { backgroundColor: colors.ink, borderRadius: 25, padding: 23, gap: 22 },
  walletLabel: { color: '#BFCDC3', fontSize: 10, letterSpacing: 1.8, fontWeight: '600' },
  tap: { color: colors.lime, fontSize: 20, letterSpacing: -4, paddingRight: 4 },
  balance: { color: colors.lime, fontSize: 44, fontWeight: '600', letterSpacing: -1.8 },
  walletCaption: { color: '#BFCDC3', fontSize: 12, marginTop: 4 },
  points: { color: colors.lime, fontSize: 13, fontWeight: '600', marginTop: 6 },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: '#CDD1C7', alignItems: 'flex-start' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
  walletFoot: { color: '#BFCDC3', fontSize: 9, letterSpacing: 1.2 },
  topup: { backgroundColor: colors.lime, borderRadius: 22, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  segment: { padding: 4, borderRadius: 14, backgroundColor: '#E7E8DF', flexDirection: 'row', flexWrap: 'wrap' },
  segmentItem: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 11 },
  product: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12, backgroundColor: colors.white, borderRadius: 18, borderWidth: 1.5, borderColor: 'transparent' },
  icon: { width: 47, height: 52, backgroundColor: '#F5F3EC', alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  productName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  radio: { width: 15, height: 15, borderRadius: 10, borderColor: '#CDD1C7', borderWidth: 1.5 },
  overlay: { flex: 1, backgroundColor: '#102B25BB', padding: 24, justifyContent: 'center', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 420, borderRadius: 28, backgroundColor: colors.bg, padding: 28, gap: 20 },
  scanCircle: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.lime, alignSelf: 'center', justifyContent: 'center', alignItems: 'center' },
});
