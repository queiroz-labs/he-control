# K767-WL-M(PT): IDs por modo de conexão

Lido do Windows (Gerenciador de Dispositivos / `Get-PnpDevice`) em 01/12/2026. Só leitura, nada foi enviado nesta etapa.

## Receptor 2.4G: `372E:106C`, "8K Wireless Receiver", REV 0206

| Interface | Coleção (usagePage/usage) | Uso |
|---|---|---|
| MI_00 | `0001/06` | teclado |
| MI_01 | `0001/06`, `FF03/00`, `000C/01`, `0001/80`, `FF02/02`, `FF04/02`, `0001/02` | teclado, mídia, sistema, mouse, vendor |
| MI_02 | **`FF60/61`** (Raw HID, report `0x09`) + `FF05/02` | **configuração** (a que o app usa) |

## Cabo USB: `372E:105B`, "K767-WL-M(PT)", REV 0104 (bate com o firmware v1.04)

| Interface | Coleção (usagePage/usage) | Uso |
|---|---|---|
| MI_00 | `0001/06` | teclado |
| MI_01 | `000C/01`, `0001/80`, `0001/06`, `0001/02` | mídia, sistema, teclado, mouse |
| MI_02 | **`FF60/61`** + `FF00/01` | configuração (mesma coleção do receptor) |

- O PID `105B` é o primeiro da lista "com fio" do site oficial (`00-filtros-requestDevice.md`).
- **Com o cabo ligado, o teclado deixa de responder pelo receptor.** O HE Control 0.7.3 ficou sem resposta à leitura de bateria pelo `106C` enquanto o cabo estava ligado.

### Primeira tentativa pelo cabo: o transporte do receptor NÃO serve

Teste do app em 01/12, com uma leitura de bateria (`87`) no formato do receptor (quadros de 19 bytes):

- O teclado devolveu **cada quadro igual ao enviado**, completado até 64 bytes e com um byte final diferente.
  - Exemplo enviado: `66 05 01 8e 09 87 00 00 01 …`. Recebido: os mesmos bytes + zeros + `e0`.
- O transporte tomou esses "ecos" como confirmações e remontou a própria pergunta (`09 09 87 …`), com soma inválida.
- Conclusão: pelo cabo não se usam os quadros `66 …`.
  - Confirmado depois, no código do site (seção abaixo): a mensagem vai inteira num relatório só.

## Como o site oficial identifica os modos (lido do código, 01/12/2026)

Fonte: `https://30112cz.redragonzone.com/keyboard`, arquivos `brand-*.js` e `vendor-bytech-*.js`.

- Os textos estavam ofuscados. Foram recuperados com `ferramentas/desofuscar.mjs`, que só calcula as rotações das tabelas e não executa o código do site.
- Nada foi enviado ao teclado nesta etapa.

### 1. Lista de aparelhos (`brand-*.js`, `hidFilters`)

| VID:PID | `connection` | Observação |
|---|---|---|
| `372E:105B` | (nenhuma) → **Wired** | o K767 no cabo |
| `372E:103E` | (nenhuma) → Wired | outro modelo |
| `372E:106C` | `wireless8k` | receptor 8K |
| `372E:10F4` | (nenhuma) → Wired | outro modelo |
| `258A:02D8` e `258A:02D7` | `wireless` | outra linha (SinoWealth) |

**Não existe entrada de Bluetooth.** O site não fala com o teclado pelo Bluetooth.

### 2. Escolha do modo (`vendor-bytech`)

```
isWireless8K(dev) = new Set([4204]).has(dev.productId)          // 0x106C
connectType = isWireless8K(dev) || wirelessFilters.some(f => f.productId === dev.productId)
              ? "Wireless8K" : "Wired"
```

O modo vem **só do PID**. Nenhum comando é usado para descobrir o modo.

### 3. Transporte de cada modo (`Gn(connectType, dev, protocolo)`)

| Modo | Classe | Envio | Espera |
|---|---|---|---|
| Wireless8K | `Ro` + `Io` | põe o `reportId` na frente da mensagem e a divide nos quadros `66 …` de 19 bytes (o transporte que o app já usa) | 2 s |
| **Wired** | `ha` | **`device.sendReport(reportId, mensagem)`: a mensagem de 63 bytes vai inteira, num relatório só**; cada relatório recebido é a resposta inteira | 1 s, 1 nova tentativa |

### 4. A mensagem é a mesma nos dois modos

O layout é `{ totalPacketSize: 63, headerLength: 6, tailLength: 1, cmd: 0, param: 1, totalPacotes: 3, pacoteAtual: 4, tamanho: 5, soma: 62 }`.

- É a nossa mensagem de 64 bytes **sem o `09` inicial**: no receptor, esse `09` é o `reportId` colocado na frente.
- A soma de conferência é `255 - ((reportId + Σ bytes[0..61]) % 256)`, ou seja, inclui o `reportId`. É a mesma conta de `mensagem()` em `k767.mjs`.
- O `reportId` é o da primeira coleção com relatório de saída (`Ae(dev)`). No K767 é a `FF60/61`, report `0x09`.
- As respostas espontâneas ("bubble") são as dos comandos `0xFE`, `0x98` (profundidade) e `0x94`.

**Para o app, pelo cabo:** enviar `sendReport(0x09, msg.subarray(1))` e tratar a resposta como `[0x09, ...dados]`. Assim os interpretadores atuais continuam valendo.

### Conferido no teclado (01/12/2026, app 0.8.0)

**Bateria pelo cabo:**

```
ENVIO     87 00 00 01 00 00 …           (63 bytes, report 0x09)
RECEBIDO  09 87 00 00 01 00 02 61 10 …  → 97%, carregando
```

