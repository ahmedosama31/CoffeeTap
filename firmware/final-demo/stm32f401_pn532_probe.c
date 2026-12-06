/* Standalone SPI probe. Read four bytes at 0x20000000 with CubeProgrammer. */
#include "stm32f401xc.h"
#ifdef COFFEETAP_TAG_MODE
#include "pn532_target.h"
#endif

static volatile uint32_t *const result = (uint32_t *)0x20000000u;

static void delay_cycles(uint32_t cycles)
{
    const uint32_t start = DWT->CYCCNT;
    while ((uint32_t)(DWT->CYCCNT - start) < cycles) {}
}

static void delay_ms(uint32_t ms) { delay_cycles(ms * 16000u); }

static uint8_t spi_byte(uint8_t value)
{
    while (!(SPI1->SR & SPI_SR_TXE)) {}
    *(volatile uint8_t *)&SPI1->DR = value;
    while (!(SPI1->SR & SPI_SR_RXNE)) {}
    return *(volatile uint8_t *)&SPI1->DR;
}

static void select_pn532(void)
{
    GPIOA->BSRR = 1u << 20;
}

static void deselect_pn532(void)
{
    while (SPI1->SR & SPI_SR_BSY) {}
    GPIOA->BSRR = 1u << 4;
}

static int wait_ready(uint32_t timeout_ms)
{
    const uint32_t start = DWT->CYCCNT;
    do {
        select_pn532();
        spi_byte(0x02);
        uint8_t status = spi_byte(0);
        deselect_pn532();
        if (status == 0x01) return 1;
        /* Leave NSS high between polls while the PN532 waits for an RF field. */
#ifdef COFFEETAP_FAST_TYPE2
        delay_cycles(1600u);  /* 100 µs between SPI status polls. */
#else
        delay_ms(1);
#endif
    } while ((uint32_t)(DWT->CYCCNT - start) < timeout_ms * 16000u);
    return 0;
}

static int read_frame(uint8_t *frame, unsigned size, uint32_t timeout_ms)
{
    if (!wait_ready(timeout_ms)) return 0;
    select_pn532();
    spi_byte(0x03);
    for (unsigned i = 0; i < size; ++i) frame[i] = spi_byte(0);
    deselect_pn532();
    return 1;
}

static const uint8_t expected_ack[] = {0, 0, 0xff, 0, 0xff, 0};

#ifndef COFFEETAP_TAG_MODE
static uint32_t probe(void)
{
    static const uint8_t command[] = {0, 0, 0xff, 2, 0xfe, 0xd4, 2, 0x2a, 0};
    uint8_t reply[13];

    select_pn532();
    delay_ms(2);
    spi_byte(0x01);
    for (unsigned i = 0; i < sizeof command; ++i) spi_byte(command[i]);
    deselect_pn532();
    if (!read_frame(reply, sizeof expected_ack, 450)) return 0xe001;
    for (unsigned i = 0; i < sizeof expected_ack; ++i) {
        if (reply[i] != expected_ack[i]) return 0xe002;
    }
    if (!read_frame(reply, sizeof reply, 450)) return 0xe003;
    uint8_t sum = 0;
    for (unsigned i = 5; i <= 11; ++i) sum += reply[i];
    if (reply[0] != 0 || reply[1] != 0 || reply[2] != 0xff ||
        reply[3] != 6 || reply[4] != 0xfa || reply[5] != 0xd5 ||
        reply[6] != 0x03 || reply[7] != 0x32 || sum != 0 || reply[12] != 0) {
        return 0xe004;
    }
    return ((uint32_t)reply[7] << 24) | ((uint32_t)reply[8] << 16) |
           ((uint32_t)reply[9] << 8) | reply[10];
}
#else
static void abort_command(void)
{
    select_pn532();
    delay_ms(2);
    spi_byte(0x01);
    for (unsigned i = 0; i < sizeof expected_ack; ++i) spi_byte(expected_ack[i]);
    deselect_pn532();
    delay_ms(10);
}

