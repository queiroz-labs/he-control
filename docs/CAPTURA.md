# Como capturar o protocolo de um teclado

Guia para quem quer ajudar a trazer um teclado novo (veja `COMPATIBILIDADE.md`). O processo grava o que o driver web troca com o teclado, uma mudança por vez.

## Etapa A: Backup (faça primeiro)
1. Abra no Chrome: https://30112cz.redragonzone.com/keyboard e conecte o teclado.
2. Passe por **todas** as telas: atuação, Rapid Trigger, DKS, Snap Tap/SOCD, teclas, macros e RGB.
3. Em cada tela, tire um print com **Win + Shift + S** e salve na pasta `backup-configuracoes`.
4. **Não mude nada ainda.**

## Etapa B: Ligar a captura
1. Na página do site, aperte **F12** e clique na aba **Console**.
2. Abra o arquivo `ferramentas/captura-webhid.js` no Bloco de Notas, aperte **Ctrl + A** e depois **Ctrl + C**.
3. Clique na parte de baixo do Console, aperte **Ctrl + V** e depois **Enter**.
   - Se o Chrome avisar que não deixa colar, digite `allow pasting` (ou `permitir colar`), aperte Enter e cole de novo.
4. Vai aparecer um painel preto no canto inferior direito, escrito **Captura WebHID**, e uma mensagem verde no Console.

> Se ao mudar algo no site o contador de registros continuar em 0: no topo do Console há uma caixinha escrita **top**. Clique nela, escolha a outra opção (algo com `aula-sub-app` ou `beiying-sub-app`) e cole o script de novo.

## Etapa C: Uma mudança por vez
Para **cada** item da lista abaixo:
1. Escreva no painel o que você vai fazer (exemplo: `brilho 100 para 50`) e clique em **Marcar**.
2. Faça **só essa** mudança no site (e clique em salvar/aplicar, se o site pedir).
3. Espere 2 segundos e clique em **Baixar log**. O arquivo vai para a pasta Downloads.
4. Clique em **Limpar** e passe para o próximo item.

Lista (anote o valor de antes e o de depois):
1. `conexao` — logo depois de colar o script, recarregue a lista de dispositivos ou reconecte o teclado no site
2. `bateria` — abra a tela onde aparece a bateria
3. `atuacao tecla W de X para Y` — mude o ponto de acionamento **de uma tecla só**
4. `atuacao tecla W de Y para Z` — mude de novo, outro valor
5. `rapid trigger ligar`
6. `rapid trigger pressionar X para Y`
7. `rapid trigger soltar X para Y`
8. `dks` — configure um DKS simples em uma tecla
9. `socd ligar A e D`
10. `remap caps lock para ctrl`
11. `macro curta` — grave uma macro de 2 teclas
12. `rgb efeito X para Y`
13. `rgb cor vermelho para azul`
14. `rgb brilho X para Y`
15. `rgb velocidade X para Y`

**Não use** nenhuma opção de atualização de firmware.

## Etapa D: Me mandar
Mova os arquivos `captura-*.json` da pasta Downloads para a pasta `capturas` deste projeto e me avise. Depois, se quiser, volte as configurações pelo site usando os prints do backup.
