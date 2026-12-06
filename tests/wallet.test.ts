import assert from 'node:assert/strict';
import test from 'node:test';
import { freshWallet, machineFromUri, purchase, restoreWallet } from '../src/domain/wallet';
import { machineFromRecords } from '../src/domain/ndef';
import { checkOrderReply, orderCommand } from '../src/domain/order';
const uri = 'coffeetap://machine/coffee-01';
const bytes = (s: string) => [...Buffer.from(s)];
test('recognizes the machine in a PN532 URI record and an NDEF text record', () => {
  assert.equal(machineFromRecords([{ tnf: 1, type: [0x55], payload: [0, ...bytes(uri)] }]).id, 'coffee-01');
  assert.equal(machineFromRecords([{ tnf: 1, type: 'T', payload: [2, 101, 110, ...bytes(uri)] }]).id, 'coffee-01');
});
test('rejects unrelated, unknown, malformed and misleading tag data', () => {
  assert.throws(() => machineFromUri('https://machine/coffee-01'));
  assert.throws(() => machineFromUri(`${uri}/extra`));
  assert.throws(() => machineFromUri('coffeetap://machine/unknown'));
  assert.throws(() => machineFromRecords([{ tnf: 1, type: 'T', payload: [63, ...bytes(uri)] }]));
  assert.throws(() => machineFromRecords([{ tnf: 1, type: 'U', payload: [0, 255] }]));
  assert.throws(() => machineFromRecords([{ tnf: 2, type: 'U', payload: [0, ...bytes(uri)] }]));
});
test('deducts exact integer credits and persists a complete receipt', () => {
  const result = purchase(freshWallet(), 'latte', 'coffee-01', 'nfc', 'test-1', '2026-10-27T12:00:00Z');
  assert.equal(result.wallet.balance, 16000);
  assert.equal(result.receipt.amount, 4000);
  assert.equal(result.receipt.source, 'nfc');
  assert.deepEqual(restoreWallet(JSON.stringify(result.wallet)), result.wallet);
});
test('a repeated transaction id is idempotent', () => {
  const first = purchase(freshWallet(), 'latte', 'coffee-01', 'nfc', 'same', '2026-10-27T12:00:00Z');
  const again = purchase(first.wallet, 'latte', 'coffee-01', 'nfc', 'same', '2026-10-27T12:00:00Z');
  assert.equal(again.wallet.balance, 16000);
  assert.equal(again.wallet.receipts.length, 1);
});
test('wrong machine and insufficient balance do not change the wallet', () => {
  const wallet = freshWallet(); wallet.balance = 100;
  assert.throws(() => purchase(wallet, 'latte', 'coffee-01', 'nfc', 'x', '2026-10-27T12:00:00Z'), /Not enough/);
  assert.throws(() => purchase(wallet, 'latte', 'vending-01', 'nfc', 'x', '2026-10-27T12:00:00Z'), /different machine/);
  assert.equal(wallet.balance, 100); assert.equal(wallet.receipts.length, 0);
});
test('corrupt saved wallets are rejected instead of resetting credits', () => {
  for (const raw of ['null', '{}', '{"version":1,"balance":-1,"receipts":[]}', '{"version":1,"balance":10,"receipts":[null]}']) assert.throws(() => restoreWallet(raw));
  assert.equal(restoreWallet(null).balance, 20000);
});
test('tea and chips are both sold by the board and order different things', () => {
  for (const id of ['tea', 'chips']) assert.equal(purchase(freshWallet(), id, 'coffee-01', 'nfc', id, '2026-12-02T12:00:00Z').receipt.machineId, 'coffee-01');
  assert.deepEqual(orderCommand('coffee'), [0x30, 0xf1]);
  assert.deepEqual(orderCommand('vending'), [0x30, 0xf2]);
});
test('only an accepted order for the same item passes', () => {
  const reply = (item: number, status: number) => [0x43, 0x54, item, status, ...Array<number>(12).fill(0)];
  checkOrderReply('coffee', reply(1, 0));
  checkOrderReply('vending', reply(2, 0));
  assert.throws(() => checkOrderReply('coffee', reply(1, 1)), /busy/);
  assert.throws(() => checkOrderReply('vending', reply(2, 2)), /fault/);
  assert.throws(() => checkOrderReply('coffee', reply(2, 0)), /did not understand/);
  assert.throws(() => checkOrderReply('coffee', []), /did not understand/);
});
