#include "type4_tag.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
int main(void) {
    CoffeeTapTag tag;
    uint8_t out[132]; size_t n;
    const uint8_t app[] = {0,0xA4,4,0,7,0xD2,0x76,0,0,0x85,1,1,0};
    const uint8_t select_cc[] = {0,0xA4,0,0x0C,2,0xE1,3};
    const uint8_t select_ndef[] = {0,0xA4,0,0x0C,2,0xE1,4};
    const uint8_t read_cc[] = {0,0xB0,0,0,15};
    const uint8_t read_ndef[] = {0,0xB0,0,0,36};
    const uint8_t bad_offset[] = {0,0xB0,0,128,1};
    const uint8_t write[] = {0,0xD6,0,0,0};
    assert(coffeetap_tag_init(&tag, "coffee-01") == 0);
    assert(coffeetap_tag_apdu(&tag, read_cc, sizeof(read_cc), out, sizeof(out)) == 2 && out[0] == 0x69);
    assert(coffeetap_tag_apdu(&tag, app, sizeof(app), out, sizeof(out)) == 2 && out[0] == 0x90);
    coffeetap_tag_apdu(&tag, select_cc, sizeof(select_cc), out, sizeof(out)); assert(out[0] == 0x90);
    n = coffeetap_tag_apdu(&tag, read_cc, sizeof(read_cc), out, sizeof(out));
    assert(n == 17 && out[14] == 0xFF && out[15] == 0x90);
    coffeetap_tag_apdu(&tag, select_ndef, sizeof(select_ndef), out, sizeof(out)); assert(out[0] == 0x90);
    n = coffeetap_tag_apdu(&tag, read_ndef, sizeof(read_ndef), out, sizeof(out));
    assert(n == 38 && out[1] == 34 && out[2] == 0xD1);
    assert(memcmp(out + 7, "coffeetap://machine/coffee-01", 29) == 0);
    assert(out[36] == 0x90 && out[37] == 0);
    coffeetap_tag_apdu(&tag, bad_offset, sizeof(bad_offset), out, sizeof(out)); assert(out[0] == 0x6B);
    coffeetap_tag_apdu(&tag, write, sizeof(write), out, sizeof(out)); assert(out[0] == 0x6D);
    assert(coffeetap_tag_apdu(&tag, read_ndef, sizeof(read_ndef), out, 2) == 0);
    coffeetap_tag_reset(&tag); assert(tag.application_selected == 0 && tag.selected_file == 0);
    assert(coffeetap_tag_init(&tag, "vending-01") == 0 && tag.ndef_file[1] == 35);
    puts("Type 4 tag APDU checks passed"); return 0;
}
