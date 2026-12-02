# Protocolo do Redragon K767-WL-M(PT)

Documentado a partir das capturas de 28/11/2026, feitas no site oficial (`capturas/`), com firmware v1.04 e o receptor 8K sem fio.
Decodificador: `ferramentas/decodificar.py`. Mapa de teclas: `ferramentas/mapa_teclas.py`, que gera `capturas/mapa-teclas.json`.

Legenda: **[OK]** = confirmado em mais de uma captura; **[1x]** = visto uma vez; **[?]** = hipótese, não usar no app até confirmar.

---

## 1. Conexão

| Item | Valor |
|---|---|
| Receptor | VID `0x372E`, PID `0x106C` ("8K Wireless Receiver") |
| Cabo USB | VID `0x372E`, PID `0x105B` ("K767-WL-M(PT)"). Mesma coleção `0xFF60/0x61` e mesma mensagem, mas **sem os quadros `66`**: o site manda a mensagem de 63 bytes (sem o `09`) num único `sendReport(0x09, …)`. Ver `capturas/01-ids-por-conexao.md` |
| Bluetooth | VID `0x3554`, PID `0xF533` (BLE, "K767-WL-M(PT) BT5.0_1"). **Sem** coleção `0xFF60`: não configura; o app mostra presença e bateria via Windows |
| Interface usada | usagePage `0xFF60`, usage `0x61` (Raw HID) |
| Report | id `0x09`, 19 bytes de dados, nos dois sentidos |
| Outra coleção vendor | `0xFF05` (feature report 12). Não foi usada pelo site. |

## 2. Camada de transporte [OK]

Cada **quadro** de 19 bytes:

```
[0]  0x66                         byte fixo
[1]  s2<<7 | TOTAL                TOTAL = 5 (quadros por mensagem)
[2]  s1<<7 | INDICE               1..5
[3]  s0<<7 | TAM                  bytes de dados neste quadro (0 = ACK)
[4 .. 4+TAM-1]  dados
[4+TAM]         soma(bytes[0 .. 3+TAM]) & 0xFF
```

- `s2 s1 s0` formam um **contador de 3 bits** (0..7) que sobe a cada quadro, sem reiniciar entre mensagens. Cada lado (PC e teclado) tem o seu contador.
- **ACK:** quem recebe responde com o mesmo cabeçalho (`66`, byte1, byte2, byte3 com TAM=0) seguido da soma desses 4 bytes.
- Fluxo: o PC envia o quadro 1 → o teclado confirma (ACK) → quadro 2 → … → quadro 5. A resposta do teclado também vem em 5 quadros, e o PC confirma cada um.
- Uma mensagem tem 64 bytes: 4 quadros de 14 bytes + 1 de 8 (do PC) ou 7 (do teclado). O teclado não repete o primeiro byte `0x09`.

Em todas as capturas: 3.825 quadros com a soma correta (0 erros).

## 3. Mensagem lógica (64 bytes) [OK]

```
[0]  0x09
[1]  CMD        bit 7 = 0 → GRAVAR ; bit 7 = 1 → LER   (ex.: 0x04 grava, 0x84 lê)
[2]  P1         sub-bloco / camada (0 = padrão, 1 = Fn, 2 = Fn1)
[3]  P2         subtipo (ex.: tipo de tecla avançada)
[4]  N_PAG      total de páginas (1 em comandos simples)
[5]  PAG        página atual (0..N_PAG-1)
[6]  LEN        bytes de dados a seguir
[7 .. 7+LEN-1]  dados (valores de 16 bits em big-endian)
... zeros ...
[63] 0xFF - (soma(bytes[0..62]) & 0xFF)
```

O teclado responde à gravação **repetindo a mensagem**. Depois disso, o site sempre **lê de novo** (CMD | 0x80) para conferir. O app deve fazer o mesmo.

## 4. Comandos de gravação (só estes ficam liberados no app)

### 4.1 RGB — `CMD 0x04` [OK]
| Uso | Mensagem (bytes 1..) |
|---|---|
| Gravar bloco de luz completo | `04 01 00 01 00 07` + `EF MC R G B BR VEL` |
| Trocar só o efeito | `04 02 00 01 00 01` + `EF` |
| Ler bloco de luz | `84 01 00 01 00` → resposta `… 07 EF MC R G B BR VEL` |

