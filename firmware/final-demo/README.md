# CoffeeTap final project firmware

`CoffeeTap-BlackPill.hex` is the saved STM32F401xB/C build from the bench demo. The PN532 presents the read-only Type 2 NDEF URI `coffeetap://machine/coffee-01`. The user confirmed a successful read in iPhone TagInfo and a successful NFC purchase in the Android CoffeeTap app. Read range varied with phone position during testing.

| PN532 | Black Pill |
| --- | --- |
| `CS` / `SS` | `PA4` |
| `SCK` | `PA5` |
| `MISO` | `PA6` |
| `MOSI` | `PA7` |
| `IRQ` | `PB0` |
| `GND` | `GND` |
| `VCC` | Verified `3V3` supply for the tested module |

Set the PN532 to SPI. The build uses SPI1 at 2 MHz, mode 0, LSB first, with software chip select. Keep the antenna away from metal and verify the module supply at `VCC` and `GND` before connecting it to a new board. Flash the saved HEX through ST-Link in CubeProgrammer with Verify enabled. Open CoffeeTap on Android, choose Espresso, press **Tap to pay**, and tap the PN532 to check the receipt.

Run `./Build.ps1` from this directory to rebuild with the STM32Cube GNU toolchain and the sibling STM32 project's CMSIS headers. Pass `-ToolchainBin` and `-CmsisRoot` to point at other installations. The rebuilt files go in `build/`, leaving the saved image available for comparison.

For the final machine firmware, use `pn532_target.c` and `type4_tag.c` with `COFFEETAP_TYPE2_TEST` enabled, and adapt the SPI/IRQ code in `stm32f401_pn532_probe.c` to your existing project. The standalone probe supplies its own reset handler and vector table. Use the machine project's startup code when merging. Reserve or remap the SPI1 and IRQ pins, and keep the blocking NFC session out of the motor, heater, and sensor control loop. The PN532 identifies the machine; the phone records the demo purchase locally.
