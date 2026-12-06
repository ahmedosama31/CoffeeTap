export type Product = { id: string; name: string; description: string; price: number; kind: 'coffee' | 'vending'; icon: string };
export const products: Product[] = [
  { id: 'tea', name: 'Tea', description: 'Freshly boiled, ready to steep.', price: 1500, kind: 'coffee', icon: '☕' },
  { id: 'espresso', name: 'Espresso', description: 'Small cup. Big energy.', price: 2500, kind: 'coffee', icon: '☕' },
  { id: 'latte', name: 'Caffè latte', description: 'Espresso meets silky milk.', price: 4000, kind: 'coffee', icon: '☕' },
  { id: 'cappuccino', name: 'Cappuccino', description: 'A little foam, a little joy.', price: 3500, kind: 'coffee', icon: '☕' },
  { id: 'chips', name: 'Chips', description: 'Crisp, salty, gone too soon.', price: 1500, kind: 'vending', icon: '▤' },
  { id: 'water', name: 'Mineral water', description: 'A refreshing little reset.', price: 1000, kind: 'vending', icon: '◉' },
  { id: 'snack', name: 'Chocolate bar', description: 'Your afternoon pick-me-up.', price: 2000, kind: 'vending', icon: '▤' },
];
export type Machine = { id: string; name: string; kinds: Product['kind'][] };
export const machines: Machine[] = [
  { id: 'coffee-01', name: 'Coffee machine 01', kinds: ['coffee', 'vending'] }, // kettle and spring on one board
  { id: 'vending-01', name: 'Vending machine 01', kinds: ['vending'] },
];
export type Receipt = { id: string; productId: string; productName: string; amount: number; machineId: string; machineName: string; createdAt: string; source: 'nfc' | 'simulation'; balanceAfter: number };
export type Wallet = { version: 1; balance: number; receipts: Receipt[] };
export const freshWallet = (): Wallet => ({ version: 1, balance: 20000, receipts: [] });
export const money = (cents: number) => `${(cents / 100).toFixed(2)} EGP`;
export function machineFromUri(uri: string): Machine {
  const match = /^coffeetap:\/\/machine\/([a-z0-9-]+)$/.exec(uri);
  const machine = machines.find(m => m.id === match?.[1]);
  if (!machine) throw new Error('This tag is not a registered CoffeeTap machine. Try the machine’s demo tag.');
  return machine;
}
export function checkSells(machine: Machine, product: Product): void {
  if (!machine.kinds.includes(product.kind)) throw new Error('This item belongs to a different machine. Tap the correct machine.');
}
export function purchase(wallet: Wallet, productId: string, machineId: string, source: Receipt['source'], id: string, createdAt: string): { wallet: Wallet; receipt: Receipt } {
  const existing = wallet.receipts.find(r => r.id === id);
  if (existing) return { wallet, receipt: existing };
  const product = products.find(p => p.id === productId);
  const machine = machines.find(m => m.id === machineId);
  if (!product || !machine) throw new Error('Unknown product or machine.');
  checkSells(machine, product);
  if (wallet.balance < product.price) throw new Error('Not enough demo credits. Add credits to your wallet and try again.');
  const balance = wallet.balance - product.price;
  const receipt: Receipt = { id, productId, productName: product.name, amount: product.price, machineId, machineName: machine.name, createdAt, source, balanceAfter: balance };
  return { wallet: { version: 1, balance, receipts: [receipt, ...wallet.receipts] }, receipt };
}
export function restoreWallet(raw: string | null): Wallet {
  if (raw === null) return freshWallet();
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object') throw new Error('Invalid wallet');
  const w = data as Wallet;
  if (w.version !== 1 || !Number.isSafeInteger(w.balance) || w.balance < 0 || !Array.isArray(w.receipts)) throw new Error('Invalid wallet');
  const ids = new Set<string>();
  for (const r of w.receipts) {
    const product = products.find(p => p.id === r?.productId);
    const machine = machines.find(m => m.id === r?.machineId);
    if (!r || typeof r.id !== 'string' || ids.has(r.id) || !product || !machine || !machine.kinds.includes(product.kind) || r.amount !== product.price || r.productName !== product.name || r.machineName !== machine.name || !Number.isSafeInteger(r.balanceAfter) || r.balanceAfter < 0 || typeof r.createdAt !== 'string' || !Number.isFinite(Date.parse(r.createdAt)) || !['nfc', 'simulation'].includes(r.source)) throw new Error('Invalid receipt');
    ids.add(r.id);
  }
  return w;
}