#ifdef COFFEETAP_TARGET_IRQ
static int wait_target_irq(uint32_t timeout_ms)
{
    const uint32_t start = DWT->CYCCNT;
    do {
        if ((GPIOB->IDR & 1u) == 0) return 1;
    } while ((uint32_t)(DWT->CYCCNT - start) < timeout_ms * 16000u);
    return 0;
}
#endif

static int exchange(const uint8_t *command, size_t command_len,
                    uint8_t *response, size_t *response_len, uint32_t timeout_ms)
{
    uint8_t ack[sizeof expected_ack];
    const uint8_t length = (uint8_t)(command_len + 1);
    uint8_t sum = 0xd4;
    unsigned stage = 0;

    result[0] = (uint32_t)command[0] << 8;
    select_pn532();
    if (command[0] == 0x14 || command[0] == 0x12 || command[0] == 0x8c) delay_ms(2);
    spi_byte(0x01);
    spi_byte(0);
    spi_byte(0);
    spi_byte(0xff);
    spi_byte(length);
    spi_byte((uint8_t)-length);
    spi_byte(0xd4);
    for (size_t i = 0; i < command_len; ++i) {
        spi_byte(command[i]);
        sum += command[i];
    }
    spi_byte((uint8_t)-sum);
    spi_byte(0);
    deselect_pn532();

#ifdef COFFEETAP_TARGET_IRQ
    if (command[0] == 0x02 && wait_target_irq(20)) result[5] |= 2u;
#endif
    if (!read_frame(ack, sizeof ack, 450)) goto failed;
    stage = 1;
    for (unsigned i = 0; i < sizeof ack; ++i) {
        if (ack[i] != expected_ack[i]) goto failed;
    }
    result[0] |= 1u;
    stage = 2;
#ifdef COFFEETAP_TARGET_IRQ
    if (command[0] == 0x02 && wait_target_irq(20)) result[5] |= 4u;
    if (command[0] == 0x8c) {
        /* Leave NSS high until P70_IRQ goes low for the activation response. */
        delay_ms(1);  /* Let the IRQ for the ACK deassert. */
        if (!wait_target_irq(timeout_ms)) goto failed;
        ++result[4];
        stage = 5;
        if (!wait_ready(10)) goto failed;
    } else
#endif
    if (!wait_ready(timeout_ms)) goto failed;

    select_pn532();
    spi_byte(0x03);
    const uint8_t preamble = spi_byte(0);
    const uint8_t start_hi = spi_byte(0);
    const uint8_t start_lo = spi_byte(0);
    const uint8_t reply_length = spi_byte(0);
    const uint8_t length_check = spi_byte(0);
    stage = 3;
    if (preamble != 0 || start_hi != 0 || start_lo != 0xff ||
        reply_length < 2 || (uint8_t)(reply_length + length_check) != 0) {
        deselect_pn532();
        goto failed;
    }

    const uint8_t direction = spi_byte(0);
    const uint8_t reply_command = spi_byte(0);
    const size_t payload_size = reply_length - 2u;
    sum = direction + reply_command;
    for (size_t i = 0; i < payload_size; ++i) {
        const uint8_t byte = spi_byte(0);
        if (i < *response_len) response[i] = byte;
        sum += byte;
    }
    sum += spi_byte(0);
    const uint8_t postamble = spi_byte(0);
    deselect_pn532();
    stage = 4;
    if (sum != 0 || postamble != 0 || direction != 0xd5 ||
        reply_command != command[0] + 1u || payload_size > *response_len) goto failed;

    *response_len = payload_size;
    result[0] |= 2u;
    if (command[0] == 0x8c) ++result[1];
    if ((command[0] == 0x8e || command[0] == 0x90) && payload_size > 0 && response[0] == 0) ++result[2];
#ifdef COFFEETAP_FAST_TYPE2
    if (command[0] == 0x8c || command[0] == 0x88) {
        result[7] = (result[7] << 8) | (payload_size >= 2 ? response[1] : 0u);
        result[8] = (result[8] << 8) | (payload_size > 0 ? response[0] : 0xffu);
    }
#endif
    return 0;

failed:
    result[3] = ((uint32_t)command[0] << 8) | (0xe0u + stage);
    abort_command();
    return -1;
}

