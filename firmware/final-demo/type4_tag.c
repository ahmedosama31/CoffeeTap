#include "type4_tag.h"
#include <string.h>
static const uint8_t aid[] = {0xD2,0x76,0x00,0x00,0x85,0x01,0x01};
static const uint8_t cc[] = {0x00,0x0F,0x20,0x00,0x3B,0x00,0x34,0x04,0x06,0xE1,0x04,0x00,0x80,0x00,0xFF};
static size_t status(uint8_t *out, size_t cap, uint16_t sw) {
    if (cap < 2) return 0;
    out[0] = (uint8_t)(sw >> 8); out[1] = (uint8_t)sw; return 2;
}
void coffeetap_tag_reset(CoffeeTapTag *tag) { tag->application_selected = 0; tag->selected_file = 0; }
int coffeetap_tag_init(CoffeeTapTag *tag, const char *machine_id) {
    static const char prefix[] = "coffeetap://machine/";
    size_t prefix_len = sizeof(prefix) - 1, id_len, uri_len, ndef_len;
    if (!tag || !machine_id) return -1;
    if (strcmp(machine_id, "coffee-01") && strcmp(machine_id, "vending-01")) return -1;
    id_len = strlen(machine_id); uri_len = prefix_len + id_len; ndef_len = uri_len + 5;
    memset(tag, 0, sizeof(*tag));
    tag->ndef_file[0] = (uint8_t)(ndef_len >> 8); tag->ndef_file[1] = (uint8_t)ndef_len;
    tag->ndef_file[2] = 0xD1; /* MB, ME, short record, well-known TNF */
    tag->ndef_file[3] = 1; tag->ndef_file[4] = (uint8_t)(uri_len + 1);
    tag->ndef_file[5] = 0x55; tag->ndef_file[6] = 0; /* URI with no prefix compression */
    memcpy(tag->ndef_file + 7, prefix, prefix_len);
    memcpy(tag->ndef_file + 7 + prefix_len, machine_id, id_len);
    return 0;
}
size_t coffeetap_tag_apdu(CoffeeTapTag *tag, const uint8_t *cmd, size_t len, uint8_t *out, size_t cap) {
    size_t offset, count, file_size;
    const uint8_t *file;
    if (!tag || !cmd || !out || cap < 2) return 0;
    if (len < 4) return status(out, cap, 0x6700);
    if (cmd[0] != 0) return status(out, cap, 0x6E00);
    if (cmd[1] == 0xA4 && cmd[2] == 0x04) {
        coffeetap_tag_reset(tag);
        if (len < 5 || cmd[4] != sizeof(aid) || (len != 12 && len != 13)) return status(out, cap, 0x6700);
        if (cmd[3] != 0x00 && cmd[3] != 0x0C) return status(out, cap, 0x6A86);
        if (memcmp(cmd + 5, aid, sizeof(aid))) return status(out, cap, 0x6A82);
        tag->application_selected = 1; return status(out, cap, 0x9000);
    }
    if (!tag->application_selected) return status(out, cap, 0x6985);
    if (cmd[1] == 0xA4) {
        tag->selected_file = 0;
        if (len != 7 && len != 8) return status(out, cap, 0x6700);
        if (cmd[2] != 0 || (cmd[3] != 0 && cmd[3] != 0x0C) || cmd[4] != 2) return status(out, cap, 0x6A86);
        tag->selected_file = (uint16_t)((cmd[5] << 8) | cmd[6]);
        if (tag->selected_file != 0xE103 && tag->selected_file != 0xE104) {
            tag->selected_file = 0; return status(out, cap, 0x6A82);
        }
        return status(out, cap, 0x9000);
    }
    if (cmd[1] != 0xB0) return status(out, cap, 0x6D00); /* read-only */
    if (len != 5) return status(out, cap, 0x6700);
    if (!tag->selected_file) return status(out, cap, 0x6986);
    if (cmd[2] & 0x80) return status(out, cap, 0x6A86);
    file = tag->selected_file == 0xE103 ? cc : tag->ndef_file;
    file_size = tag->selected_file == 0xE103 ? sizeof(cc) : sizeof(tag->ndef_file);
    offset = ((size_t)cmd[2] << 8) | cmd[3]; count = cmd[4] ? cmd[4] : 256;
    if (count > 59) return status(out, cap, 0x6C3B);
    if (offset >= file_size) return status(out, cap, 0x6B00);
    if (count > file_size - offset) count = file_size - offset;
    if (cap < count + 2) return 0;
    memcpy(out, file + offset, count); out[count] = 0x90; out[count + 1] = 0;
    return count + 2;
}