- `EF` efeito **[OK, todos capturados em `captura-A-*`]**:
  `00` desligado · `01` Steady · `02` Breathing · `03` Dream Rainbow · `04` Instant Trigger · `05` Walking in Rain · `06` Rainbow Wheel · `07` Key Ripple · `08` Starry Night · `09` Snow Trail · `0A` Endless Flow · `0B` Following Waves · `0C` Shadow Following · `0D` Sine Wave · `0E` Left-Right Scan · `0F` Spinning Windmill · `10` Colorful Waterfall · `11` Blossom · `12` Spinning Storm · `13` Custom (cores por tecla; o site lê as cores com `86 00 00 08 PAG` paginado)
- A gravação completa (`04 01`, com cor, brilho e velocidade) só foi capturada com `01` e `0F`. Para os outros efeitos, o app só troca o efeito (`04 02`).
- Os efeitos de **música** não mandam nada ao teclado: eles dependem de um plugin do site rodando no PC.
- `MC`: `0x07` = cor aleatória (Random Color) ligada, `0x00` = cor fixa **[1x]**.
- `R G B`: cor, 0..255 cada **[OK]** (vermelho `ff 00 00`, azul `00 00 ff`).
- `BR` brilho: 0..20 (`0x0c` = 12, `0x0d` = 13) **[OK]**.
- `VEL` velocidade: 1..4 **[OK]**.

### 4.2 Atuação por tecla — `CMD 0x13` [OK]
`13 00 00 01 00 05` + `KK KK VV VV 00`
- `KK KK` = índice da tecla (seção 6). `VV VV` = distância em passos de **0,005 mm** (`0x00C8` = 200 = 1,000 mm; `0x00C7` = 0,995; `0x00C6` = 0,990).
- Faixa do site: 0,1 a 3,5 mm (20 a 700).
- Ler: `93 00 00 01 00 02 KK KK`.

### 4.3 Rapid Trigger por tecla — `CMD 0x19` [OK]
`19 00 00 01 00 08` + `KK KK EN PP PP SS SS 00`
- `EN` = 1 ligado / 0 desligado.
- `PP PP` = sensibilidade ao pressionar e `SS SS` = sensibilidade ao soltar, ambos em passos de 0,005 mm (`0x0001` = 0,005; `0x0002` = 0,010; `0x0003` = 0,015).
- "Pressionar/soltar separados" só existe na tela do site. No modo comum, o site grava `PP = SS`.
- Ler: `99 00 00 01 00 02 KK KK`.

### 4.4 Remapeamento — `CMD 0x03` [OK]
`03 CAM 00 01 00 06` + `KK KK` + `CODIGO (4 bytes)`
- `CAM` = camada (`00` padrão, `01` Fn).
- `CODIGO` = `[tipo] [modificadores] [00] [uso HID]`:
  - tecla comum: `00 00 00 39` (Caps), `00 00 00 0a` (G)
  - modificador: `00 01 00 00` (L-Ctrl). Bits: 01 LCtrl, 02 LShift, 04 LAlt, 08 LWin, 10 RCtrl
  - macro: `03 01 01 00` = tipo 3, macro nº 1, repetir 1 vez **[1x]**
  - Fn: `0d 00 00 00` (só visto na leitura)
  - `ff ff ff ff` = o que o clique direito ("restaurar") do site enviou. A tecla ficou **sem nome** no site. **Não usar.** Para restaurar, gravar o código padrão da tecla (`capturas/mapa-teclas.json`).
- Ler: `83 CAM 00 01 00 02 KK KK`.

### 4.5 Teclas avançadas — `CMD 0x12`
**SOCD** (P2 = `04`) [1x]:
`12 00 04 01 00 06` + `02 K1K1 K2K2 MODO`. Exemplo: `02 00 2b 00 2d 01` = A + D, modo 01 = Last Input Priority.

**DKS** (P2 = `03`) [1x]:
`12 00 03 01 00 2a` + `KK KK` + 4 distâncias (2 bytes cada, em 0,005 mm) + ações…
Exemplo: tecla G com a ação "B" a 1 mm:
`00 2f | 00 c8 02 58 02 58 00 c8 | 00 00 00 05 | 0a | 00 …` (42 bytes ao todo). O significado do `0a` e do resto **[?]** precisa de mais capturas.

