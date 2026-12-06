#ifndef COFFEETAP_PN532_TARGET_H
#define COFFEETAP_PN532_TARGET_H
#include "type4_tag.h"
/* Board-specific exchange: command includes PN532 command byte, not D4/framing.
 * Write the SPI frame, consume ACK, wait for response, validate checksum/D5 and
 * response command = command[0]+1. Copy only the response parameters to response.
 * Return 0 on success. timeout_ms applies to waiting for the response.
 * A timeout must abort/reset the pending PN532 command before returning.
 */
typedef int (*CoffeeTapExchange)(const uint8_t *command, size_t command_len,
                               uint8_t *response, size_t *response_len, uint32_t timeout_ms);
/* Run one RF session. Call again after field loss, using a recovered transport.
 * Returns 0 on clean target release, -1 on transport/protocol failure.
 * Blocks waiting for a phone; keep machine control outside this demo task.
 */
int coffeetap_serve_session(CoffeeTapTag *tag, CoffeeTapExchange exchange);
#endif
