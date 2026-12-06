# PN532 over SPI

For the build that worked with the final-project hardware, use the [saved Type 2 demo](final-demo/README.md). The rest of this guide covers the original Type 4 implementation and its diagnostics.

The original Type 4 implementation uses ISO/IEC 14443-4 target/PICC mode to present an NDEF tag. Its portable checks exercise the APDU responder.

## Standalone Black Pill firmware

`coffeetap_stm32f401.hex` is the `coffee-01` demo for the STM32F401xB/C Black Pill. It uses SPI1 with PA4 as chip select, PA5 as SCK, PA6 as MISO and PA7 as MOSI. Flash it with ST-Link and reset the board. With NFC on, select Espresso in CoffeeTap, press **Tap to pay**, and hold the phone by the PN532 antenna.

`stm32f401_pn532_probe.c` is the STM32 entry point and SPI transport. Build it with `COFFEETAP_TAG_MODE` defined and link `pn532_target.c` and `type4_tag.c` for the full demo. Without the define, the source builds a diagnostic that stores the PN532 ID and firmware version at `0x20000000`.

In the tag build, CubeProgrammer can read four words starting at `0x20000000`. They show the latest command and its progress, the count of RF activations, the count of APDU replies accepted by the PN532, and the latest transport error. `00008C01` in the first word means the PN532 acknowledged `TgInitAsTarget` and the STM32 is waiting for its response.

`coffeetap_stm32f401_irq.hex` is an activation test for modules that expose `IRQ` (`P70_IRQ`). With power disconnected, connect that signal to Black Pill `PB0` and keep the existing SPI wiring. The test uses the IRQ signal to wait for the `TgInitAsTarget` response. Read the additional word at `0x20000010` for the number of low IRQ signals seen during that wait. This build requires the IRQ wire and uses `COFFEETAP_TARGET_IRQ` in addition to `COFFEETAP_TAG_MODE`.

## What is provided

- `type4_tag.c/.h`: read-only NFC Forum Type 4 NDEF application, CC file `E103`, NDEF file `E104`. Supports application/file SELECT and READ BINARY, with offset and response-size checks. Generates the CoffeeTap URI record.
- `pn532_target.c/.h`: target-session command loop through a board-specific exchange callback. Uses SetParameters `12`, TgInitAsTarget `8C`, TgGetData `86`, and TgSetData `8E`.
- `test_type4.c`: host-side application selection, file reads, URI bytes, read-only behavior, bounds and state-reset checks.

The following sections describe the portable interface for use with other controllers or an existing machine program.

## SPI contract

Set the PN532 module's switches/jumpers to SPI according to that board's documentation. Connect shared GND, SCK, MOSI, MISO and a separate GPIO chip select. Supply the voltage required by the particular breakout. With STM32, use logic levels compatible with its 3.3 V pins.

The PN532 SPI interface uses mode 0, **LSB first**, and a maximum clock of 5 MHz. Start slower while bringing up the board. If your SPI driver is MSB-first, reverse every transmitted and received byte, including SPI operation/status bytes. Avoid double reversal.

Implement `CoffeeTapExchange` from `pn532_target.h` on top of your SPI driver:

1. With chip select asserted, issue PN532 SPI data-write operation `01` and a standard host frame containing `D4` followed by the command bytes. Handle the PN532 wake/reset procedure before the first command.
2. Use status-read operation `02` to wait until the PN532 has data ready. Then data-read operation `03` consumes the ACK frame.
3. Wait for the actual response, read its frame, validate framing, length/checksum, `D5` and response command = request command + 1.
4. Return only the response parameter bytes. `*response_len` starts as output-buffer capacity; never overrun it. TgGetData responses begin with a status byte; TgInitAsTarget responses begin with a mode byte, not a status byte.
5. Deassert chip select between operations. Observe the module's reset/wake timing. On timeout or malformed response, abort/reset and restore the PN532 transport before another session. Do not leave an unread pending response in its FIFO.

The target loop permits a 60-second wait for activation/data and a 1-second response wait after sending a reply. Run it in a demo task; it is blocking. Respond promptly to received APDUs because the phone's RF timeout is shorter than an indefinite firmware delay.

## Controller call site

```c
#include "pn532_target.h"

static CoffeeTapTag machine_tag;

/* Implement this with the existing PN532 SPI driver, matching the header contract. */
int board_pn532_exchange(const uint8_t *command, size_t command_len,
                        uint8_t *response, size_t *response_len,
                        uint32_t timeout_ms);

/* After board initialization, SPI setup and PN532 wakeup: */
void demo_nfc_task(void) {
    if (coffeetap_tag_init(&machine_tag, "coffee-01") != 0) return;
    for (;;) {
        int result = coffeetap_serve_session(&machine_tag, board_pn532_exchange);
        if (result != 0) {
            /* Recover/reset the PN532 transport here before retrying. */
            break;
        }
    }
}
```

Change the ID to `vending-01` for the vending menu. The URI identifies the machine only; a tag read does **not** tell firmware that the app completed a purchase. No dispense callback is present, as this demo records success only in the app.

## Physical acceptance check

1. First verify GetFirmwareVersion over SPI using your driver.
2. Connect this responder, then use a tag-reading utility to confirm the exact NDEF URI.
3. Install the native CoffeeTap app; web browsers/Expo Go do not provide this NFC module.
4. Select an espresso and scan `coffee-01`: exactly one 25 EGP demo deduction and one NFC receipt.
5. Scan the coffee machine with a vending item selected: clear error and no deduction.
6. Cancel, remove/reapply the RF field, scan twice, and restart the app to verify recovery and saved state.
7. Repeat on the actual Android and iPhone models intended for the presentation.

Reference: [NXP PN532 user manual](https://www.nxp.com/docs/en/user-guide/141520.pdf), sections 6.2.5 (SPI), 7.2.9 (SetParameters), 7.3.14 (TgInitAsTarget), 7.3.16–17 (TgGetData/TgSetData).
