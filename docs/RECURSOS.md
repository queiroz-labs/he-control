# Recursos suportados — K767-WL-M

Comparação com o driver web oficial. Cada recurso só entra no app depois de ter o protocolo documentado em `PROTOCOLO-K767.md`, ser verificado byte a byte contra uma captura do driver web e ser testado num teclado real.

Legenda: ✅ no app e testado no teclado · 🟡 no app, falta testar no teclado · 🔍 falta capturar · ⛔ fora do app por segurança

## Iluminação
| Função do site | Status |
|---|---|
| Efeitos padrão: Steady e Spinning Windmill | ✅ |
| Os outros 18 efeitos padrão | ✅ troca testada em 29/11; cor/brilho/velocidade capturados (mesmo formato em todos, cada efeito guarda os seus) 🟡 |
| Cor, cor aleatória, brilho, velocidade | ✅ |
| Music Rhythm (luz com a música) | ✅ funciona com o WebEnfTool (testado em 29/11). Quem manda as luzes é o WebEnfTool, direto ao teclado (~12 msg/s); o site só escolhe o modo. No app: ✅ modo música próprio (espectro, pulso no grave, arco-íris), sem o WebEnfTool, testado em 29/11 |
| **Mural** (cor por tecla ao vivo) | ✅ testado no teclado em 29/11 (vermelho por 5 s, 33 quadros, depois preto). Modos: pintura, arco-íris, respiração. Imagem, vídeo e espelhar a tela: próximo passo (além do site) |
| Custom Mode (cores por tecla) | ✅ testado em 29/11 (G vermelha e apagada); limpar todas 🟡 |

## Teclas
| Função do site | Status |
|---|---|
| Remapear na camada padrão | ✅ |
| Camadas Fn e Fn1 | ✅ Fn1 testada em 29/11 (G → Volume + → restaurada); camada Fn usa o mesmo comando 🟡 |
| Combinação de teclas | ✅ formato [00, modificadores, tecla, tecla] capturado (25 atalhos do site) e combinação montada à mão testada em 29/11 (Ctrl+Shift+A) |
| Teclas de mídia, sistema, atalhos e iluminação | ✅ todas as do site capturadas (13 de mídia, 5 do mouse, 25 atalhos, brilho da tela, 15 de luz, Fn1); Play/Pause testado em 29/11 |
| Modo Windows/Mac do remapeamento | 🔍 |
| SOCD: 4 modos (última tecla, absoluta 1ª/2ª, neutro) | ✅ "absoluta 1ª" testado em 29/11; os outros usam o mesmo comando |
| DKS completo (4 ações, 4 pontos) | ✅ testado em 29/11, inclusive disparo contínuo |
| MPT (Multi-Point Trigger) | ✅ testado em 29/11 |
| MT (tocar/segurar), TGL (alternar), FIM (ao soltar) | ✅ testadas em 29/11 |

## Macros
| Função do site | Status |
|---|---|
| Gravar, ligar à tecla, apagar (1 macro) | ✅ |
| Várias macros, atraso por ação, Ctrl/Shift/Win dentro da macro, 3 tipos de repetição | ✅ testado em 29/11 (2 macros em 2 páginas, ligada à G ×3, apagadas) |
| Importar e modelos de macro | 🟡 o app guarda as macros localmente e nos perfis; modelos prontos ainda não |

## Eixo magnético
| Função do site | Status |
|---|---|
| Ponto de acionamento por tecla | ✅ |
| Rapid Trigger (pressionar/soltar) | ✅ |
| Dead Zone superior/inferior | ✅ testada em 29/11 (G ligada 0,135/0,125 e desligada) |
| Ajuste do eixo (tipo de switch) | 🔍 não capturado: não dá para saber o switch atual para desfazer com segurança |
| Calibração de botões | 🔍 precisa de você apertando as teclas |
| **Feedback visual** (profundidade em tempo real) | ✅ testado em 28/11 (W 3,55 mm, A 3,54 mm) |

## Funções básicas e aparelho
| Função do site | Status |
|---|---|
| Mac Mode, Win Lock, Hibernação, Calibração adaptativa, Otimização de combo, Baixo consumo | ✅ no app; Win Lock e hibernação testados no teclado em 29/11 (os outros usam o mesmo comando) |
| Polling Rate | ✅ 125 a 8000 Hz capturados; 1000, 2000 e 8000 testados em 29/11 |
| Bateria | ✅ |
| Versão do firmware | 🔍 (recapturar o pedido inteiro) |
| Perfis onboard (1, 2, 3) | ✅ troca 1 → 2 → 1 testada em 29/11 |
| Gerenciamento de configuração | ⛔ "ativar" restaura o padrão de fábrica e reinicia o teclado; o app usa perfis em arquivo |
| Atualização de firmware | ⛔ nunca |
| Restaurar padrão de fábrica | ⛔ só com confirmação explícita e captura dedicada |

## Recursos próprios do app
- ✅ **Modos prontos** (CS2, Imersivo, Padrão, Filmes, Música) que ajustam teclado e fone com um clique, pela barra ou pela bandeja — ver [MODOS.md](MODOS.md)
- 🟡 Troca automática de modo pelo programa aberto ou em foco, "Meus modos" e mic na tecla Home — ver [MODOS.md](MODOS.md)
- Histórico/gráfico de pressionamento por tecla e estatísticas de uso
- Exportar e importar tudo num arquivo só (teclado + headset)
- Aba do headset: ✅ volume (18→20→18 %) e mudo do fone e do microfone testados em 29/11; 🟡 equalizador de 10 faixas para o Equalizer APO (falta instalar o APO) e atalhos para o Windows Sonic
- Instalador `.exe` e versão portátil: ✅ gerados (v0.6.0)
- Ícone próprio (tecla + fone), sem marca da Redragon: ✅ no app, no instalador e no atalho (v0.6.0)
