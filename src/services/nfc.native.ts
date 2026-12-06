import { Platform } from 'react-native';
import { checkSells, type Machine, type Product } from '../domain/wallet';
import { machineFromRecords } from '../domain/ndef';
import { checkOrderReply, orderCommand, parsePointsReply, pointsCommand } from '../domain/order';
let active = false;
// Sends one command to the machine. From this call on, a cancel or timeout can no longer take it back.
type Send = (command: number[], noReply: string) => Promise<number[]>;
// One tap: waits for the machine's tag (30 s, cancellable), reads which machine it is, then runs `exchange`.
async function withMachine<T>(signal: AbortSignal, androidOnly: string, exchange: (machine: Machine, send: Send) => Promise<T>): Promise<T> {
  if (Platform.OS !== 'android') throw new Error(androidOnly);
  if (active) throw new Error('An NFC scan is already running.');
  if (signal.aborted) throw new Error('Scan cancelled.');
  active = true;
  let cleanup: (() => Promise<void>) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  let stopped = false;
  try {
    let module;
    try { module = await import('react-native-nfc-manager'); }
    catch { throw new Error('NFC needs a CoffeeTap development or preview build. Expo Go cannot scan this tag. You can still try the demo without NFC.'); }
    const manager = module.default;
    if (!(await manager.isSupported())) throw new Error('This phone does not support NFC. Try the demo without NFC.');
    await manager.start();
    if (!(await manager.isEnabled())) throw new Error('NFC is turned off. Enable it in your phone’s settings and try again.');
    if (signal.aborted) throw new Error('Scan cancelled.');
    cleanup = async () => { await manager.cancelTechnologyRequest().catch(() => {}); };
    const interrupted = new Promise<never>((_, reject) => {
      abort = () => { stopped = true; reject(new Error('Scan cancelled.')); };
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => { stopped = true; reject(new Error('No tag found. Hold the phone’s NFC area close to the PN532 and try again.')); }, 30000);
    });
    const send: Send = async (command, noReply) => {
      if (stopped) throw new Error('Scan cancelled.');
      clearTimeout(timer);
      if (abort) signal.removeEventListener('abort', abort);
      try { return await manager.nfcAHandler.transceive(command); }
      catch { throw new Error(noReply); }
    };
    const read = async () => {
      await manager.requestTechnology(module.NfcTech.NfcA, { alertMessage: 'Hold your phone near the CoffeeTap machine.' });
      const tag = await manager.getTag();
      if (!tag?.ndefMessage?.length) throw new Error('The tag has no NDEF message. Configure the PN532 as an NDEF tag first.');
      return exchange(machineFromRecords(tag.ndefMessage), send);
    };
    return await Promise.race([read(), interrupted]);
  } finally {
    if (timer) clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
    await cleanup?.();
    active = false;
  }
}
// Reads the machine's tag, sends the order and resolves only once the machine accepted it.
export function orderFromMachine(signal: AbortSignal, product: Product): Promise<Machine> {
  return withMachine(signal, 'Ordering from the machine currently works on Android only.', async (machine, send) => {
    checkSells(machine, product);
    const reply = await send(orderCommand(product.kind), 'The machine did not confirm the order, so no credits were taken. If it is not running, hold the phone still and tap again.');
    checkOrderReply(product.kind, reply);
    return machine;
  });
}
// Collects the game points waiting on the machine. The machine clears them once it has answered.
export function collectPointsFromMachine(signal: AbortSignal): Promise<{ machine: Machine; points: number }> {
  return withMachine(signal, 'Collecting points currently works on Android only.', async (machine, send) => {
    const reply = await send(pointsCommand(), 'The machine did not answer, so no points were added. If it still shows your points, hold the phone still and tap again.');
    return { machine, points: parsePointsReply(reply) };
  });
}
