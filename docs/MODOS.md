# Modos prontos

Um clique na barra **Modo**, ou no menu **Modo** do ícone da bandeja, ajusta o teclado K767 e o fone H510 para cada situação. As definições ficam em `app/src/modos/modos.mjs`.

## Antes de usar

- **Perfil de segurança:** na primeira vez que um modo é aplicado com o teclado conectado, o app salva o perfil **`antes-dos-modos`** com a configuração anterior. Para voltar a ela, escolha esse perfil em "perfis" e clique em **Aplicar**.
- **Teclado:** é ajustado pelo **cabo ou pelo receptor 2.4G**. Pelo Bluetooth só o fone muda, porque o teclado não tem interface de configuração no Bluetooth.
- **Só o que muda é enviado:** aplicar o mesmo modo duas vezes não grava nada.
- **Confirmação:** o primeiro envio de cada tipo de comando, em cada modo de conexão, continua pedindo confirmação.
- **O modo não mexe em:** volume da saída do fone, teclas avançadas (SOCD/DKS…), macros e remapeamento.

## O que cada modo faz

| | CS2 (FPS) | Imersivo | Padrão | Filmes | Música |
|---|---|---|---|---|---|
| WASD | 0,30 mm; Rapid Trigger 0,05/0,05; zona morta 0,05/0,05 | 0,8 mm; RT 0,15/0,15 | 1,2 mm | 1,5 mm | 1,2 mm |
| Espaço, Ctrl, Shift | 0,5 mm; RT 0,10 | 1,0 mm | 1,2 mm | 1,5 mm | 1,2 mm |
| 1–5, Q E R F G C X Z B Tab | 1,0 mm, sem RT | 1,2 mm | 1,2 mm | 1,5 mm | 1,2 mm |
| Demais teclas | 1,5 mm | 1,2 mm | 1,2 mm | 1,5 mm | 1,2 mm |
| Taxa de retorno | 8000 Hz | 1000 Hz | 1000 Hz | 1000 Hz | 1000 Hz |
| Bloqueio da tecla Win | sim | sim | não | não | não |
| Economia de energia | não | não | não | sim | não |
| Luz | WASD, Espaço, Ctrl e Shift vermelhos; 1–5 e utilitários laranja; resto branco fraco | amarelo com WASD ciano | roxo fixo | âmbar bem fraco | luz no ritmo da música (Mural "espectro"), pelo cabo ou pelo receptor |
| EQ do fone | CS2 (passos) | Imersivo | Plano | Filmes | Música |
| Microfone | ligado | mudo | ligado | mudo | mudo |
| Som espacial (Windows Sonic) | **desligar** | ligar | tanto faz | ligar | desligar |

## Por quê

### CS2
- **Acionamento curto e Rapid Trigger 0,05 mm em WASD:** o contra-strafe para e volta a andar quase na hora, e a mira fica precisa logo depois.
- **Zona morta de 0,05 mm:** evita disparos falsos com um acionamento tão curto.
- **Números e utilitários em 1 mm, sem RT:** evita comprar, trocar ou dropar arma sem querer.
- **Demais teclas em 1,5 mm:** evita toques acidentais.
- **8000 Hz:** menor atraso. Gasta mais bateria no receptor; pelo cabo não faz diferença.
- **Win bloqueado:** não minimiza o jogo no meio da partida.
- **Sem SOCD (Snap Tap):** a Valve proíbe SOCD por hardware nos servidores oficiais e pode expulsar da partida. Rapid Trigger é permitido.
- **EQ "CS2 (passos)":** corta o grave (explosões e ruído do mapa) e realça 2–8 kHz (passos, recarga, troca de arma).
- **Som espacial desligado:** o CS2 já tem HRTF próprio, e os dois juntos atrapalham a direção do som.

### Imersivo (história, mundo aberto, Cyberpunk…)
- **Movimento:** suave, com algum Rapid Trigger.
- **Resto do teclado:** confortável.
- **EQ "Imersivo":** curva em V, como cinema.
- **Som espacial:** ligado, para o ambiente 3D.
- **Microfone:** mudo, porque é jogo de um jogador só.

### Padrão
Uso do dia a dia. É a configuração lida no seu teclado em 01/12/2026: 1,2 mm, roxo fixo e EQ plano.