#ifdef COFFEETAP_RF_WAKE_TEST
static int exchange_after_field(const uint8_t *command, size_t command_len,
                                uint8_t *response, size_t *response_len, uint32_t timeout_ms)
{
    if (command[0] == 0x8c) {
        const uint8_t get_status[] = {0x04};
        for (;;) {
            uint8_t status[16];
            size_t size = sizeof status;
            if (exchange(get_status, sizeof get_status, status, &size, 100) == 0 && size >= 4) {
                ++result[4];
                if (status[1] == 1) break;
            }
            delay_ms(3);
        }
        ++result[5];
        timeout_ms = 500;
    }
    return exchange(command, command_len, response, response_len, timeout_ms);
}
#endif

#ifdef COFFEETAP_READER_TEST
static void test_card_reader(void)
{
    const uint8_t retries[] = {0x32, 0x05, 0xff, 0x01, 0x02};
    const uint8_t scan[] = {0x4a, 0x01, 0x00};
    const uint8_t release[] = {0x52, 0x01};
    const uint8_t field_off[] = {0x32, 0x01, 0x00};
    uint8_t response[64];
    size_t size = sizeof response;
    result[4] = 0;  /* Valid scan responses. */
    result[5] = 0;  /* ISO 14443-A card detections. */
    result[6] = 0;  /* Last detected card's SAK and UID length. */
    if (exchange(retries, sizeof retries, response, &size, 100) != 0) return;
    const uint32_t started = DWT->CYCCNT;
    while ((uint32_t)(DWT->CYCCNT - started) < 120u * 16000000u) {
        size = sizeof response;
        if (exchange(scan, sizeof scan, response, &size, 500) == 0 && size >= 1) {
            ++result[4];
            if (size >= 10 && response[0] == 1 && response[1] == 1 &&
                response[5] >= 4 && (size_t)response[5] <= size - 6) {
                ++result[5];
                result[6] = ((uint32_t)response[4] << 8) | response[5];
                size = sizeof response;
                exchange(release, sizeof release, response, &size, 100);
            }
        }
        delay_ms(100);
    }
    size = sizeof response;
    exchange(field_off, sizeof field_off, response, &size, 100);
}
#endif

