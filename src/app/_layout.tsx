import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { WalletProvider } from '../state/WalletProvider';
export default function Layout() {
  return <WalletProvider><StatusBar style="dark" /><Stack screenOptions={{ headerShown: false }} /></WalletProvider>;
}
