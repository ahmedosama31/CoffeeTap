import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addPoints, freshWallet, purchase, restoreWallet, type Receipt, type Wallet } from '../domain/wallet';
const KEY = 'coffeetap.wallet.v1';
type Store = { wallet: Wallet; ready: boolean; error: string | null; pay: (product: string, machine: string, source: Receipt['source'], usePoints: boolean) => Promise<Receipt>; topUp: () => Promise<void>; collectPoints: (n: number) => Promise<void> };
const Context = createContext<Store | null>(null);
export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState(freshWallet);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(wallet);
  const locked = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(raw => {
      const value = restoreWallet(raw); current.current = value; setWallet(value); setReady(true);
    }).catch(() => { setError('Your saved wallet could not be loaded. Purchases are paused to protect its balance. Close and reopen the app to retry.'); });
  }, []);
  async function commit(next: Wallet) {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    current.current = next; setWallet(next);
  }
  async function pay(product: string, machine: string, source: Receipt['source'], usePoints: boolean) {
    if (!ready || locked.current) throw new Error('Your wallet is busy. Please try again.');
    locked.current = true;
    try {
      const date = new Date();
      const id = `CT-${date.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
      const next = purchase(current.current, product, machine, source, id, date.toISOString(), usePoints);
      await commit(next.wallet); return next.receipt;
    } catch (e) { throw e instanceof Error ? e : new Error('The purchase could not be saved. Please try again.'); }
    finally { locked.current = false; }
  }
  async function topUp() {
    if (!ready || locked.current) return;
    locked.current = true;
    try {
      const balance = current.current.balance + 10000;
      if (!Number.isSafeInteger(balance)) throw new Error('Demo wallet limit reached.');
      await commit({ ...current.current, balance });
    } finally { locked.current = false; }
  }
  async function collectPoints(n: number) {
    if (!ready || locked.current) throw new Error('Your wallet is busy. Please try again.');
    locked.current = true;
    try { await commit(addPoints(current.current, n)); }
    catch (e) { throw e instanceof Error ? e : new Error('Your points could not be saved. Please try again.'); }
    finally { locked.current = false; }
  }
  return <Context.Provider value={{ wallet, ready, error, pay, topUp, collectPoints }}>{children}</Context.Provider>;
}
export function useWallet() { const store = useContext(Context); if (!store) throw new Error('Wallet provider missing'); return store; }
