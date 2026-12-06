# Demo validation — 27 October 2026

Passed:

- TypeScript checking and Expo lint.
- Six automated tests covering NDEF parsing, invalid tags, exact wallet deductions, saved-state validation, duplicate transaction IDs and failed purchases.
- Twenty of twenty Expo Doctor project checks.
- Android, iOS and web JavaScript/Hermes bundle export into `build-check/`.
- Portable C responder compiled with GCC (`-std=c99 -Wall -Wextra -Werror`) and its APDU checks passed.
- Browser purchase: 200 → 175 fake EGP for espresso, correct simulated receipt and history entry. Reload retained the receipt and wallet. Adding 100 produced 275. Attempting NFC in the browser displayed an unavailable message without another deduction. Both menus rendered at phone width.

Not verified:

- Native APK/IPA compilation, installation and signing: this machine has no Android SDK and cannot locally build iOS. The exports are app bundles, not installable binaries.
- Physical NFC scanning on Android or iPhone.
- PN532 target-mode behavior over the actual SPI connection. `CoffeeTapExchange` still needs the board's transport implementation; controller model and pins are unknown. No firmware was flashed.

Dependency audit: npm reports three high-severity entries in the Expo development tooling chain (`expo` → `@expo/cli` → `zod@3.25.76`), tracked by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). npm's proposed fix downgrades the Expo SDK; this was not applied because it would break the current dependency set. A Zod major-version override was also avoided. Recheck for an upstream compatible fix before distributing or hosting development tooling.