static void serve_tag(void)
{
#ifdef COFFEETAP_FAST_TYPE2
    result[7] = 0;  /* Latest raw NFC command bytes, oldest first. */
    result[8] = 0;  /* Mode or status for those commands, oldest first. */
#endif
#ifdef COFFEETAP_TARGET_IRQ
    const uint8_t normal_mode[] = {0x14, 0x01, 0x00, 0x01};
    result[4] = 0;  /* Low IRQ signals observed while waiting for tag activation. */
    result[5] = 0;  /* Wire self-test flags. */
#else
    const uint8_t normal_mode[] = {0x14, 0x01, 0x00, 0x00};
#endif
    CoffeeTapTag tag;
    uint8_t response[4];
    result[1] = 0;  /* RF activations */
    result[2] = 0;  /* APDU replies accepted by PN532 */
    result[3] = 0;  /* Last transport failure */
    abort_command();
    for (;;) {
        size_t size = sizeof response;
        if (exchange(normal_mode, sizeof normal_mode, response, &size, 1000) == 0) break;
        delay_ms(50);
    }
#ifdef COFFEETAP_TARGET_IRQ
    const uint8_t get_firmware[] = {0x02};
    size_t size = sizeof response;
    if (GPIOB->IDR & 1u) result[5] |= 1u;
    if (exchange(get_firmware, sizeof get_firmware, response, &size, 1000) == 0 &&
        size == sizeof response && response[0] == 0x32) result[5] |= 8u;
#ifdef COFFEETAP_AUTO_WAKE
    /* Allow the external RF level detector to wake the contactless interface. */
    const uint8_t read_txauto[] = {0x06, 0x63, 0x05};
    result[6] = 0;
    size = sizeof response;
    if (exchange(read_txauto, sizeof read_txauto, response, &size, 100) == 0 && size == 1) {
        const uint8_t before = response[0];
        const uint8_t write_txauto[] = {0x08, 0x63, 0x05, (uint8_t)(before | 0x20u)};
        result[6] = 0x10000u | ((uint32_t)before << 8);
        size = sizeof response;
        if (exchange(write_txauto, sizeof write_txauto, response, &size, 100) == 0) {
            size = sizeof response;
            if (exchange(read_txauto, sizeof read_txauto, response, &size, 100) == 0 && size == 1) {
                result[6] |= 0x20000u | response[0];
            }
        }
    }
#endif
#endif
#ifdef COFFEETAP_READER_TEST
    test_card_reader();
#endif
#ifdef COFFEETAP_RF_DIAGNOSTIC
    const uint8_t get_status[] = {0x04};
    result[4] = 0;  /* Successful RF field samples */
    result[5] = 0;  /* Samples with an external RF field present */
    const uint32_t started = DWT->CYCCNT;
    while ((uint32_t)(DWT->CYCCNT - started) < 120u * 16000000u) {
        uint8_t status[16];
        size_t size = sizeof status;
        if (exchange(get_status, sizeof get_status, status, &size, 100) == 0 && size >= 4) {
            ++result[4];
            if (status[1] == 1) ++result[5];
        }
        delay_ms(8);
    }
#endif
    if (coffeetap_tag_init(&tag, "coffee-01") != 0) return;
#ifdef COFFEETAP_RF_WAKE_TEST
    result[4] = 0;  /* Valid field samples before arming the target. */
    result[5] = 0;  /* Target requests started with an RF field present. */
    const CoffeeTapExchange transport = exchange_after_field;
#else
    const CoffeeTapExchange transport = exchange;
#endif
    for (;;) {
        if (coffeetap_serve_session(&tag, transport) != 0) delay_ms(20);
    }
}
#endif

void Reset_Handler(void)
{
    *result = 0xe000;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CYCCNT = 0;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB2ENR |= RCC_APB2ENR_SPI1EN;
    (void)RCC->APB2ENR;
    GPIOA->BSRR = 1u << 4;
    GPIOA->AFR[0] = (GPIOA->AFR[0] & ~0xfff00000u) | 0x55500000u;
    GPIOA->MODER = (GPIOA->MODER & ~0xff00u) | 0xa900u;
#ifdef COFFEETAP_TARGET_IRQ
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOBEN;
    (void)RCC->AHB1ENR;
    GPIOB->MODER &= ~3u;
    GPIOB->PUPDR = (GPIOB->PUPDR & ~3u) | 1u;
#endif
    /* HSI = 16 MHz at reset. SPI mode 0, LSB first, software NSS. */
#ifdef COFFEETAP_FAST_TYPE2
    const uint32_t spi_prescaler = SPI_CR1_BR_1;  /* /8 = 2 MHz */
#else
    const uint32_t spi_prescaler = SPI_CR1_BR_2;  /* /32 = 500 kHz */
#endif
    SPI1->CR1 = SPI_CR1_MSTR | spi_prescaler | SPI_CR1_LSBFIRST |
                SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;

    delay_ms(300);
#ifdef COFFEETAP_TAG_MODE
    serve_tag();
#else
    *result = probe();
#endif
    for (;;) {}
}

__attribute__((used, section(".isr_vector")))
const uintptr_t vectors[] = {0x20010000u, (uintptr_t)Reset_Handler};
