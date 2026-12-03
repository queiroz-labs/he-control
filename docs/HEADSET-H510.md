# Headset Redragon H510 Zeus: o que dá para controlar

Investigação de 28/11/2026, só com leituras: nada foi enviado ao headset.

## Resposta curta
**O headset em si não tem nada configurável pelo USB.** O equalizador, o 7.1 e os efeitos de microfone são processados **no Windows**, pelo driver da C-Media, e não dentro do headset.

## O que foi encontrado

| Item | Detalhe |
|---|---|
| Chip | C-Media **CM108B** (`0D8C:0012`), um chip de áudio USB simples, sem processador de efeitos |
| Driver de áudio | `CMUAC.sys` v8.1.12.26 (C-Media), do pacote "Redragon Gaming Headset Driver" 1.00.0019, **já instalado** |
| Efeitos | `CMEFFECTAPO.dll`, um efeito de áudio do Windows (APO) |
| Painel oficial | `C:\Program Files\Redragon Gaming Headset Driver\CPL\FaceLift_x64.exe` ("Xear Audio Center"), que abre junto com o Windows |
| Interface HID | Consumer Control (página 0x0C): botões de volume e mudo (entrada de 5 bytes) e **1 report de saída de 4 bytes** |

### Funções do painel (todas de software, no APO)
- Equalizador de 10 faixas, com perfis
- Xear Surround Headphone (7.1 virtual) e Xear Surround Speakers
- Dynamic Bass / Flex Bass, Smart Volume, Audio Brilliant
- Microfone: Voice Clarity (redução de ruído), Magic Voice, AEC (cancelamento de eco), Beam Forming

### Onde as configurações ficam
Na configuração de efeitos do Windows de cada saída de áudio (registro `MMDevices\Audio\...\FxProperties`):
- Alto-falantes (USB Audio Device): 46 valores
- Microfone: 41 valores

## Equalizer APO: desmarcar "Use original APO"
Visto em 02/12/2026: com o Equalizer APO no padrão, filmes com som 5.1 (Stremio) saíam de um lado só e com chiado. Na TV e no YouTube estava normal.
- **Causa:** o Equalizer APO chama junto o APO original da C-Media (`CMEFFECTAPO.dll`), que estraga o som de 6 canais. Isso acontece mesmo com "Disable all effects" marcado.
- **Correção:** no Configurator, marque **Troubleshooting options** e desmarque **Use original APO** (Pre-mix e Post-mix). Depois reinicie o PC.
- **Configurator:** sem `QT_PLUGIN_PATH` apontando para a pasta `qt`, ele não abre ("no Qt platform plugin"). O botão **Configurar** do app já faz isso.
- **config.txt:** o app tira o exemplo do instalador (−6 dB e `example.txt`). O original fica em `config.txt.antes-redragon`.

## Segurança
- O report de saída HID de 4 bytes, nos chips CM108, controla pinos internos e pode **gravar na memória EEPROM** do chip. **Proibido mexer.** O painel oficial não usa esse report para os efeitos.

## Opções para a aba "Headset" do app
1. **Usar os efeitos do driver C-Media.** Capturo o que muda em `FxProperties` quando você altera cada opção no Xear Audio Center, com o mesmo método do teclado: uma mudança por vez. O app grava esses mesmos valores. O driver continua instalado (ele funciona offline), mas o painel oficial deixa de ser necessário. *Risco: a gravação precisa de permissão de administrador, e o efeito pode só valer depois de reiniciar o áudio.*
2. **Equalizer APO** (open source, offline): equalizador próprio com perfis, independente da C-Media. Não tem o 7.1 "Xear". Para o 7.1, dá para usar o **Windows Sonic**, que já vem no Windows.
3. **Só o básico do Windows:** volume, mudo, nível do microfone e "ouvir este dispositivo" (retorno do microfone).
