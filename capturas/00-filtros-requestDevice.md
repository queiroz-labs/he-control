# Captura 00: filtros que o site usa para procurar teclados

Capturado em 2026-11-28, ao clicar em "Add New Device" (o pedido `navigator.hid.requestDevice`).

| vendorId | productId | Tipo de conexão | Observação |
|---|---|---|---|
| 0x372E (14126) | 0x105B (4187) | com fio | |
| 0x372E | 0x103E (4158) | com fio | |
| 0x372E | **0x106C (4204)** | **wireless8K** | **o seu receptor ("8K Wireless Receiver")** |
| 0x372E | 0x10F4 (4340) | com fio | |
| 0x258A (9610) | 0x02D8 (728) | wireless | VID 0x258A = SinoWealth |
| 0x258A | 0x02D7 (727) | wireless | |

Todos usam **usagePage 0xFF60, usage 0x61**. Essa é a mesma interface "Raw HID" usada pelo QMK/VIA. É um bom sinal: o protocolo pode ser parecido com o do VIA, com pacotes de 32 bytes. Ainda precisamos confirmar com as capturas reais.