**Apagar** uma tecla avançada [OK]: `12 00 00 01 00 02 KK KK`. No SOCD, é preciso apagar **as duas teclas**.

**Ler:** `92 00 00 01` → lista de teclas com função avançada. Depois `92 00 00 01 00 02 KK KK` → registro completo.

### 4.6 Macros — `CMD 0x05` [1x]
- Gravar a área de macros: `05 00 00 01 00 LEN` + dados.
  Exemplo da macro "teste" (A↓ A↑ B↓ B↑, 1 ms entre cada):
  `04 00 16 00 05 "teste" | 00 00 01 04 | 80 00 01 04 | 00 00 01 05 | 80 00 01 05`
  - cada ação: `[80 = soltar / 00 = apertar] [atraso 16 bits em ms] [uso HID]`
  - cabeçalho `04 00 16 00 05`: `00 05` = tamanho do nome; o resto **[?]**
- Apagar todas: `05 00 00 01` sem dados. Depois disso, a leitura devolve `ff ff`.
- O site **não deixa apagar uma macro ligada a uma tecla**: primeiro é preciso remapear a tecla de volta.
- Ler: `85 00 00 01 00 02` (índice), `85 … 00 04` e `85 … 00 1a` (dados).

### 4.6b Funções básicas — `CMD 0x04 / 0x84` com sub-bloco [OK]
Gravar: `04 SUB 00 01 00 LEN valor`. Ler: `84 SUB 00 01`.

| SUB | Função | Valor |
|---|---|---|
| `11` | Modo Mac | 1 byte, 0/1. Ao ligar, o site relê o mapa da camada `83 04` (camada Mac) |
| `15` | Bloquear tecla Win | 1 byte, 0/1 |
| `19` | Calibração adaptativa | 1 byte, 0/1 |
| `18` | Otimização de combinações | 1 byte, 0/1 |
| `20` | Baixo consumo | 1 byte, 0/1. Depois, o site lê `82 0D` |
| `13` | Hibernação | 2 bytes, em segundos (big-endian). `00 B4` = 180 s, `00 00` = nunca. **⚠ `00 01` (1 s) fez o teclado dormir na hora**: o app só aceita 0 ou ≥ 30 s |
| `17` | [?] ligado ao Polling Rate | Leu 0 com 1000 Hz e 6 com 2000 Hz. Gravação não capturada |

### 4.6c Mural — transmissão ao vivo [OK]
Enquanto a página do Mural está aberta, o site transmite as cores das teclas a **~8 quadros por segundo** (141 quadros em 17,5 s). Ao sair da página, ele manda um quadro com **todas as teclas pretas** e para. Testado em 29/11: depois que os quadros param, o teclado volta sozinho ao efeito salvo (o Mural não é gravado na memória).

**Outro formato, sem ACK** (report 0x09, 19 bytes):
```
[0] 0x08   [1] total de pacotes do quadro   [2] índice (0..total-1)   [3] 16 + bytes de dados
[4..16] até 13 bytes de dados (zeros no resto)   [17] 0x00
[18] (0xF6 − soma(bytes[0..17])) & 0xFF        ← confere nos 2.820 pacotes capturados
```
Os dados do quadro, concatenados, formam grupos `[R][G][B][n][n índices de tecla]`, cobrindo as 81 teclas (cada uma uma vez). Exemplo: `00 00 04 08 4b 4c 37 43 44 4a 67 66` = cor (0,0,4) em 8 teclas.
O app reconstrói **byte a byte** os 141 quadros e o quadro de saída (teste automático).

### 4.7 Feedback visual (profundidade em tempo real) — `CMD 0x98` [OK]
- **Ligar/manter:** `98 00 00 01`. O site repete a cada ~1 s enquanto monitora. O teclado responde `98 00`.
- **Parar:** `98 02 00 01`.
- Enquanto está ligado, o teclado envia **sozinho**, umas 20 vezes por segundo, mensagens `98 01 00 01 00 06` + `KK KK PP PP SS SS`:
  - `KK KK` = tecla com atividade mais recente
  - `PP PP` = profundidade em passos de 0,005 mm (no fundo, ~710 = 3,55 mm)
  - `SS SS`: bit 15 = tecla acionada (liga a partir de ~0,085 mm nesta captura); bits 0–14 = leitura bruta do sensor ("AD")
