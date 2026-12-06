import type { Machine, Product } from '../domain/wallet';
export async function orderFromMachine(_signal: AbortSignal, _product: Product): Promise<Machine> {
  throw new Error('NFC scanning needs the installed Android or iPhone app. Use “Try without NFC” to preview a purchase here.');
}
export async function collectPointsFromMachine(_signal: AbortSignal): Promise<{ machine: Machine; points: number }> {
  throw new Error('Collecting points needs the installed Android app. Tap the machine with your phone to collect them.');
}
