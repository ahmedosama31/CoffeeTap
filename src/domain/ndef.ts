import { machineFromUri, type Machine } from './wallet';
type RecordLike = { tnf: number; type: number[] | string; payload: number[] };
function utf8(bytes: number[]): string {
  return decodeURIComponent(bytes.map(b => `%${b.toString(16).padStart(2, '0')}`).join(''));
}
export function machineFromRecords(records: RecordLike[]): Machine {
  for (const record of records) {
    if (record.tnf !== 1) continue;
    const type = typeof record.type === 'string' ? record.type : String.fromCharCode(...record.type);
    const payload = record.payload;
    let value: string | undefined;
    try {
      if (type === 'T' && payload.length > 0 && !(payload[0] & 0x80)) {
        const start = 1 + (payload[0] & 0x3f);
        if (start <= payload.length) value = utf8(payload.slice(start));
      }
      // Custom-scheme URI records use the unabridged URI prefix (0x00).
      if (type === 'U' && payload[0] === 0) value = utf8(payload.slice(1));
    } catch { continue; }
    if (value?.startsWith('coffeetap://')) return machineFromUri(value);
  }
  throw new Error('No CoffeeTap machine found on this tag. Use the provided NDEF payload.');
}
