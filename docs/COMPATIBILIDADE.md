# Plano de compatibilidade com outros teclados

Objetivo: o app passar a funcionar com outros teclados Redragon que hoje só podem ser configurados pelo driver web, sem nunca enviar a um teclado um comando que não tenha sido verificado nele.

## 1. Quem é candidato

A linha de teclados magnéticos (Hall Effect) da Redragon passou a usar o driver no navegador, além ou no lugar do programa para Windows. Exemplos citados pela própria Redragon e por lojas: **K617 Fizz HE**, **K618 Horus HE**, **K673 Ucal HE**, **K683**, **K709 HE**, **K745 Antonium HE**, **K753 Venom HE**, **K769 Nubula HE** e o **K767**, que já é suportado.

O que torna um teclado candidato:

| Sinal | Como verificar |
|---|---|
| Configurado pelo driver web (WebHID) | Abre num site `*.redragonzone.com` e conecta pelo Chrome |
| Mesmo fabricante da eletrônica | Vendor ID USB **`372E`** (o K767 usa o receptor `372E:106C`) |
| Mesma interface de configuração | Coleção HID *vendor-defined* `usagePage 0xFF60`, `usage 0x61`, report `0x09` de 19 bytes |

Teclados que atendem aos três sinais provavelmente falam o mesmo protocolo: o transporte em quadros, a mensagem de 64 bytes e os comandos `03`, `04`, `05`, `12`, `13`, `16` e `19`. Mesmo assim, cada modelo precisa ser confirmado antes de receber gravações.

## 2. O que muda de um modelo para outro

Pelo que se vê no K767, a diferença costuma estar em:

1. **IDs USB:** receptor 2.4G, cabo e Bluetooth costumam ter PIDs diferentes.
2. **Layout:** quantidade de teclas, posição e o **índice** de cada tecla (`KK KK`). Esta é a maior diferença entre modelos.
3. **Recursos:** com ou sem RGB por tecla, Mural, bateria, camada Fn1, 8 kHz, quantidade de perfis.
4. **Limites:** curso máximo (3,4 mm ou 3,5 mm), faixa da zona morta, quantidade de macros e memória para elas.
5. **Padrões de fábrica** de cada camada, usados no "Restaurar padrão".

## 3. Mudanças no app

### 3.1 Perfis de modelo
Tudo o que hoje é fixo para o K767 passa a vir de um arquivo por modelo, em `app/src/modelos/<modelo>.json`:

```json
{
  "nome": "K767-WL-M",
  "ids": [{ "vid": "372E", "pid": "106C", "conexao": "2.4G" }],
  "layout": "k767.mjs",
  "recursos": ["rgb", "rgb-por-tecla", "mural", "bateria", "fn1", "monitor", "perfis-3", "polling-8k"],
  "limites": { "cursoMaxMm": 3.5, "zonaMortaMaxMm": 0.5, "macrosBytes": 4096 },
  "comandosVerificados": ["gravar-luz", "gravar-atuacao", "..."],
  "padraoCamadas": "k767-camadas.mjs"
}
```

- O app escolhe o perfil pelo VID/PID na hora de conectar.
- Abas e controles aparecem só para os recursos do perfil.
- A lista de comandos permitidos passa a ser **por modelo**: um comando só é liberado para um modelo depois de verificado nele.

### 3.2 Modo de reconhecimento (só leitura)
Quando conectar um teclado `372E` que não tem perfil, o app:
1. avisa que o modelo ainda não é suportado;
2. oferece, com o consentimento da pessoa, uma **leitura de reconhecimento**, que usa só comandos de leitura (bateria, iluminação, uma página de teclas);
3. gera um arquivo `reconhecimento-<pid>.json` com as respostas, para anexar a uma *issue* no GitHub.

Nenhuma gravação é liberada nesse modo.

### 3.3 Kit de contribuição
Para quem quiser trazer um modelo novo:
- o script `ferramentas/captura-webhid.js`, que grava o que o driver web troca com o teclado, e um guia passo a passo, uma mudança por vez;
- `ferramentas/decodificar.py`, que transforma a captura em mensagens legíveis;
- um teste automático por modelo, que compara byte a byte o que o app gera com o que o driver web enviou;
- um modelo de *issue* chamado "Novo teclado", com a lista do que capturar.

### 3.4 Regras de segurança, valendo para qualquer modelo
- Nunca há atualização de firmware, modo bootloader nem "restaurar padrão de fábrica" sem uma captura dedicada.
- A gravação só é liberada depois da verificação byte a byte com a captura daquele modelo.
- Valores fora da faixa vista no driver web são bloqueados.
- A primeira gravação de cada tipo pede confirmação.

## 4. Etapas

| Etapa | Entrega | Depende de alguém com o teclado? |
|---|---|---|
| 1 | Separar o que é do K767 (layout, limites, padrões) em um perfil de modelo | Não |
| 2 | Modo de reconhecimento e geração do arquivo para *issue* | Não |
| 3 | Guia de contribuição, modelo de *issue* e teste por modelo | Não |
| 4 | K767 **com cabo** (outro PID) | Sim (o próprio K767). Em andamento: o PID `105B` já é reconhecido (`app/src/protocolo/conexoes.json`); falta capturar o formato do cabo |
| 5 | Primeiro modelo novo, a partir da captura de um voluntário | Sim |
| 6 | Página no README com a tabela de modelos e o status de cada recurso | Não |

## 5. Riscos
- **Firmware diferente com o mesmo comando:** um mesmo byte pode significar outra coisa em outro modelo. Por isso as gravações nunca são liberadas por semelhança, só por captura.
- **Marca registrada:** o projeto não usa logotipos nem arte da Redragon, e o README deixa claro que não é um produto oficial.
- **Sem acesso aos teclados:** o avanço depende de voluntários. O modo de reconhecimento e o kit de contribuição existem para reduzir esse trabalho.

## Situação (versão 0.11)

- **Catálogo:** todos os modelos do driver web oficial estão em `app/src/teclado/modelos.json`, com 64 identificadores. Ele é gerado por `ferramentas/modelos-do-site.mjs` a partir dos arquivos do site, desembaralhados com `ferramentas/desofuscar-modelos.mjs`.
- **Reconhecimento:** o app pergunta o modelo ao teclado com o comando `82 01`. O seu K767-WL-M(PT) responde `0x12000000001f`.
- **Testado:** só o K767-WL-M(PT). Os outros modelos ficam liberados, com confirmação no primeiro envio de cada comando.