- Essas mensagens chegam misturadas com as respostas, e o PC confirma (ACK) cada quadro delas.
- Capturas: `captura-81-*` (sem tecla) e `captura-9x-*` (W até o fundo várias vezes, depois A).

### 4.8 Capturas de 29/11 (`captura-B-E-…json`) [OK, byte a byte nos testes]
Teclas avançadas — `12 00 TT` (TT = tipo no p2), dados começam pela tecla `KK KK`; códigos de 4 bytes iguais ao remap:
| Tipo | TT | Dados |
|---|---|---|
| TGL (alternar) | 01 | `KK KK` + código + tempo16 (ms, 200 = 00 c8) |
| MT (tocar/segurar) | 02 | `KK KK` + código segurar + código tocar + tempo16 |
| DKS | 03 | `KK KK` + 4 pontos16 (aperta, fundo, solta do fundo, solta; passos de 0,005 mm) + 4 × (código + 4 marcas; `0a` = aciona naquele ponto, `00` = não) |
| SOCD | 04 | `02` + `K1 K1` + `K2 K2` + modo (`01` última, `03` absoluta 1ª, `04` absoluta 2ª, `00` neutro) |
| MPT | 05 | `KK KK` + `03` + 3 × (código + profundidade16) |
| FIM (ao soltar) | 06 | `KK KK` + código |
Apagar: `12 00 00` + `KK KK` (SOCD: uma mensagem para cada tecla). Ler lista: `92 00 00` → teclas; ler uma: `92 00 00` + `KK KK` → resposta com o tipo no byte 3.

Remap na camada Fn1: `03 02 00` + `KK KK` + código. Códigos vistos: Volume + `02 00 00 e9`, Calculadora `02 00 01 92`, Brilho da tela + `02 00 00 6f`, clique esquerdo `01 01 01 00`, Win+D `00 08 00 07`, Ctrl+Shift+Esc `00 03 29 00`, Fn1 `0d 01 00 00`, luz `08 GG AA 00` (GG: 0 efeito, 1 direção, 2 cor, 3 brilho, 4 velocidade; AA: 0 alternar, 1 +, 2 −). A camada Fn original de fábrica (33 teclas especiais) está em `app/src/teclado/camadas.mjs`.

Luz completa `04 01` tem o mesmo formato em todos os efeitos testados (Cor fixa, Moinho, Respiração) e cada efeito guarda a própria cor/brilho/velocidade; ao trocar de efeito o site lê `84 01` de novo.

Cores do Modo personalizado: gravar `06 00 00` com nPag/pag + n × (`KK KK R G B`), até 11 teclas por página (apagar = preto). Ler `86 00 00` (8 páginas de 11 teclas, na ordem do site).

Zona morta: gravar `16 00 00` + `KK KK` + superior16 + inferior16 + `00 LL` (LL 1 = ligada). Ler `96 00 00` em 12 páginas de 7 teclas; resposta 8 bytes por tecla.

Perfil a bordo: gravar `10 00 00` + índice (0 = perfil 1); ler `90 00 00` → índice em r[7]. Taxa de retorno: `04 17 00` + `00` (1000 Hz) ou `06` (2000 Hz); o teclado **não** reiniciou nessa troca.

### 4.9 Captura de 29/11 à noite (`captura-F-…json`) [OK, byte a byte nos testes]
- **Códigos de tecla:** `[00, mods, k1, k2]` (tecla comum, modificador ou combinação com até 2 teclas; mods: 01 Ctrl, 02 Shift, 04 Alt, 08 Win, 10/20/40/80 os da direita); `[01, botão, 01, 00]` mouse (1 esq., 2 dir., 3 meio, 4 voltar, 5 avançar); `[02, 00, hi, lo]` multimídia (uso "Consumer" do HID: cd play/pause, b7 stop, b6/b5 anterior/próxima, e2 mudo, e9/ea volume, 0183 player, 0192 calculadora, 0223 navegador, 018a e-mail, 0194 meu computador, 022a favoritos, 6f/70 brilho da tela); `[03, modo, vezes, nº]` macro (modo 1 = N vezes, 4 = enquanto segura, 2 = até outra tecla; nº começa em 0).
- **Macros (`05`):** a área inteira é regravada. Tabela `[deslocamento LE, tamanho LE]` por macro, depois os corpos `[tam. nome][nome][ações]`; ação `[marca, atraso16, uso]` com marca `80` = soltar e `10` = modificador (E0–E7). Mais de 56 bytes → várias páginas (nPag/pag). Vazia = apagar todas.
- **DKS contínuo:** linha `06 04 0c 00` (do início ao fim) e `00 0e 00 00` (enquanto no fundo).
- **Taxa de retorno `04 17`:** 03 = 125, 02 = 250, 01 = 500, 00 = 1000, 06 = 2000, 05 = 4000, 04 = 8000 Hz.
- **Ritmo musical:** o site só fala com o WebEnfTool (`ws://localhost:15071`, mensagens embaralhadas + ping/pong); o WebEnfTool (assinado por Shenzhen Beiying Technology) escuta o áudio e manda ~12 mensagens/s direto ao teclado, sem passar pelo site.

