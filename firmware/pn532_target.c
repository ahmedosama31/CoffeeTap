#include "pn532_target.h"
#ifdef COFFEETAP_TYPE2_TEST
#include <string.h>

int coffeetap_serve_session(CoffeeTapTag *tag, CoffeeTapExchange exchange)
{
    const uint8_t parameters[] = {0x12, 0x00};
    const uint8_t nfc_a_mode[] = {0x08, 0x63, 0x01, 0x3f};
    const uint8_t target[38] = {0x8c, 0x01, 0x04, 0x00, 0x12, 0x34, 0x56, 0x00};
    const uint8_t get_command[] = {0x88};
    uint8_t pages[64] = {
        0x08, 0x12, 0x34, 0x56, 0x78, 0, 0, 0, 0, 0, 0, 0,
        0xe1, 0x10, 0x06, 0x0f, 0x03,
    };
    uint8_t rx[64], tx[17];
    size_t n = sizeof rx;
    if (!tag || !exchange || tag->ndef_file[0] != 0 || tag->ndef_file[1] > 45) return -1;
    const uint8_t ndef_length = tag->ndef_file[1];
    pages[17] = ndef_length;
    memcpy(pages + 18, tag->ndef_file + 2, ndef_length);
    pages[18 + ndef_length] = 0xfe;

    if (exchange(parameters, sizeof parameters, rx, &n, 1000)) return -1;
    n = sizeof rx;
    if (exchange(nfc_a_mode, sizeof nfc_a_mode, rx, &n, 1000)) return -1;
    n = sizeof rx;
    if (exchange(target, sizeof target, rx, &n, 60000) || n < 2 || rx[0] != 0) return -1;
    for (;;) {
        /* TgInitAsTarget returns the first frame, subsequent frames come from TgGetInitiatorCommand. */
        if (n >= 3 && rx[1] == 0x30 && rx[2] < 16) {
            tx[0] = 0x90;
            const size_t start = (size_t)rx[2] * 4u;
            for (size_t i = 0; i < 16; ++i) tx[i + 1] = pages[(start + i) % sizeof pages];
            n = sizeof rx;
            if (exchange(tx, sizeof tx, rx, &n, 1000) || n < 1 || rx[0] != 0) return -1;
        }
        n = sizeof rx;
        if (exchange(get_command, sizeof get_command, rx, &n, 2000) || n < 2 || rx[0] != 0) return -1;
    }
}
#else
int coffeetap_serve_session(CoffeeTapTag *tag, CoffeeTapExchange exchange) {
    uint8_t rx[132], tx[134]; size_t n, count;
    const uint8_t parameters[] = {0x12, 0x30}; /* ISO-DEP PICC, no automatic NFC-DEP ATR. */
    /* ISO-DEP PICC only, passive. Six MIFARE, 18 FeliCa and 10 NFCID3 bytes,
     * followed by empty general and historical bytes. PN532 supplies ATS. */
    const uint8_t target[] = {
        0x8C,0x05,
        0x04,0x00,0x12,0x34,0x56,0x20, /* SENS_RES in PN532 wire order */
        0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
        0,0,0,0,0,0,0,0,0,0,
        0,0
    };
    const uint8_t get_data[] = {0x86};
    if (!tag || !exchange) return -1;
    coffeetap_tag_reset(tag);
    n = sizeof(rx);
    if (exchange(parameters, sizeof(parameters), rx, &n, 1000)) return -1;
    /* Disable CIU automatic mode detection before configuring an NFC-A target. */
    const uint8_t nfc_a_mode[] = {0x08, 0x63, 0x01, 0x3f};
    n = sizeof(rx);
    if (exchange(nfc_a_mode, sizeof(nfc_a_mode), rx, &n, 1000)) return -1;
    n = sizeof(rx);
    if (exchange(target, sizeof(target), rx, &n, 60000) || n < 1) return -1;
    for (;;) {
        n = sizeof(rx);
        if (exchange(get_data, sizeof(get_data), rx, &n, 60000) || n < 1) return -1;
        if (rx[0] == 0x29 || rx[0] == 0x2B) return 0;
        if (rx[0] != 0 || n < 2) return -1;
        tx[0] = 0x8E; /* TgSetData */
        count = coffeetap_tag_apdu(tag, rx + 1, n - 1, tx + 1, sizeof(tx) - 1);
        if (!count) return -1;
        n = sizeof(rx);
        if (exchange(tx, count + 1, rx, &n, 1000) || n < 1) return -1;
        if (rx[0] == 0x29 || rx[0] == 0x2B) return 0;
        if (rx[0] != 0) return -1;
    }
}
#endif
