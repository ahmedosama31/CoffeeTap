param(
    [string]$ToolchainBin = (Join-Path $env:LOCALAPPDATA 'stm32cube/bundles/gnu-tools-for-stm32/14.3.1+st.2/bin'),
    [string]$CmsisRoot = (Join-Path $PSScriptRoot '../../../Project/Project/Drivers/CMSIS'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'build')
)

$ErrorActionPreference = 'Stop'
$gcc = Join-Path $ToolchainBin 'arm-none-eabi-gcc.exe'
$objcopy = Join-Path $ToolchainBin 'arm-none-eabi-objcopy.exe'
$deviceHeaders = Join-Path $CmsisRoot 'Device/ST/STM32F4xx/Include'
if (!(Test-Path -LiteralPath $gcc) -or !(Test-Path -LiteralPath $objcopy)) {
    throw 'Set -ToolchainBin to the bin folder of GNU Tools for STM32.'
}
if (!(Test-Path -LiteralPath (Join-Path $deviceHeaders 'stm32f401xc.h'))) {
    throw 'Set -CmsisRoot to the STM32Cube Drivers/CMSIS folder.'
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$elf = Join-Path $OutputDirectory 'CoffeeTap-BlackPill.elf'
$hex = Join-Path $OutputDirectory 'CoffeeTap-BlackPill.hex'
$coreHeaders = Join-Path $CmsisRoot 'Include'
$linkerScript = Join-Path $PSScriptRoot 'STM32F401xx_FLASH.ld'

& $gcc -mcpu=cortex-m4 -mthumb -Og -g3 -Wall -Wextra -Werror -ffreestanding `
    -fno-strict-aliasing -nostartfiles --specs=nano.specs `
    -DCOFFEETAP_TAG_MODE -DCOFFEETAP_TARGET_IRQ -DCOFFEETAP_TYPE2_TEST -DCOFFEETAP_FAST_TYPE2 `
    "-I$coreHeaders" "-I$deviceHeaders" "-T$linkerScript" `
    (Join-Path $PSScriptRoot 'stm32f401_pn532_probe.c') `
    (Join-Path $PSScriptRoot 'pn532_target.c') `
    (Join-Path $PSScriptRoot 'type4_tag.c') -o $elf
if ($LASTEXITCODE -ne 0) { throw "Firmware build failed with exit code $LASTEXITCODE." }

& $objcopy -O ihex $elf $hex
if ($LASTEXITCODE -ne 0) { throw "HEX conversion failed with exit code $LASTEXITCODE." }
Get-Item -LiteralPath $hex