## 5. Comandos só de leitura (vistos ao abrir o site)
| Leitura | Resposta | Significado |
|---|---|---|
| `87 00 00 01` | `02 5c` | **bateria** = 0x5c = 92% [OK]; 2º byte: `10` carregando, `00` não |
| `82 02 00 01` | `02 04 01` | **firmware** 0x0104 = v1.04. Só vimos a resposta: o pedido foi capturado pela metade. **Fora do app.** |
| `82 00/01/03/04/06/08/09/0c/0e/0f` | vários | informações do aparelho [?] |
| `84 11/13/15/17/18/19/1d/1e/20` | 1 a 2 bytes | Base Functions [?] (ex.: `84 13` → `00 b4`) |
| `83 CAM 00 09 PAG` | 9 páginas | mapa de teclas da camada |
| `93`, `95`, `96`, `99` paginados | | atuação, Rapid Trigger, etc. de todas as teclas |
| `9a 00/01/02` | `ff …` | [?] |

## 6. Índice das teclas (`KK KK`)
Lista completa em `capturas/mapa-teclas.json`. Exemplos: Esc `0x01`, F1–F12 `0x02–0x0d`, \` `0x0e`, 1–0 `0x0f–0x18`, Tab `0x1c`, Q `0x1d`, **W `0x1e`**, Caps `0x2a`, **A `0x2b`**, S `0x2c`, **D `0x2d`**, **G `0x2f`**, Enter `0x36`, L-Shift `0x37`, L-Ctrl `0x43`, Space `0x46`, Fn `0x48`, setas `0x4a–0x4d`, Delete `0x63`, Home `0x64`, PgUp `0x66`, PgDn `0x67`, /? ABNT `0x71`.

## 7. Proibido no app
- Qualquer comando ligado a **atualização de firmware**, bootloader ou "Factory Reset". Não foram capturados e **nunca** serão enviados.
- Comandos não listados na seção 4.
- Gravações marcadas **[?]**, até haver captura que as confirme.
- `ff ff ff ff` no remapeamento.

## 8. Ainda falta capturar (se quiser essas funções no app)
- Outros efeitos de RGB, para ter a lista completa de códigos.
- Base Functions: Win Lock, Sleep, Polling Rate etc. (hoje só sabemos ler).
- Dead Zone.
- DKS com mais de uma ação, para entender o resto do registro.
- Troca de perfil onboard.

## Leitura em páginas (como o site ao conectar — captura-01)

Os mesmos comandos de leitura de uma tecla aceitam várias teclas por página. As teclas vão na ordem do site (`paginas(n)`), com `nPag` e `pag` no cabeçalho. A resposta é a resposta de uma tecla, repetida para cada tecla da página.

| Comando | Lê | Teclas por página | Bytes por tecla na resposta |
|---|---|---|---|
| `83 CAM` | função da tecla (camada 0, 1 ou 2) | 9 | 6: tecla(2) + código(4) |
| `93 00` | acionamento | 11 | 5: tecla(2) + passos(2) + 00 |
| `99 00` | Rapid Trigger | 7 | 8: tecla(2) + ligado + pressionar(2) + soltar(2) + 00 |

**Resultado no K767 pelo receptor:** a leitura completa caiu de cerca de 25 s (3 pedidos por tecla) para **3,8 s**, com o resultado idêntico, conferido em 1.147 valores.
