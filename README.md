# CoffeeTap demo

An Android/iPhone app for a coffee or vending machine demonstration. Select an item, tap the machine's NFC area, spend fake credits, and view a saved receipt. Nothing charges a bank card. An NFC purchase on Android starts the machine: hot drinks run the kettle and pump, snacks turn the spring, popcorn switches on the popcorn machine for a set time, a cold drink runs its pump, and phone charging powers the charger for 10 minutes.

## Try the interface now

From this directory:

```powershell
npm install
npm run web
```

Open the address printed by Expo. Choose an item and **Try without NFC → Use demo credits**. A new wallet starts with 200 EGP in fake credits. **Add 100** adds fake credits; purchases and history survive restarting the app. The menu has six items in five tabs: Hot drinks (tea, coffee), Cold drinks (Pepsi), Snacks (Hohos), Popcorn and Charging (phone charging). Prices are examples and use integer piastres internally.

The web preview cannot read NFC. The native app's scan never silently falls back to a simulated tap. Simulation receipts are explicitly labeled.

## Install on an Android phone

NFC requires a native build, not Expo Go. With Android Studio and its SDK installed:

```powershell
npm run android
```

Or create an installable preview APK through Expo's build service:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

Expo login, a build-service account, and any applicable build quota are needed for that route. This project is linked to [@ahmedosama3/coffeetap-demo](https://expo.dev/accounts/ahmedosama3/projects/coffeetap-demo). Install the resulting APK, turn NFC on, open the app, select an item, and press **Tap to pay** before holding the phone near the tag. The scan times out after 30 seconds and can be cancelled.

To test without the PN532, choose **Try without NFC → Use demo credits**. A coffee deducts 25 fake EGP and creates a simulated receipt. Reopen the app to verify the balance and history were saved.

For USB installation, connect one Android phone with USB debugging authorized and run `adb install -r path-to-apk`. Alternatively open the Expo build's install link directly on the phone, download the APK, and allow that browser to install it when Android asks. Neither route requires Google Play publication.

## Install on an iPhone

Use a compatible physical iPhone with NFC tag reading. On a Mac with Xcode, Apple signing configured, and the NFC Tag Reading capability enabled for `com.coffeetap.demo`:

```sh
npm run ios -- --device
```

Alternatively use `npx eas-cli@latest build --platform ios --profile preview` after account setup. Internal iOS distribution requires the appropriate Apple Developer account and registered devices. Provisioning must include NFC tag reading; iOS simulators cannot verify NFC hardware.

This app reads an NDEF tag using Core NFC. It does not use Apple Pay, payment-card emulation, or the NFC & SE payment entitlement. Scanning starts inside the app, so this is not an automatic Wallet-style background payment.

## Configure the machine

The phone is the **reader** and the PN532 is the **NDEF tag emulator**. The [saved final-project firmware](firmware/final-demo/README.md) uses Type 2 NDEF and includes the tested HEX, source, and wiring. The app can also read an ordinary NDEF tag carrying the same URI.

The NDEF message must contain a well-known URI record with prefix byte `00` and one of these complete URIs:

| Machine | URI | Products |
| --- | --- | --- |
| Coffee machine (everything) | `coffeetap://machine/coffee-01` | Tea, coffee; Pepsi; Hohos; popcorn; phone charging |
| Vending | `coffeetap://machine/vending-01` | Hohos |

After reading the URI, the app orders by sending an NFC-A READ of page `0xF1` (tea: kettle, pump and tea servo), `0xF5` (coffee: the same with the coffee servo), `0xF2` (snack: the spring with the Hohos), `0xF4` (popcorn: the relay on PB8 runs the popcorn machine), `0xF6` (Pepsi: the cold drink pump relay on PB13) or `0xF7` (phone charging: the charger relay on PA9, 10 minutes). Page `0xF3` is not an order; it collects game points (below). The machine answers `CT`, the item and a status (0 accepted, 1 busy, 2 fault, 4 this item is locked or in use); credits are deducted only on 0. This needs the `vending-machine` firmware, not the saved `final-demo` HEX, and works on Android only. Both sides must agree: `src/domain/order.ts` here, `nfc_pn532.inc` there.

### Game points

The machine's LCD runs a runner game played with its push button: each Hohos jumped is 1 point. Points add up on the machine until a phone collects them. In the app, **Collect points from machine** reads the tag, then sends a READ of page `0xF3`. The 16-byte answer is:

| Byte | 0 | 1 | 2 | 3 | 4 | 5 | 6–15 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Value | `0x43` `C` | `0x54` `T` | `0x03` | status | points low | points high | 0 |

Status 0 means the points are included (`low + high × 256`, 0–65535). Status 3 means there is nothing to collect. The machine clears its points once it has sent this answer; a repeated READ in the same tap gets the same answer and isn't counted twice. There is no anti-cheat.

**1 point = 0.10 EGP** (`POINT_CENTS` in `src/domain/wallet.ts`). When paying, the **Use N points** switch (on by default) spends up to the item's price in points: points used = min(points, ⌊price ÷ 10 piastres⌋). The price never goes below 0 and unused points stay in the wallet. Receipts show the discount and the points used. Wallets and receipts saved before points existed still load, with 0 points. Collecting works on the Android app only; simulated purchases can spend points but never earn them.

A UTF-8 NDEF Text record containing the same URI is also accepted. Scanning unrelated tags, unknown machines, or a machine that doesn't sell the selected product does not deduct credits.

See [the SPI integration guide](firmware/README.md) for the original Type 4 implementation and diagnostics.

## Validation

```powershell
npm run typecheck
npm run lint
npm test
npm run export:web
npx expo-doctor
```

The tests cover recognized and malformed tags, wallet persistence, insufficient funds, machine mismatch, and duplicate transaction IDs. Portable firmware checks:

```powershell
gcc -std=c99 -Wall -Wextra -Werror firmware/type4_tag.c firmware/pn532_target.c firmware/test_type4.c -o firmware/test_type4.exe
.\firmware\test_type4.exe
```

Before presenting with hardware, verify the PN532 can be read by each target phone, cancellation and field loss leave it ready for a second scan, and each successful purchase produces exactly one deduction and one receipt. A saved balance is local demo state and a static machine tag is not payment authorization; replacing this with real payments would require a different design.

## References

- [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/)
- [NFC manager library](https://github.com/revtel/react-native-nfc-manager)
- [Apple NFC tag-reading guide](https://developer.apple.com/documentation/corenfc/building-an-nfc-tag-reader-app)
- [NXP PN532 user manual](https://www.nxp.com/docs/en/user-guide/141520.pdf)
