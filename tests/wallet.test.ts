import assert from 'node:assert/strict';
import test from 'node:test';
import { addPoints, freshWallet, machineFromUri, POINT_CENTS, products, purchase, restoreWallet } from '../src/domain/wallet';
import { machineFromRecords } from '../src/domain/ndef';
import { checkOrderReply, orderCommand, parsePointsReply, pointsCommand } from '../src/domain/order';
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
  const result = purchase(freshWallet(), 'coffee', 'coffee-01', 'nfc', 'test-1', '2026-10-27T12:00:00Z');
  assert.equal(result.wallet.balance, 17500);
  assert.equal(result.receipt.amount, 2500);
  assert.equal(result.receipt.source, 'nfc');
  assert.deepEqual(restoreWallet(JSON.stringify(result.wallet)), result.wallet);
});
test('a repeated transaction id is idempotent', () => {
  const first = purchase(freshWallet(), 'coffee', 'coffee-01', 'nfc', 'same', '2026-10-27T12:00:00Z');
  const again = purchase(first.wallet, 'coffee', 'coffee-01', 'nfc', 'same', '2026-10-27T12:00:00Z');
  assert.equal(again.wallet.balance, 17500);
  assert.equal(again.wallet.receipts.length, 1);
});
test('wrong machine and insufficient balance do not change the wallet', () => {
  const wallet = freshWallet(); wallet.balance = 100;
  assert.throws(() => purchase(wallet, 'coffee', 'coffee-01', 'nfc', 'x', '2026-10-27T12:00:00Z'), /Not enough/);
  assert.throws(() => purchase(wallet, 'coffee', 'vending-01', 'nfc', 'x', '2026-10-27T12:00:00Z'), /different machine/);
  assert.equal(wallet.balance, 100); assert.equal(wallet.receipts.length, 0);
});
test('corrupt saved wallets are rejected instead of resetting credits', () => {
  for (const raw of ['null', '{}', '{"version":1,"balance":-1,"receipts":[]}', '{"version":1,"balance":10,"receipts":[null]}']) assert.throws(() => restoreWallet(raw));
  assert.equal(restoreWallet(null).balance, 20000);
});
test('tea, coffee and chips are sold by the board and order different things', () => {
  for (const id of ['tea', 'coffee', 'chips']) assert.equal(purchase(freshWallet(), id, 'coffee-01', 'nfc', id, '2026-12-02T12:00:00Z').receipt.machineId, 'coffee-01');
  assert.deepEqual(orderCommand('tea'), [0x30, 0xf1]);
  assert.deepEqual(orderCommand('coffee'), [0x30, 0xf5]);
  assert.deepEqual(orderCommand('chips'), [0x30, 0xf2]);
  assert.throws(() => orderCommand('latte'), /does not make/);
});
test('popcorn is sold by the board, costs 20 EGP and orders item 4 (page 0xF4)', () => {
  const { wallet, receipt } = purchase(freshWallet(), 'popcorn', 'coffee-01', 'nfc', 'pop', '2026-12-17T12:00:00Z');
  assert.equal(receipt.amount, 2000); assert.equal(wallet.balance, 18000);
  assert.deepEqual(restoreWallet(JSON.stringify(wallet)), wallet);
  assert.throws(() => purchase(freshWallet(), 'popcorn', 'vending-01', 'nfc', 'pop', '2026-12-17T12:00:00Z'), /different machine/);
  assert.deepEqual(orderCommand('popcorn'), [0x30, 0xf4]);
  assert.notDeepEqual(orderCommand('popcorn'), pointsCommand());
});
test('Pepsi and phone charging are sold by the board and order items 6 and 7', () => {
  for (const [id, price, page] of [['pepsi', 2000, 0xf6], ['charge', 1000, 0xf7]] as const) {
    const { wallet, receipt } = purchase(freshWallet(), id, 'coffee-01', 'nfc', id, '2026-12-20T12:00:00Z');
    assert.equal(receipt.amount, price); assert.equal(wallet.balance, 20000 - price);
    assert.deepEqual(restoreWallet(JSON.stringify(wallet)), wallet);
    assert.throws(() => purchase(freshWallet(), id, 'vending-01', 'nfc', id, '2026-12-20T12:00:00Z'), /different machine/);
    assert.deepEqual(orderCommand(id), [0x30, page]);
    const reply = (status: number) => [0x43, 0x54, page - 0xf0, status, ...Array<number>(12).fill(0)];
    checkOrderReply(id, reply(0));
    assert.throws(() => checkOrderReply(id, reply(4)), /not available.*No credits/);
  }
});
test('only an accepted order for the same item passes', () => {
  const reply = (item: number, status: number) => [0x43, 0x54, item, status, ...Array<number>(12).fill(0)];
  checkOrderReply('tea', reply(1, 0));
  checkOrderReply('coffee', reply(5, 0));
  checkOrderReply('chips', reply(2, 0));
  assert.throws(() => checkOrderReply('coffee', reply(5, 1)), /busy/);
  assert.throws(() => checkOrderReply('chips', reply(2, 2)), /fault/);
  assert.throws(() => checkOrderReply('coffee', reply(1, 0)), /did not understand/);
  assert.throws(() => checkOrderReply('coffee', []), /did not understand/);
  checkOrderReply('popcorn', reply(4, 0));
  assert.throws(() => checkOrderReply('popcorn', reply(4, 1)), /busy/);
  assert.throws(() => checkOrderReply('popcorn', reply(4, 2)), /fault/);
  assert.throws(() => checkOrderReply('popcorn', reply(2, 0)), /did not understand/);
  assert.throws(() => checkOrderReply('popcorn', reply(3, 0)), /did not understand/);
});
const pointsReply = (status: number, low: number, high: number) => [0x43, 0x54, 0x03, status, low, high, ...Array<number>(10).fill(0)];
const when = '2026-12-06T12:00:00Z';
test('reads the points the machine sends, and 0 when there is nothing to collect', () => {
  assert.deepEqual(pointsCommand(), [0x30, 0xf3]);
  assert.equal(parsePointsReply(pointsReply(0, 42, 0)), 42);
  assert.equal(parsePointsReply(pointsReply(0, 0x34, 0x12)), 0x1234);
  assert.equal(parsePointsReply(pointsReply(0, 255, 255)), 65535);
  assert.equal(parsePointsReply(pointsReply(3, 0, 0)), 0);
});
test('a wrong or short points reply throws', () => {
  for (const reply of [[], [0x43, 0x54, 0x03, 0], [0x43, 0x54, 0x02, 0, 5, 0], [0x41, 0x54, 0x03, 0, 5, 0], pointsReply(1, 5, 0)]) assert.throws(() => parsePointsReply(reply), /did not understand/);
});
test('adds whole points only', () => {
  const wallet = addPoints(addPoints(freshWallet(), 30), 12);
  assert.equal(wallet.points, 42);
  assert.equal(wallet.balance, 20000);
  for (const n of [-1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => addPoints(freshWallet(), n));
  assert.throws(() => addPoints(addPoints(freshWallet(), Number.MAX_SAFE_INTEGER), 1), /limit/);
});
test('points pay part of the price in exact cents', () => {
  const { wallet, receipt } = purchase(addPoints(freshWallet(), 42), 'coffee', 'coffee-01', 'nfc', 'p1', when, true);
  assert.equal(POINT_CENTS, 10);
  assert.equal(receipt.pointsUsed, 42);
  assert.equal(receipt.discount, 420);
  assert.equal(receipt.amount, 2080);
  assert.equal(wallet.balance, 20000 - 2080);
  assert.equal(wallet.points, 0);
});
test('points never take the price below 0 and the rest is kept', () => {
  const { wallet, receipt } = purchase(addPoints(freshWallet(), 500), 'tea', 'coffee-01', 'nfc', 'p2', when, true);
  assert.equal(receipt.pointsUsed, 150);
  assert.equal(receipt.amount, 0);
  assert.equal(wallet.balance, 20000);
  assert.equal(wallet.points, 350);
  const broke = addPoints(freshWallet(), 150); broke.balance = 0;
  assert.equal(purchase(broke, 'tea', 'coffee-01', 'nfc', 'p3', when, true).receipt.amount, 0);
});
test('points are kept when the customer does not use them', () => {
  const { wallet, receipt } = purchase(addPoints(freshWallet(), 42), 'coffee', 'coffee-01', 'nfc', 'p4', when, false);
  assert.equal(receipt.amount, 2500);
  assert.equal(receipt.pointsUsed, 0);
  assert.equal(wallet.points, 42);
});
test('a receipt with a discount survives saving and loading', () => {
  const { wallet } = purchase(addPoints(freshWallet(), 42), 'chips', 'coffee-01', 'nfc', 'p5', when, true);
  assert.deepEqual(restoreWallet(JSON.stringify(wallet)), wallet);
  const tampered = { ...wallet, receipts: [{ ...wallet.receipts[0], discount: 0 }] };
  assert.throws(() => restoreWallet(JSON.stringify(tampered)), /Invalid receipt/);
});
test('wallets and receipts saved before points still load', () => {
  const old = { version: 1, balance: 18500, receipts: [{ id: 'old-1', productId: 'chips', productName: 'Chips', amount: 1500, machineId: 'coffee-01', machineName: 'Coffee machine 01', createdAt: '2026-12-02T12:00:00Z', source: 'nfc', balanceAfter: 18500 }] };
  const wallet = restoreWallet(JSON.stringify(old));
  assert.equal(wallet.points, 0);
  assert.equal(wallet.receipts[0].productName, 'Chips');
  assert.throws(() => restoreWallet(JSON.stringify({ ...old, points: -1 })), /Invalid wallet/);
  assert.throws(() => restoreWallet(JSON.stringify({ ...old, receipts: [{ ...old.receipts[0], productName: 'Crisps' }] })), /Invalid receipt/);
});
test('the menu is tea, coffee, Hohos, popcorn, Pepsi and phone charging; the vending machine sells only Hohos', () => {
  assert.deepEqual(products.map(p => p.id), ['tea', 'coffee', 'chips', 'popcorn', 'pepsi', 'charge']);
  assert.equal(purchase(freshWallet(), 'chips', 'vending-01', 'nfc', 'v1', when).receipt.amount, 1500);
  for (const id of ['tea', 'coffee', 'popcorn', 'pepsi', 'charge']) assert.throws(() => purchase(freshWallet(), id, 'vending-01', 'nfc', 'v2', when), /different machine/);
  for (const id of ['espresso', 'latte', 'cappuccino', 'water', 'snack']) assert.throws(() => purchase(freshWallet(), id, 'coffee-01', 'nfc', 'v3', when), /Unknown product/);
});
test('receipts for items taken off the menu still load with their saved name', () => {
  const r = (id: string, productId: string, productName: string, amount: number, machineId = 'coffee-01', machineName = 'Coffee machine 01') => ({ id, productId, productName, amount, machineId, machineName, createdAt: when, source: 'nfc', balanceAfter: 10000 });
  const old = { version: 1, balance: 10000, points: 0, receipts: [r('o1', 'espresso', 'Espresso', 2500), r('o2', 'latte', 'Caffè latte', 4000), r('o3', 'cappuccino', 'Cappuccino', 3500), r('o4', 'water', 'Mineral water', 1000, 'vending-01', 'Vending machine 01'), r('o5', 'snack', 'Chocolate bar', 2000)] };
  const wallet = restoreWallet(JSON.stringify(old));
  assert.deepEqual(wallet.receipts.map(x => x.productName), ['Espresso', 'Caffè latte', 'Cappuccino', 'Mineral water', 'Chocolate bar']);
  assert.throws(() => restoreWallet(JSON.stringify({ ...old, receipts: [r('o6', 'latte', 'Caffè latte', 2500)] })), /Invalid receipt/);
});
