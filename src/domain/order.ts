import type { Product } from './wallet';
// Must match the vending-machine firmware (src/components/nfc_pn532/nfc_pn532.inc).
// The order is a Type 2 READ of page 0xF0 + item. The machine answers 'C', 'T', item, status.
const items: Record<Product['kind'], number> = { coffee: 1, vending: 2 }; // 1 = kettle + pump, 2 = spring
export function orderCommand(kind: Product['kind']): number[] { return [0x30, 0xf0 + items[kind]]; }
export function checkOrderReply(kind: Product['kind'], reply: number[]): void {
  if (reply.length < 4 || reply[0] !== 0x43 || reply[1] !== 0x54 || reply[2] !== items[kind]) throw new Error('This machine did not understand the order. It may need the new firmware. No credits were taken.');
  if (reply[3] === 1) throw new Error('The machine is busy. Wait for it to finish, then tap again. No credits were taken.');
  if (reply[3] !== 0) throw new Error('The machine has a fault and cannot take orders. No credits were taken.');
}
