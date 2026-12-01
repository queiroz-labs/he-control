<p align="center"><img src="app/build/icone/icone.svg" width="96" alt="HE Control"></p>

<h1 align="center">HE Control</h1>

<p align="center">Configure seu teclado magnético e seu headset sem depender do driver web — offline, no Windows.</p>

---

Alguns teclados magnéticos (Hall Effect) só podem ser configurados por um site, com o navegador conectado ao teclado. Sem internet, sem o site no ar ou fora do Chrome, não há como mudar nada. O **HE Control** é um programa para Windows que faz essas configurações direto no teclado, sem internet.

> **Projeto independente e não oficial.** Não tem relação com a Redragon nem com os fabricantes dos teclados. Use por sua conta e risco. Os nomes de produtos citados pertencem a seus donos e aparecem só para indicar compatibilidade.

## Compatibilidade

| Dispositivo | Situação |
|---|---|
| Redragon **K767-WL-M** (receptor 2.4G) | Suportado |
| Redragon K767-WL-M com cabo | Suportado (lê e grava; Mural ainda só pelo receptor) |
| Redragon K767-WL-M via Bluetooth | Reconhecido, com bateria (o Bluetooth do teclado não permite configurar) |
| Redragon **H510 Zeus** (headset) | Volume, mudo, equalizador (via Equalizer APO) e som espacial (via Windows Sonic) |
| Outros teclados magnéticos com driver web | Em estudo — veja [docs/COMPATIBILIDADE.md](docs/COMPATIBILIDADE.md) |

## Recursos (K767-WL-M)

- **Iluminação:** os 20 efeitos, cor, brilho e velocidade; cor por tecla no Modo personalizado.
- **Mural:** pinte as teclas em tempo real, com efeitos animados e **modo música** (espectro, pulso no grave, arco-íris), que reage ao som do computador.
- **Atuação e Rapid Trigger** por tecla, com passos de 0,005 mm, e **zona morta** superior e inferior.
- **Feedback visual:** profundidade de cada tecla em tempo real, com gráfico.
- **Remapeamento** nas camadas padrão, Fn e Fn1: teclas comuns, multimídia, mouse, atalhos do Windows, combinações e funções de iluminação.
- **Teclas avançadas:** SOCD (4 modos), DKS (incluindo disparo contínuo), MPT, MT, TGL e FIM.
- **Macros:** várias macros, com modificadores, atraso por ação e três modos de repetição.
- **Bateria:** porcentagem e estado de carga atualizados sozinhos, também visíveis ao passar o mouse no ícone da bandeja.
- **Funções básicas:** modo Mac, bloqueio da tecla Win, calibração adaptativa, baixo consumo, hibernação e taxa de retorno de 125 a 8000 Hz.
- **Perfis:** os 3 perfis da memória do teclado e perfis ilimitados salvos no computador, que guardam teclado, Mural, macros e equalizador.

A lista completa, com o que já foi testado, está em [docs/RECURSOS.md](docs/RECURSOS.md).

## Instalação

1. Baixe a versão mais recente em **Releases**:
   - `HE Control Setup x.y.z.exe`: instalador, cria atalho na área de trabalho.
   - `HEControl-portatil-x.y.z.exe`: versão portátil, não precisa instalar.
2. O Windows pode avisar "O Windows protegeu o computador", porque o programa não tem assinatura digital paga. Clique em **Mais informações → Executar assim mesmo**.
3. **Feche o driver web** no navegador, se estiver aberto: os dois não devem usar o teclado ao mesmo tempo.
4. No app, clique em **Conectar teclado** e depois em **Ler configuração do teclado**.

Fechar a janela mantém o app ativo na bandeja do sistema; para encerrar, use **Sair** no menu do ícone.

### Equalizador do headset
O equalizador usa o [Equalizer APO](https://sourceforge.net/projects/equalizerapo/), gratuito e de código aberto. Instale-o, marque o dispositivo "Alto-falantes (USB Audio Device)" e reinicie o Windows. Detalhes em [docs/HEADSET-H510.md](docs/HEADSET-H510.md).

## Segurança

- **Lista de comandos permitidos:** o app só envia comandos verificados byte a byte contra capturas do driver web. Valores fora da faixa são bloqueados antes de sair do computador.
- **Atualização de firmware, modo bootloader e restauração de fábrica não existem no app.**
- A primeira vez que cada tipo de comando é usado, o app mostra os bytes e pede confirmação.
- Tudo funciona offline. O único acesso à internet é o botão **Verificar atualizações** (em Configurações), que consulta a página de versões do projeto no GitHub só quando clicado.

## Compilar a partir do código

Requisitos: Windows 10/11 e [Node.js](https://nodejs.org/) 20 ou mais recente.

```powershell
cd app
npm install
npm test          # testes: comparam o que o app gera com as capturas do driver web
npm start         # abre o app
npm run dist      # gera o instalador e a versão portátil em app\dist
```

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `app/` | O programa (Electron): interface, protocolo, testes |
| `docs/` | Protocolo documentado, recursos, headset, compatibilidade e guia de captura |
| `capturas/` | Capturas do driver web usadas pelos testes |
| `ferramentas/` | Script de captura para o navegador e decodificador das capturas |

## Contribuir

Tem um teclado magnético que só é configurado pelo navegador? Dá para ajudar a trazê-lo para o HE Control:

1. Siga [docs/CAPTURA.md](docs/CAPTURA.md) para gravar o que o driver web envia, uma mudança por vez.
2. Abra uma *issue* com o modelo do teclado, os IDs USB e as capturas.

Veja o plano em [docs/COMPATIBILIDADE.md](docs/COMPATIBILIDADE.md).

## Licença

[GPL-3.0](LICENSE). Você pode usar, estudar, modificar e redistribuir; versões modificadas distribuídas também precisam ter o código aberto sob a mesma licença.

---

## English summary

**HE Control** is an unofficial, offline Windows app to configure magnetic (Hall Effect) keyboards that otherwise can only be set up through a browser-based web driver. It currently supports the **Redragon K767-WL-M** (lighting, per-key Mural with a music mode, actuation, Rapid Trigger, dead zones, remapping on 3 layers, SOCD/DKS/MPT/MT/TGL/FIM, macros, polling rate, onboard profiles) and the **Redragon H510 Zeus** headset (volume, mute, EQ via Equalizer APO).

Every command the app sends was reverse-engineered from captures of the official web driver and is verified byte-for-byte by automated tests; firmware update and bootloader commands are never implemented. Contributions for other keyboards are welcome — see [docs/COMPATIBILIDADE.md](docs/COMPATIBILIDADE.md) (Portuguese). Licensed under GPL-3.0. Not affiliated with Redragon.
