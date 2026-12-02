<p align="center"><img src="app/build/icone/icone.svg" width="96" alt="HE Control"></p>

<h1 align="center">HE Control</h1>

<p align="center">Configure seu teclado magnético Redragon e o headset H510 — sem navegador, sem internet.</p>

> Projeto independente, sem relação com a Redragon. Use por sua conta e risco.

## Teclados

Todos os modelos do driver web oficial da Redragon. O app reconhece o modelo sozinho.

| Modelo | Situação |
|---|---|
| **K767-WL-M (PT)** | ✅ testado — cabo, receptor 2.4G e Bluetooth (só bateria) |
| K767-WL-M, M68PRO, RS82 PRO, K784-WL, K710-WL, AreoX 61, AreoX 68 | 🟡 não testado |
| Outras placas do site (7258, 7268, 7445, 7446, 7556, 7626, 7631, 7644, 7645, 7655, 7659, 7676, 7686, 7689, 7692, 7694, 7695, 7709, 7745, 7751, 7754, 7755, 7775, 7783, 7787, 7808, 7813, 7822, 7833, 7858) | 🟡 não testado |

Testou um modelo 🟡? Conte numa *issue* se funcionou.

**Headset:** Redragon H510 Zeus — volume, mudo, equalizador ([Equalizer APO](https://sourceforge.net/projects/equalizerapo/)).

## O que faz

- Iluminação, cores por tecla e Mural no ritmo da música
- Acionamento, Rapid Trigger e zona morta por tecla
- Remapear teclas, SOCD, DKS, macros
- **Modos prontos** (CS2, Imersivo, Filmes, Música…) para teclado e fone, e os seus próprios
- Troca de modo sozinha ao abrir um jogo
- Tecla Home muta o microfone (verde/vermelha)

## Instalar

1. Baixe em **Releases**: o instalador ou a versão portátil.
2. Se o Windows avisar, clique em **Mais informações → Executar assim mesmo**.
3. Feche o driver web no navegador antes de abrir o app.

## Segurança

- Só envia comandos conferidos contra capturas do driver oficial.
- Sem atualização de firmware nem restauração de fábrica.
- Pede confirmação no primeiro envio de cada comando.
- Funciona offline.

## Compilar

```powershell
cd app
npm install
npm test
npm start
npm run dist
```

## Licença

[GPL-3.0](LICENSE)

---

**English:** unofficial offline Windows app for Redragon magnetic keyboards (every model of the official web driver) and the H510 headset. Not affiliated with Redragon.