A resposta chega em cerca de 4 ms.

**Leitura completa pelo cabo × pelo receptor:**

- Comparação dos perfis `leitura-cabo` e `leitura-receptor`, salvos pelo app.
- Foram **1147 valores**: 81 teclas (atuação, Rapid Trigger, função, zona morta), 81 cores, iluminação e funções básicas.
- **Nenhum valor diferente.**
- O cabo leu tudo em cerca de 3 s. O receptor levou cerca de 19 s.

**Achado:** o comando `92` (lista de teclas avançadas) responde igual ao pedido quando a lista está vazia. Isso é uma resposta válida, não um eco.

### 5. Identificação do modelo

Depois de abrir o aparelho, o site lê o "UUID" com o comando `82 01` (`encode(130, 1, …)`). É esse valor que liga o aparelho ao modelo: o K767-WL-M(PT) é o `pcbModel 7457` no arquivo do modelo.

## Bluetooth (BLE, HID over GATT): `3554:F533`, "K767-WL-M(PT) BT5.0_1", REV 0300

Pareado em 01/12/2026. O ID tem **outro fabricante** (`VID&023554`, origem USB-IF): é o do chip Bluetooth, não o `372E`.

| Coleção | usagePage/usage | Uso |
|---|---|---|
| COL01 e COL02 | `0001/06` | teclado |
| COL03 | `000C/01` | mídia |
| COL04 | `0001/80` | sistema |
| COL05 | `0001/02` | mouse |

- **Não há coleção vendor (`FF60`)**: pelo Bluetooth não dá para configurar. O site oficial também não lista esse ID.
- **A bateria vem do Windows** (serviço de bateria BLE). Fica no aparelho pai `BTHLE\DEV_<MAC>`, propriedade `{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2`. Lido: 92%, depois 91%.
- **Para saber se está conectado:** as coleções `HID\{00001812-…}_DEV_VID&023554_PID&F533…` só existem (PresentOnly) com o teclado ligado ao PC.
- O app usa `app/audio/bluetooth.ps1`, só leitura no Windows.
- Com o teclado no Bluetooth, o receptor 2.4G continua plugado, mas não responde.

## Gravação pelo cabo liberada (01/12/2026)

- Depois da leitura idêntica, o cabo passou a `"config": "confirmado"` em `app/src/protocolo/conexoes.json`.
- O primeiro envio de cada tipo de gravação pelo cabo pede confirmação (chave `cabo:<tipo>`).
- O app confere se o teclado devolve exatamente a mensagem gravada.
- O **Mural** continua bloqueado no cabo, porque usa outros pacotes, ainda não conferidos nesse modo.

## Bluetooth: dá para configurar? Não (verificado em 01/12/2026)

Serviços GATT que o teclado anuncia (`BTHLEDEVICE\{…}_C3D4364BC60B`):

| Serviço | Para que serve |
|---|---|
| `1800` | Acesso genérico (nome do aparelho) |
| `1801` | Atributo genérico |
| `180A` | Informações do dispositivo |
| `180F` | Bateria (é daqui que vem a % que o app mostra) |
| `1812` | HID: só as coleções de teclado, mídia, sistema e mouse |

- **Não há serviço do fabricante** nem coleção HID vendor (`FF60`). Não existe canal por onde mandar os comandos de configuração.
- O site oficial também não fala com o teclado por Bluetooth: não usa `navigator.bluetooth`. A palavra "bluetooth" só aparece numa função que escolhe o ícone a partir do nome da conexão.
- Conclusão: pelo Bluetooth, o app só reconhece o modo e mostra a bateria. A configuração precisa passar pelo cabo ou pelo receptor.
- As configurações gravadas ficam na memória do teclado e continuam valendo quando ele é usado pelo Bluetooth.

## Cabo: o que apareceu ao aplicar os modos (01/12/2026, depois de reiniciar o PC)

- **Respostas presas numa fila.** Depois de reiniciar o PC, o primeiro pedido ficou sem resposta. Daí em diante, cada envio passou a receber primeiro uma resposta antiga, e às vezes a nova só saía no envio seguinte.
  - Correção no `TransporteCabo`:
    - numa gravação, só vale o eco idêntico ao enviado;
    - sem resposta certa em cerca de 100 ms, o app manda uma leitura de bateria (`87`) para "empurrar" a fila;
    - depois de ver o atraso uma vez, o app empurra logo em 8 ms.
  - Resultado: a leitura completa pelo cabo levou 4,3 s, mesmo com a fila presa.
- **Taxa de retorno (`04 17`) faz o teclado se reconectar no USB.** O cabo some por cerca de 1 s e volta. Por isso os modos gravam a taxa por último e param se a conexão mudar no meio.
- **Cores por tecla (`06`) pelo cabo:** o site manda o **teclado inteiro numa mensagem de 8 páginas** (`setCustomMainLight`, 11 teclas por página, `nPag=8`).
  - Mandando páginas soltas (`nPag=1`, como o site faz ao pintar pelo receptor), o teclado devolve o eco, mas **não aplica** as cores.
  - Com as 8 páginas, as cores aparecem (WASD vermelho e números laranja, conferido no teclado).
- **Mural pelo cabo:** o site usa `updateRGB`, que é `encode(8, 1, grupos)` com `sendCommand`, sem esperar resposta.
  - É uma mensagem `08 01` normal, com os mesmos grupos `[r,g,b,n,teclas…]` do receptor, em páginas de 56 bytes. O site limita a 255 bytes por quadro.
  - O app junta cores parecidas quando passa disso.
  - O modo Música no cabo foi conferido: as cores acompanham a música.
