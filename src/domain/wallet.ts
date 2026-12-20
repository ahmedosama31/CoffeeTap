export const kinds = ['coffee', 'cold', 'vending', 'popcorn', 'charge'] as const;
export type Kind = (typeof kinds)[number];
export type Product = { id: string; name: string; description: string; price: number; kind: Kind; icon: string; formerNames?: string[] };
export const products: Product[] = [
  { id: 'tea', name: 'Tea', description: 'Freshly boiled, ready to steep.', price: 1500, kind: 'coffee', icon: '☕' },
  { id: 'coffee', name: 'Coffee', description: 'Small cup. Big energy.', price: 2500, kind: 'coffee', icon: '☕' },
  { id: 'chips', name: 'Hohos', description: 'Soft cake, creamy middle, gone too soon.', price: 1500, kind: 'vending', icon: '▤', formerNames: ['Chips'] },
  { id: 'popcorn', name: 'Popcorn', description: 'Hot, fresh and popped while you wait.', price: 2000, kind: 'popcorn', icon: '🍿' },
  { id: 'pepsi', name: 'Pepsi', description: 'Ice-cold fizz, poured into your cup.', price: 2000, kind: 'cold', icon: '🥤' },
  { id: 'charge', name: 'Phone charging', description: '10 minutes of power for your phone.', price: 1000, kind: 'charge', icon: '🔌' },
];
// No longer on the menu. Kept so receipts saved before the menu was cut still load and check out.
const retiredProducts: Product[] = [
  { id: 'espresso', name: 'Espresso', description: '', price: 2500, kind: 'coffee', icon: '☕' },
  { id: 'latte', name: 'Caffè latte', description: '', price: 4000, kind: 'coffee', icon: '☕' },
  { id: 'cappuccino', name: 'Cappuccino', description: '', price: 3500, kind: 'coffee', icon: '☕' },
  { id: 'water', name: 'Mineral water', description: '', price: 1000, kind: 'vending', icon: '◉' },
  { id: 'snack', name: 'Chocolate bar', description: '', price: 2000, kind: 'vending', icon: '▤' },
];
export type Machine = { id: string; name: string; kinds: Product['kind'][] };
export const machines: Machine[] = [
  { id: 'coffee-01', name: 'Coffee machine 01', kinds: ['coffee', 'cold', 'vending', 'popcorn', 'charge'] }, // everything on one board
  { id: 'vending-01', name: 'Vending machine 01', kinds: ['vending'] },
];
// Game points: collected from the machine, spent as a discount. 1 point = 0.10 EGP.
export const POINT_CENTS = 10;
// discount and pointsUsed are missing on receipts saved before points existed: read them as 0.
export type Receipt = { id: string; productId: string; productName: string; amount: number; discount?: number; pointsUsed?: number; machineId: string; machineName: string; createdAt: string; source: 'nfc' | 'simulation'; balanceAfter: number };
export type Wallet = { version: 1; balance: number; points: number; receipts: Receipt[] };
export const freshWallet = (): Wallet => ({ version: 1, balance: 20000, points: 0, receipts: [] });
export const money = (cents: number) => `${(cents / 100).toFixed(2)} EGP`;
const isCount = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
export function machineFromUri(uri: string): Machine {
  const match = /^coffeetap:\/\/machine\/([a-z0-9-]+)$/.exec(uri);
  const machine = machines.find(m => m.id === match?.[1]);
  if (!machine) throw new Error('This tag is not a registered CoffeeTap machine. Try the machine’s demo tag.');
  return machine;
}
export function checkSells(machine: Machine, product: Product): void {
  if (!machine.kinds.includes(product.kind)) throw new Error('This item belongs to a different machine. Tap the correct machine.');
}
// The price after spending up to `points`. Points never take it below 0; unused points are kept.
export function pointsDiscount(points: number, price: number): { pointsUsed: number; discount: number; amount: number } {
  const pointsUsed = Math.min(points, Math.floor(price / POINT_CENTS));
  const discount = pointsUsed * POINT_CENTS;
  return { pointsUsed, discount, amount: price - discount };
}
export function addPoints(wallet: Wallet, n: number): Wallet {
  if (!isCount(n)) throw new Error('Invalid number of points.');
  const points = wallet.points + n;
  if (!Number.isSafeInteger(points)) throw new Error('Points limit reached.');
  return { ...wallet, points };
}
export function purchase(wallet: Wallet, productId: string, machineId: string, source: Receipt['source'], id: string, createdAt: string, usePoints = false): { wallet: Wallet; receipt: Receipt } {
  const existing = wallet.receipts.find(r => r.id === id);
  if (existing) return { wallet, receipt: existing };
  const product = products.find(p => p.id === productId);
  const machine = machines.find(m => m.id === machineId);
  if (!product || !machine) throw new Error('Unknown product or machine.');
  checkSells(machine, product);
  const { pointsUsed, discount, amount } = pointsDiscount(usePoints ? wallet.points : 0, product.price);
  if (wallet.balance < amount) throw new Error('Not enough demo credits. Add credits to your wallet and try again.');
  const balance = wallet.balance - amount;
  const receipt: Receipt = { id, productId, productName: product.name, amount, discount, pointsUsed, machineId, machineName: machine.name, createdAt, source, balanceAfter: balance };
  return { wallet: { version: 1, balance, points: wallet.points - pointsUsed, receipts: [receipt, ...wallet.receipts] }, receipt };
}
function isValidReceipt(r: Receipt | null | undefined, ids: Set<string>): boolean {
  if (!r || typeof r.id !== 'string' || ids.has(r.id)) return false;
  const product = [...products, ...retiredProducts].find(p => p.id === r.productId);
  const machine = machines.find(m => m.id === r.machineId);
  if (!product || !machine || !machine.kinds.includes(product.kind)) return false;
  const discount = r.discount ?? 0, pointsUsed = r.pointsUsed ?? 0;
  if (!isCount(discount) || !isCount(pointsUsed) || discount !== pointsUsed * POINT_CENTS || !isCount(r.amount) || r.amount + discount !== product.price) return false;
  if (r.productName !== product.name && !product.formerNames?.includes(r.productName)) return false;
  return r.machineName === machine.name && isCount(r.balanceAfter) && typeof r.createdAt === 'string' && Number.isFinite(Date.parse(r.createdAt)) && ['nfc', 'simulation'].includes(r.source);
}
export function restoreWallet(raw: string | null): Wallet {
  if (raw === null) return freshWallet();
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object') throw new Error('Invalid wallet');
  const w = data as Omit<Wallet, 'points'> & { points?: number };
  const points = w.points ?? 0; // wallets saved before points have none
  if (w.version !== 1 || !isCount(w.balance) || !isCount(points) || !Array.isArray(w.receipts)) throw new Error('Invalid wallet');
  const ids = new Set<string>();
  for (const r of w.receipts) {
    if (!isValidReceipt(r, ids)) throw new Error('Invalid receipt');
    ids.add(r.id);
  }
  return { ...w, points };
}