### Filmes
- **Luz quase apagada:** não incomoda no escuro.
- **Teclas mais fundas:** evitam pausar ou avançar sem querer.
- **Economia de energia:** ligada.
- **EQ "Filmes":** diálogos mais claros.
- **Som espacial:** ligado.

### Música
- **Luz:** reage ao som, pelo cabo ou pelo receptor. O app precisa ficar aberto, porque é ele que transmite as cores.
- **EQ "Música":** ligado.

## Limites
- **Taxa de retorno:** ao mudar, o teclado se reconecta no USB por cerca de 1 s. Os modos gravam a taxa por último.
- **O app não liga nem desliga o som espacial.** O Windows não oferece um jeito público de fazer isso. O modo mostra o que fazer e um botão que abre a configuração.
- **O EQ precisa do Equalizer APO** instalado, com o H510 ("USB Audio Device") marcado no Configurator.

## Microfone na tecla Home (versão 0.10)

Para ligar: aba **Headset** → **"Usar a tecla Home do teclado para mutar o microfone"**.

- **Como funciona:** a Home é gravada no teclado como **F24**, uma tecla que nenhum programa usa. O app escuta F24 em qualquer lugar.
- **O que muta:** cada aperto **muta ou ativa o microfone do H510 no Windows**, então vale para Discord, jogos e qualquer outro programa. Tire o atalho da Home do Discord, se ele usava.
- **A luz:** a Home fica **verde** com o mic ativo e **vermelha** com o mic mudo, em todos os modos. No Música, a cor da Home é desenhada em cada quadro do Mural.
  - Por isso, o Padrão e o Filmes passaram a usar cores por tecla (com a mesma aparência de antes).
  - A cada troca, o teclado inteiro é regravado em 8 páginas, que é o formato aceito pelo cabo.
- **Modos:** cada modo ainda define o mic ao ser aplicado (o Imersivo muta, o CS2 ativa). Depois disso, a Home troca quando você quiser.
- **Mudo mudado por fora:** se você mutar pelas configurações do Windows, a cor se corrige em até 15 s.
- **Pelo Bluetooth:** a Home continua mutando, mas a cor só muda pelo cabo ou pelo receptor.
- **Desligar:** desmarcar a caixa devolve a Home ao normal.

## Troca automática de modo (versão 0.10)

Fica em **Configurações (⚙) → Troca automática de modo**.

- **Regras:** cada regra liga um programa (`.exe`) a um modo.
  - **aberto:** troca enquanto o programa estiver rodando. Serve para jogos.
  - **em foco:** troca só enquanto a janela dele estiver na frente. Serve para o Spotify e outros programas que ficam abertos o tempo todo.
- **Sugeridas:** `cs2.exe` → CS2; `Cyberpunk2077.exe` → Imersivo; `Spotify.exe` (em foco) → Música. Para acrescentar um programa, abra-o e escolha na lista "programa aberto agora".
- **Ao fechar o programa:** **volta ao modo de antes**.
- **Duas regras valendo ao mesmo tempo:** vale a de cima.
- **Troca feita à mão:** é respeitada até um programa da lista abrir ou fechar.
- **Privacidade:** tudo acontece no PC. O app só lê a lista de programas abertos (`tasklist`) e qual janela está em foco.
- **Onde fica salvo:** `automatico.json`, na pasta de dados do app.

## Meus modos (versão 0.10)

O botão **+** na barra **Modo** abre o formulário.

- **Ponto de partida:** o formulário começa copiando um modo existente, por exemplo o CS2.
- **O que dá para ajustar:**
  - acionamento, Rapid Trigger e zona morta para cada grupo (WASD; Espaço, Ctrl e Shift; números e utilitários; demais teclas);
  - luz (cor por grupo, efeito do teclado ou no ritmo da música) e brilho;
  - taxa de retorno, Win bloqueado e economia de energia;
  - EQ (uma predefinição ou o equalizador como está na aba Headset), microfone e som espacial.
- **Onde aparecem:** na barra, no menu da bandeja e na troca automática.
- **Editar ou apagar:** pelo **✎** ao lado do modo. Os 5 modos prontos não mudam, mas servem de base.
- **Onde fica salvo:** `modos-meus.json`, na pasta de dados do app. Valores fora dos limites do teclado são recusados com aviso.
