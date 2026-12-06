#ifndef COFFEETAP_TYPE4_TAG_H
#define COFFEETAP_TYPE4_TAG_H
#include <stddef.h>
#include <stdint.h>
typedef struct {
    uint8_t ndef_file[128];
    uint8_t application_selected;
    uint16_t selected_file;
} CoffeeTapTag;
/* machine_id: "coffee-01" or "vending-01". Returns 0 on success. */
int coffeetap_tag_init(CoffeeTapTag *tag, const char *machine_id);
/* Call on each RF activation; keep the NDEF file but clear selection state. */
void coffeetap_tag_reset(CoffeeTapTag *tag);
/* Returns response length including SW1/SW2, or 0 if response capacity is too small. */
size_t coffeetap_tag_apdu(CoffeeTapTag *tag, const uint8_t *command, size_t length,
                        uint8_t *response, size_t capacity);
#endif
