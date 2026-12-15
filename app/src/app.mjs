import { Transporte, TransporteCabo } from './protocolo/transporte.mjs';
import * as K from './protocolo/k767.mjs';
import { TECLAS, porIndice, posicoesMural } from './teclado/teclas.mjs';
import { resolverModelo, ativarModelo, UUID_K767 } from './teclado/modelos.mjs';
import { paginas, CAMADAS_ORIGINAIS } from './teclado/camadas.mjs';
import { bandas, GanhoAutomatico, quadroMusica } from './mural/musica.mjs';
import { FAIXAS_HZ, PREDEFINICOES, LIMITE_DB, gerarConfig, guidDoId } from './headset/eq.mjs';
import * as Modos from './modos/modos.mjs';
import { decidirModo, limparRegras, REGRAS_SUGERIDAS } from './modos/automatico.mjs';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(' ');
const S = window.sistema;

// ---------------- Estado ----------------
const estado = {
  dev: null, tr: null, conexao: null, modelo: null,   // modelo: { uuid, nome, testado, ... } (lido com 82 01)
    // conexao: item de conexoes.json (modo, nome, config)
  luz: { efeito: 0x0f, modoCor: 7, r: 255, g: 0, b: 0, brilho: 12, velocidade: 1 },
  teclas: {},            // k -> { atuacao, rapid: {ligado, pressionar, soltar}, codigo }
  avancadas: [],        // teclas com função avançada
  avDetalhe: {},        // k -> leitura interpretada
  cores: {},            // k -> [r,g,b] do Modo personalizado
  polling: null, perfil: null,
  funcoes: {},           // modoMac, bloqueioWin, ... -> valor lido do teclado
  lido: false,
  sel: new Set(),
  confirmados: {},
  macro: [],
};

// ---------------- Avisos e log ----------------
let tAviso;
function avisar(texto, erro = false) {
  const a = $('#aviso'); a.textContent = texto; a.className = 'aviso' + (erro ? ' erro' : ''); a.hidden = false;
  clearTimeout(tAviso); tAviso = setTimeout(() => (a.hidden = true), erro ? 8000 : 3500);
}
let bufLog = '';
function registrar(tipo, u8) {
  const linha = `${new Date().toISOString()} ${tipo.padEnd(9)} ${hex(u8)}\n`;
  bufLog += linha;
  const pre = $('#log'); pre.textContent = (pre.textContent + linha).slice(-20000); pre.scrollTop = pre.scrollHeight;
}
const gravarLog = () => { if (bufLog) { S.anexarLog(bufLog); bufLog = ''; } };
setInterval(gravarLog, 2000);
window.addEventListener('beforeunload', gravarLog);

// ---------------- Envio com confirmação do 1º uso ----------------
const DESCRICOES = {
  'ler-bateria': 'Ler o nível da bateria.', 'ler-modelo': 'Ler o modelo do teclado.', 'ler-luz': 'Ler a configuração de iluminação.',
  'ler-atuacao': 'Ler o ponto de acionamento de uma tecla.', 'ler-rapid': 'Ler o Rapid Trigger de uma tecla.',
  'ler-tecla': 'Ler a função de uma tecla (camada padrão).', 'ler-avancadas': 'Ler a lista de teclas avançadas (SOCD/DKS).',
  'gravar-luz': 'Gravar iluminação (efeito, cor, brilho, velocidade).', 'gravar-efeito': 'Trocar só o efeito de luz.',
  'gravar-atuacao': 'Gravar o ponto de acionamento de uma tecla.', 'gravar-rapid': 'Gravar o Rapid Trigger de uma tecla.',
  'gravar-tecla': 'Mudar a função de uma tecla.', 'gravar-socd': 'Criar SOCD em duas teclas.',
  'apagar-avancada': 'Apagar a função avançada de uma tecla.', 'gravar-macro': 'Gravar a macro na memória do teclado.',
  'apagar-macros': 'Apagar a macro da memória do teclado.',
  'ler-funcao': 'Ler uma das funções básicas (modo Mac, bloqueio do Win, hibernação…).',
  'gravar-funcao': 'Gravar uma das funções básicas (modo Mac, bloqueio do Win, hibernação…).',
  'mural': 'Transmitir o Mural (cor de cada tecla, em tempo real).',
  'monitor-manter': 'Ligar/manter o monitoramento de profundidade (Feedback visual). Repetido 1 vez por segundo.',
  'monitor-parar': 'Parar o monitoramento de profundidade (Feedback visual).',
  'ler-perfil': 'Ler qual perfil do teclado está ativo.', 'ler-zona-morta': 'Ler a zona morta das teclas.',
  'ler-cores': 'Ler as cores por tecla do Modo personalizado.',
  'gravar-avancada': 'Gravar uma tecla avançada (MPT, MT, TGL, FIM ou DKS).', 'gravar-zona-morta': 'Gravar a zona morta de uma tecla.',
  'gravar-cores': 'Gravar cores por tecla do Modo personalizado.', 'gravar-perfil': 'Trocar o perfil ativo do teclado (1, 2 ou 3).',
  'gravar-polling': 'Mudar a taxa de retorno (125 a 8000 Hz). O teclado se reconecta no USB ao mudar.',
};

// Durante o monitoramento chegam ~20 mensagens/s: o registro guarda só um resumo delas.
let quadrosMonitor = 0;
function registrarFiltrado(tipo, u8) {
  // Com o monitoramento ligado, só os quadros de dados enviados pelo PC vão para o registro.
  if (tipo === 'MURAL' && mural.transmitindo) return;   // ~60 pacotes/s: só o resumo vai ao registro
  const ehDadoDoPC = tipo === 'ENVIO' && u8.length === 19 && (u8[3] & 0x7f) > 0;
  if (fb.ativo && (tipo === 'RECEBIDO' || (tipo === 'ENVIO' && !ehDadoDoPC))) { quadrosMonitor++; return; }
  registrar(tipo, u8);
}

function perguntarConfirmacao(cmd) {
  return new Promise((ok) => {
    const d = $('#confirmar');
    $('#conf-desc').textContent = DESCRICOES[cmd.tipo] || cmd.tipo;
    $('#conf-bytes').textContent = cmd.mostrar ?? (hex(cmd.msg.subarray(0, 7 + cmd.msg[6])) + '\n(+ zeros e byte de conferência ' + cmd.msg[63].toString(16).padStart(2, '0') + ')');
    const fim = (v) => { d.close(); $('#conf-sim').onclick = $('#conf-nao').onclick = null; ok(v); };
    $('#conf-sim').onclick = () => fim(true); $('#conf-nao').onclick = () => fim(false);
    d.oncancel = () => fim(false);
    d.showModal();
    S.mostrarJanela?.();   // ex.: modo trocado pela bandeja com a janela escondida — a pergunta precisa aparecer
  });
}

/** Bloqueia o que o modo de conexão atual ainda não permite (ex.: gravar pelo cabo antes de conferir). */
function exigirModo(msg) {
  if (!estado.conexao) throw new Error('Conecte o teclado primeiro.');
  if (estado.modelo?.desconhecido && !(msg[1] & 0x80)) throw new Error('Modelo desconhecido: só leitura.');
  if (K.permitidoNoModo(estado.conexao, msg)) return;
  const c = estado.conexao;
  throw new Error(c.config === 'so-leitura'
    ? `Via ${c.nome} o app por enquanto só lê. Para gravar, use o receptor 2.4G.`
    : `Via ${c.nome} o app ainda não configura o teclado. Use o receptor 2.4G (sem o cabo ligado).`);
}
/** A confirmação do 1º envio vale por modo: um comando já confirmado no 2.4G pergunta de novo no cabo/Bluetooth. */
const chaveConfirmacao = (tipo) => (estado.conexao?.modo === '2.4G' ? tipo : `${estado.conexao?.modo}:${tipo}`);
async function confirmarPrimeiroEnvio(cmd) {
  const chave = chaveConfirmacao(cmd.tipo);
  if (estado.confirmados[chave]) return;
  if (!(await perguntarConfirmacao(cmd))) throw new Error('Envio cancelado.');
  estado.confirmados[chave] = new Date().toISOString();
  await S.confirmados.salvar(estado.confirmados);
}

async function enviar(cmd) {
  exigirModo(cmd.msg);
  if (!estado.tr) throw new Error('Conecte o teclado primeiro.');
  await confirmarPrimeiroEnvio(cmd);
  const leitura = (cmd.msg[1] & 0x80) !== 0;
  const resp = await estado.tr.trocar(cmd.msg, { tentativas: leitura ? 3 : 1 });
  // gravação: o teclado devolve a mesma mensagem
  if (!(cmd.msg[1] & 0x80) && hex(resp.subarray(0, 63)) !== hex(cmd.msg.subarray(0, 63))) {
    throw new Error('O teclado não confirmou a gravação igual ao enviado.');
  }
  return resp;
}

async function tarefa(fn) {
  try { await fn(); } catch (e) { avisar(e.message, true); console.error(e); registrar('ERRO ' + e.message, new Uint8Array(0)); gravarLog(); }
}

// ---------------- Conexão ----------------
const NAO_ACHOU = 'Teclado não encontrado. Ligue o cabo USB ou plugue o receptor 2.4G.';
async function conectar() {
  await navigator.hid.requestDevice({ filters: K.FILTROS });
  const dev = K.escolherAparelho(await navigator.hid.getDevices());
  if (!dev) throw new Error(NAO_ACHOU);
  await abrirTeclado(dev);
  avisar(`Conectado (${estado.conexao.nome}).`);
}
function mostrarEstado(texto, ligado) {
  $('#estado').textContent = texto; $('#estado').className = 'ponto ' + (ligado ? 'on' : 'off');
}
function textoConectado() {
  const c = estado.conexao;
  const m = estado.modelo;
  const nome = m ? m.nome + (m.desconhecido ? ' (só leitura)' : m.testado ? '' : ' (não testado)') : 'Teclado';
  return `${nome} · ${c.nome}` + ({ 'so-leitura': ' (só leitura)', indisponivel: ' (sem configuração)' }[c.config] ?? '');
}
async function abrirTeclado(dev) {
  if (estado.dev === dev && (estado.tr || estado.conexao?.config === 'indisponivel')) return;
  estado.tr?.fechar(); estado.tr = null;
  clearInterval(bateria.timer);   // sem pararBateria(): mantém bateria.trocou durante a troca de modo
  estado.dev = dev;
  estado.conexao = K.identificarConexao(dev);
  if (estado.conexao.config === 'indisponivel') {
    // reconhecido, mas o app ainda não sabe configurar por este modo: não abre nem envia nada
    mostrarEstado(textoConectado(), true);
    $('#btn-ler').disabled = true; $('#btn-conectar').textContent = 'Reconectar';
    $('#bateria').textContent = 'Sem configuração por aqui';
    S.bandejaStatus(`${estado.conexao.nome} · sem configuração`);
    registrar(`CONEXAO ${estado.conexao.modo} ${dev.vendorId.toString(16)}:${dev.productId.toString(16)} (só reconhecido)`, new Uint8Array(0));
    return;
  }
  if (!dev.opened) await dev.open();
  // cabo: mensagem inteira num relatório só (como o site no modo "Wired"); receptor: quadros 0x66 com ACK
  const T = estado.conexao.transporte === 'direto' ? TransporteCabo : Transporte;
  estado.tr = new T(dev, { aoRegistrar: registrarFiltrado, aoMensagemEspontanea: aoProfundidade });
  // pelo receptor, só dá para dizer "conectado" depois que o teclado responder (pode estar no Bluetooth ou desligado)
  const procurando = estado.conexao.modo === '2.4G';
  if (procurando) mostrarEstado(`${estado.conexao.nome} · procurando o teclado…`, false);
  else mostrarEstado(textoConectado(), true);
  $('#btn-ler').disabled = procurando; $('#btn-conectar').textContent = 'Reconectar';   // libera quando o teclado responder
  registrar(`CONEXAO ${estado.conexao.modo} ${dev.vendorId.toString(16)}:${dev.productId.toString(16)}`, new Uint8Array(0));
  await reconhecerModelo().catch((e) => console.error(e));
  iniciarBateria();
}
/** Pergunta o modelo ao teclado (82 01, como o site) e troca layout, ordem de página e padrões. */
async function reconhecerModelo() {
  let uuid = null;
  try { uuid = K.interpretar.modelo(await enviar(K.lerModelo())); }
  catch (e) {
    // sem resposta (teclado desligado, dormindo ou no Bluetooth): mantém o modelo atual e tenta de novo quando responder
    registrar('MODELO sem resposta: ' + e.message, new Uint8Array(0));
    estado.modeloPendente = e.message !== 'Envio cancelado.'; return;   // cancelou a confirmação: não pergunta de novo
  }
  estado.modeloPendente = false;
  const m = resolverModelo(uuid);
  const antes = estado.modelo?.uuid;
  if (m) {
    const originais = (await S.dados.ler('originais'))?.[uuid] ?? null;
    ativarModelo(m, originais); estado.modelo = m;
  } else {
    ativarModelo(resolverModelo(UUID_K767)); estado.modelo = { uuid, nome: 'Teclado desconhecido', desconhecido: true, capacidades: {} };
  }
  if (antes !== estado.modelo.uuid) { estado.teclas = {}; estado.cores = {}; estado.lido = false; TECLAS_MUSICA = posicoesMural(); }
  registrar(`MODELO ${uuid ?? '?'} ${estado.modelo.nome}`, new Uint8Array(0));
  aplicarCapacidades(); desenharTeclado();
  if (estado.tr) mostrarEstado(textoConectado(), estado.conexao?.modo !== '2.4G');
}
/** Esconde o que o modelo não tem (ex.: modo Mac) e a Home do microfone em teclados sem Home. */
function aplicarCapacidades() {
  const c = estado.modelo?.capacidades ?? {};
  const mac = $('[data-funcao="modoMac"]')?.closest('label'); if (mac) mac.hidden = c.system?.macMode === false;
  const home = $('#hs-home-mic')?.closest('label'); if (home) home.hidden = !porIndice[0x64];
}
/** 1ª leitura de um modelo sem padrões capturados: guarda a camada normal como "original" desse modelo. */
async function guardarOriginais() {
  const m = estado.modelo; if (!m || m.desconhecido || m.uuid === UUID_K767) return;
  const todos = (await S.dados.ler('originais')) ?? {};
  if (todos[m.uuid]) return;
  todos[m.uuid] = {
    0: Object.fromEntries(Object.entries(estado.teclas).filter(([, t]) => t.codigo).map(([k, t]) => [k, t.codigo])),
    1: await lerCamadaEmPaginas(1).catch(() => ({})),
    2: await lerCamadaEmPaginas(2).catch(() => ({})),
  };
  await S.dados.salvar('originais', todos);
  for (const c of [0, 1, 2]) Object.assign(CAMADAS_ORIGINAIS[c], todos[m.uuid][c]);
}
/** Conecta sozinho ao melhor modo presente (cabo → 2.4G → Bluetooth), ao abrir o app ou ao plugar. Não grava nada. */
async function conectarSozinho({ evitar = null } = {}) {
  if (estado.tr && (mural.transmitindo || fb.ativo)) return;   // não troca de modo no meio do Mural/Feedback
  const lista = (await navigator.hid?.getDevices() ?? []).filter((d) => d !== evitar);
  const dev = K.escolherAparelho(lista);
  if (dev && dev !== estado.dev) await abrirTeclado(dev);
  else if (!dev && !estado.dev) await verificarBluetooth();
}

// ---------------- Bluetooth (sem interface de configuração: o Windows informa presença e bateria) ----------------
const BT = K.CONEXOES.find((c) => c.modo === 'bluetooth');
const bt = { presente: false, verificando: false };
/** Há um link USB respondendo (cabo ou receptor com o teclado)? Então não é preciso olhar o Bluetooth. */
const usbRespondendo = () => estado.conexao?.modo === 'cabo' || (estado.tr && bateria.respondeu);
async function verificarBluetooth() {
  if (!BT || bt.verificando || usbRespondendo()) return;
  bt.verificando = true;
  try {
    const r = await S.tecladoBluetooth();
    if (usbRespondendo()) return;   // mudou enquanto o Windows respondia
    if (r?.presente) {
      bt.presente = true;
      mostrarEstado(`K767 conectado · ${BT.nome} (sem configuração)`, true);
      $('#btn-ler').disabled = true;
      registrarBateria(Number.isInteger(r.bateria) ? r.bateria : null, false, 'bt');
      const b = Number.isInteger(r.bateria) ? `Bateria: ${r.bateria}% · ` : '';
      $('#bateria').textContent = `${b}para configurar, use o cabo ou o receptor 2.4G`;
      S.bandejaStatus(`${BT.nome}` + (b ? ` · ${b.slice(0, -3)}` : ''));
    } else if (bt.presente) {
      bt.presente = false;
      if (!estado.dev) { mostrarEstado('Teclado desconectado', false); $('#bateria').textContent = ''; S.bandejaStatus(''); }
      else if (estado.tr) {
        // receptor plugado e o BT caiu: o teclado pode ter ido para o 2.4G → pergunta já, em vez de esperar 30 s
        mostrarEstado(`${estado.conexao.nome} · procurando o teclado…`, false);
        bateria.falhas = 0;
        setTimeout(() => lerBateriaAgora().catch((e) => console.error(e)), 0);
      }
    }
  } finally { bt.verificando = false; }
}
setInterval(() => verificarBluetooth().catch((e) => console.error(e)), 30000);
navigator.hid?.addEventListener('connect', () => tarefa(conectarSozinho));

// ---------------- Bateria (lida sozinha a cada 30 s) ----------------
const BATERIA_INTERVALO_MS = 30000;
// trocou: já tentou outro modo por falta de resposta; respondeu: a última leitura deu certo
const bateria = { timer: null, lendo: false, falhas: 0, trocou: false, respondeu: false };
/** Uma linha em bateria.csv (pasta de dados) a cada leitura, com o que estava ligado: para ver o que gasta mais. */
function registrarBateria(pct, carregando, conexao = estado.conexao?.modo) {
  const f = estado.funcoes ?? {}, l = estado.luz ?? {};
  S.bateria.registrar({
    pct, carregando: carregando ? 1 : 0, conexao: conexao ?? '', modo: modoAtivo() ?? '',
    pollingHz: estado.polling != null ? parseInt(K.POLLING[estado.polling], 10) || '' : '',
    efeito: l.efeito ?? '', brilho: l.brilho ?? '', economia: f.baixoConsumo ?? '', hibernacaoS: f.hibernacao ?? '',
    mural: mural.transmitindo ? 1 : 0, programa: autoEstado?.exe ?? '',
  }).catch((e) => console.error(e));
}
function mostrarBateria(texto) {
  $('#bateria').textContent = texto;
  S.bandejaStatus(texto && estado.conexao ? `${estado.conexao.nome} · ${texto}` : texto);
}
function receberBateria(resp) {
  if (estado.conexao) { mostrarEstado(textoConectado(), true); $('#btn-ler').disabled = false; }   // respondeu: este é o modo ativo
  bateria.falhas = 0; bateria.trocou = false; bateria.respondeu = true; bt.presente = false;
  if (estado.modeloPendente) tarefa(reconhecerModelo);   // o teclado acordou: agora dá para saber o modelo
  else if (modoParaTeclado && !aplicandoModo && tecladoConfiguravel()) {   // ex.: fechou o CS2 com o teclado dormindo
    const id = modoParaTeclado; modoParaTeclado = null;
    tarefa(() => aplicarModo(id, { automatico: 'teclado voltou' }));
  }
  const carregando = K.interpretar.carregando(resp);
  registrarBateria(K.interpretar.bateria(resp), carregando);
  mostrarBateria(`Bateria: ${K.interpretar.bateria(resp)}%` + (carregando ? ' ⚡ carregando' : ''));
}
async function lerBateriaAgora() {
  // durante o Feedback visual o teclado manda dados sem parar: a leitura espera
  if (!estado.tr || bateria.lendo || fb.ativo) return;
  bateria.lendo = true;
  try { receberBateria(await enviar(K.lerBateria())); }
  catch (e) {
    // teclado desligado, dormindo ou em outro modo: sem aviso na tela; olha o Bluetooth e, após 2 falhas, outro modo
    bateria.respondeu = false;
    await verificarBluetooth().catch((e) => console.error(e));
    if (bt.presente) return;
    // 1ª falha: tenta de novo em 5 s (o teclado pode estar trocando de modo), sem esperar os 30 s
    if (bateria.falhas === 0 && estado.tr) setTimeout(() => lerBateriaAgora().catch((e) => console.error(e)), 5000);
    if (++bateria.falhas >= 2) await semResposta().catch((e) => console.error(e));
  } finally { bateria.lendo = false; }
}
/** O aparelho aberto não responde: tenta outro modo presente; se não houver, explica o que está acontecendo. */
async function semResposta() {
  const atual = estado.dev;
  const outro = K.escolherAparelho((await navigator.hid?.getDevices() ?? []).filter((d) => d !== atual));
  if (outro && !bateria.trocou && !mural.transmitindo && !fb.ativo) {
    bateria.trocou = true;   // só uma troca por vez: se o outro modo também não responder, fica nele e avisa
    await abrirTeclado(outro).catch((e) => console.error(e)); return;
  }
  registrarBateria(null, false);   // sem resposta: dormindo ou desligado
  if (estado.conexao?.modo === '2.4G') mostrarEstado('Receptor conectado · teclado desligado ou dormindo', false);
  mostrarBateria('Bateria: sem resposta do teclado');
}
function iniciarBateria() {
  clearInterval(bateria.timer); bateria.falhas = 0; bateria.respondeu = false;
  bateria.timer = setInterval(lerBateriaAgora, BATERIA_INTERVALO_MS);
  lerBateriaAgora();
}
function pararBateria() { clearInterval(bateria.timer); bateria.timer = null; bateria.trocou = false; mostrarBateria(''); }
navigator.hid?.addEventListener('disconnect', (ev) => {
  if (ev.device === estado.dev) {
    estado.tr?.fechar(); estado.dev = estado.tr = estado.conexao = null; pararBateria();
    mostrarEstado('Teclado desconectado', false); $('#btn-ler').disabled = true;
    tarefa(() => conectarSozinho({ evitar: ev.device }));   // ex.: tirou o cabo com o receptor plugado → segue no 2.4G
  }
});

function progresso(feito, total, texto) {
  const p = $('#progresso'); p.hidden = feito >= total;
  p.querySelector('div').style.width = `${(100 * feito) / total}%`;
  p.querySelector('span').textContent = `${texto} ${feito}/${total}`;
}

/**
 * Acionamento, Rapid Trigger e função (camada normal) de todas as teclas, em páginas como o site:
 * ~30 pedidos em vez de 3 por tecla (receptor: de ~15 s para ~3 s). Tecla que faltar é lida sozinha.
 */
async function lerTeclasEmPaginas() {
  const novo = Object.fromEntries(TECLAS.map((t) => [t.k, {}]));
  const etapas = [
    [K.POR_PAGINA.atuacao, K.lerAtuacoes, 'atuacoes', (x, t) => { t.atuacao = x.passos; }],
    [K.POR_PAGINA.rapid, K.lerRapids, 'rapids', (x, t) => { t.rapid = { ligado: x.ligado, pressionar: x.pressionar, soltar: x.soltar }; }],
    [K.POR_PAGINA.tecla, (ks, i, n) => K.lerTeclasPagina(0, ks, i, n), 'teclas', (x, t) => { t.codigo = x.codigo; }],
  ];
  const total = etapas.reduce((s, [n]) => s + paginas(n).length, 0); let feito = 0;
  for (const [porPag, ler, interp, guardar] of etapas) {
    const pgs = paginas(porPag);
    for (const [i, ks] of pgs.entries()) {
      for (const x of K.interpretar[interp](await enviar(ler(ks, i, pgs.length)))) if (novo[x.tecla]) guardar(x, novo[x.tecla]);
      progresso(++feito, total, 'Lendo teclas');
    }
  }
  for (const t of TECLAS) {   // resposta incompleta: lê só a tecla que faltou
    const v = novo[t.k];
    if (v.atuacao == null) v.atuacao = K.interpretar.atuacao(await enviar(K.lerAtuacao(t.k))).passos;
    if (!v.rapid) { const r = K.interpretar.rapid(await enviar(K.lerRapid(t.k))); v.rapid = { ligado: r.ligado, pressionar: r.pressionar, soltar: r.soltar }; }
    if (!v.codigo) v.codigo = K.interpretar.tecla(await enviar(K.lerTecla(0, t.k))).codigo;
  }
  return novo;
}
/** Camada Fn ou Fn1 inteira em páginas: { tecla: código } */
async function lerCamadaEmPaginas(camada) {
  const pgs = paginas(K.POR_PAGINA.tecla), out = {};
  for (const [i, ks] of pgs.entries()) for (const x of K.interpretar.teclas(await enviar(K.lerTeclasPagina(camada, ks, i, pgs.length)))) out[x.tecla] = x.codigo;
  return out;
}
async function lerTudo() {
  receberBateria(await enviar(K.lerBateria()));
  estado.luz = K.interpretar.luz(await enviar(K.lerLuz()));
  mostrarLuz();
  estado.teclas = await lerTeclasEmPaginas();
  const pz = paginas(7);
  for (const [i, ks] of pz.entries()) {
    for (const z of K.interpretar.zonasMortas(await enviar(K.lerZonasMortas(ks, i, pz.length))))
      if (estado.teclas[z.tecla]) estado.teclas[z.tecla].zona = { superior: z.superior, inferior: z.inferior, ligado: z.ligado };
    progresso(i + 1, pz.length, 'Lendo zona morta');
  }
  const pc = paginas(11); estado.cores = {};
  for (const [i, ks] of pc.entries()) for (const c of K.interpretar.cores(await enviar(K.lerCores(ks, i, pc.length)))) estado.cores[c.tecla] = c.cor;
  await lerAvancadasTudo();
  for (const f of Object.keys(K.FUNCOES)) estado.funcoes[f] = K.interpretarFuncao(f, await enviar(K.lerFuncao(f)));
  estado.polling = K.interpretar.polling(await enviar(K.lerPolling()));
  estado.perfil = K.interpretar.perfil(await enviar(K.lerPerfil()));
  mostrarFuncoes();
  estado.lido = true;
  await guardarOriginais().catch((e) => console.error(e));
  desenharTeclado(); mostrarSocd();
  avisar('Configuração lida do teclado.');
}

// ---------------- Teclado na tela ----------------
const NOMES_USO = Object.fromEntries(TECLAS.filter((t) => t.padrao[0] === 0 && t.padrao[3]).map((t) => [t.padrao[3], t.r]));
const NOMES_MOD = { 1: 'L-Ctrl', 2: 'L-Shift', 4: 'Alt', 8: 'Win', 16: 'R-Ctrl', 32: 'R-Shift', 64: 'R-Alt', 128: 'R-Win' };
const NOMES_ESPECIAIS = Object.fromEntries(K.CODIGOS_ESPECIAIS.map((e) => [e.c.join(','), e.n]));
function nomeCodigo(c) {
  if (!c) return '';
  if (NOMES_ESPECIAIS[c.join(',')]) return NOMES_ESPECIAIS[c.join(',')];
  if (c[0] === 0x0d) return 'Fn';
  if (c[0] === 0x03) return `Macro ${c[3] + 1}` + (c[1] === 1 ? (c[2] > 1 ? ` ×${c[2]}` : '') : c[1] === 4 ? ' (segurar)' : ' (até outra)');
  if (c.every((v) => v === 0xff)) return '(vazio)';
  if (c[0] === 0 && c[1] && !c[2] && !c[3]) return NOMES_MOD[c[1]] || 'mod';
  if (c[0] === 0 && c[1]) {
    const m = [[1, 'Ctrl'], [2, 'Shift'], [4, 'Alt'], [8, 'Win'], [16, 'R-Ctrl'], [32, 'R-Shift'], [64, 'R-Alt'], [128, 'R-Win']].filter(([b]) => c[1] & b).map(([, n]) => n);
    return [...m, ...[c[2], c[3]].filter(Boolean).map((u) => NOMES_USO[u] || USOS_EXTRAS[u] || '0x' + u.toString(16))].join('+');
  }
  if (c[0] === 0) return NOMES_USO[c[3]] || USOS_EXTRAS[c[3]] || `0x${c[3].toString(16)}`;
  return '?';
}

function desenharTeclado() {
  const el = $('#teclado'); el.innerHTML = '';
  const modo = $('#mostrar').value;
  // posição real de cada tecla (do site), em unidades de tecla; encolhe para teclados completos caberem na janela
  const larg = Math.max(...TECLAS.map((t) => t.x + t.w)), alt = Math.max(...TECLAS.map((t) => t.y + t.h));
  const U = Math.min(55, Math.floor(((el.parentElement?.clientWidth || 1200) - 30) / larg));
  el.style.width = `${larg * U + 23}px`; el.style.height = `${alt * U + 23}px`;
  el.style.fontSize = U < 50 ? `${Math.max(9, Math.round(U / 4.6))}px` : '';
  {
    const l = el;
    for (const t of TECLAS) {
      const d = document.createElement('div');
      d.className = 'tecla' + (estado.sel.has(t.k) && subAtiva !== 'mural' ? ' sel' : '');
      d.style.left = `${14 + t.x * U}px`; d.style.top = `${14 + t.y * U}px`;
      d.style.width = `${t.w * U - 5}px`; d.style.height = `${t.h * U - 5}px`;
      d.dataset.k = t.k;
      const info = estado.teclas[t.k];
      const nome = document.createElement('span'); nome.textContent = t.r || (info?.codigo ? nomeCodigo(CAMADAS_ORIGINAIS[0][t.k] ?? info.codigo) : `#${t.k}`); d.append(nome);
      if (subAtiva === 'mural') { pintarTeclaMural(d, t.k); l.append(d); continue; }
      if (fb.ativo) { l.append(d); continue; }
      if (info) {
        const s = document.createElement('small');
        if (modo === 'atuacao') s.textContent = K.passosParaMm(info.atuacao).toFixed(3);
        if (modo === 'rapid') { s.textContent = info.rapid.ligado ? `RT ${K.passosParaMm(info.rapid.pressionar)}` : '—'; if (info.rapid.ligado) s.className = 'rt'; }
        if (modo === 'tecla') { s.textContent = nomeCodigo(info.codigo); const p = CAMADAS_ORIGINAIS[0][t.k] ?? t.padrao; if (p && hex(info.codigo) !== hex(p)) s.className = 'mudou'; }
        if (modo === 'zona' && info.zona) { s.textContent = info.zona.ligado ? `${K.passosParaMm(info.zona.superior)}/${K.passosParaMm(info.zona.inferior)}` : '—'; if (info.zona.ligado) s.className = 'rt'; }
        if (modo === 'cor') { const c = estado.cores[t.k]; if (c && c.some((v) => v)) { d.style.boxShadow = `inset 0 -6px 0 rgb(${c.join(',')})`; s.textContent = '■'; s.style.color = `rgb(${c.join(',')})`; } }
        d.append(s);
      }
      l.append(d);
    }
  }
  const n = estado.sel.size;
  $('#sel-info').textContent = n ? `${n} tecla(s) selecionada(s): ${[...estado.sel].map((k) => porIndice[k].r).slice(0, 8).join(', ')}${n > 8 ? '…' : ''}` : 'Nenhuma tecla selecionada';
}

$('#teclado').addEventListener('click', (ev) => {
  const d = ev.target.closest('.tecla'); if (!d) return;
  if (subAtiva === 'mural') return;   // no Mural o clique pinta (ver pointerdown)
  const k = Number(d.dataset.k);
  if (estado.sel.has(k)) estado.sel.delete(k); else estado.sel.add(k);
  desenharTeclado();
});
$$('[data-sel]').forEach((b) => b.addEventListener('click', () => {
  const m = { todas: TECLAS.map((t) => t.k), wasd: [0x1e, 0x2b, 0x2c, 0x2d], setas: [0x4a, 0x4b, 0x4c, 0x4d], nenhuma: [] };
  estado.sel = new Set(m[b.dataset.sel]); desenharTeclado();
}));
$('#mostrar').addEventListener('change', desenharTeclado);

// ---------------- Iluminação ----------------
for (const [v, n] of Object.entries(K.EFEITOS)) $('#luz-efeito').append(new Option(n, v));
const corHex = (l) => '#' + [l.r, l.g, l.b].map((x) => x.toString(16).padStart(2, '0')).join('');
function mostrarLuz() {
  const l = estado.luz;
  if (l.efeito in K.EFEITOS) $('#luz-efeito').value = l.efeito;
  $('#luz-aleatoria').checked = l.modoCor === K.MODO_COR.ALEATORIA;
  $('#luz-cor').value = corHex(l);
  $('#luz-brilho').value = l.brilho; $('#luz-brilho-v').textContent = l.brilho;
  $('#luz-vel').value = l.velocidade; $('#luz-vel-v').textContent = l.velocidade;
}
$('#luz-brilho').oninput = (e) => ($('#luz-brilho-v').textContent = e.target.value);
$('#luz-vel').oninput = (e) => ($('#luz-vel-v').textContent = e.target.value);
function luzDaTela() {
  const c = $('#luz-cor').value;
  return { efeito: Number($('#luz-efeito').value), modoCor: $('#luz-aleatoria').checked ? K.MODO_COR.ALEATORIA : K.MODO_COR.FIXA,
    r: parseInt(c.slice(1, 3), 16), g: parseInt(c.slice(3, 5), 16), b: parseInt(c.slice(5, 7), 16),
    brilho: Number($('#luz-brilho').value), velocidade: Number($('#luz-vel').value) };
}
async function aplicarLuz(nova) {
  const atual = estado.luz;
  if (nova.efeito !== atual.efeito) { await enviar(K.gravarEfeito(nova.efeito)); atual.efeito = nova.efeito; }
  const mudouResto = ['modoCor', 'r', 'g', 'b', 'brilho', 'velocidade'].some((c) => nova[c] !== atual[c]);
  if (mudouResto) { await enviar(K.gravarLuz(nova)); }
  estado.luz = { ...nova };
}
$('#luz-aplicar').onclick = () => tarefa(async () => { exigirLeitura(); await aplicarLuz(luzDaTela()); avisar('Iluminação aplicada.'); });

// ---------------- Atuação e Rapid Trigger ----------------
function exigirLeitura() { if (!estado.lido) throw new Error('Leia a configuração do teclado primeiro.'); }
function exigirSel(min = 1, max = Infinity) {
  const n = estado.sel.size;
  if (n < min || n > max) throw new Error(max === 1 ? 'Selecione uma tecla.' : max === 2 ? 'Selecione exatamente duas teclas.' : 'Selecione as teclas no desenho.');
  return [...estado.sel];
}
$('#mag-aplicar-atuacao').onclick = () => tarefa(async () => {
  exigirLeitura(); const ks = exigirSel();
  const p = K.mmParaPassos(Number($('#mag-atuacao').value));
  let n = 0;
  for (const k of ks) {
    if (estado.teclas[k].atuacao !== p) { await enviar(K.gravarAtuacao(k, p)); estado.teclas[k].atuacao = p; }
    progresso(++n, ks.length, 'Gravando');
  }
  desenharTeclado(); avisar('Ponto de acionamento aplicado.');
});
$('#rt-aplicar').onclick = () => tarefa(async () => {
  exigirLeitura(); const ks = exigirSel();
  const rt = { ligado: $('#rt-ligado').checked, pressionar: K.mmParaPassos(Number($('#rt-press').value)), soltar: K.mmParaPassos(Number($('#rt-solta').value)) };
  let n = 0;
  for (const k of ks) {
    const a = estado.teclas[k].rapid;
    if (a.ligado !== rt.ligado || a.pressionar !== rt.pressionar || a.soltar !== rt.soltar) {
      await enviar(K.gravarRapid(k, rt.ligado, rt.pressionar, rt.soltar)); estado.teclas[k].rapid = { ...rt };
    }
    progresso(++n, ks.length, 'Gravando');
  }
  desenharTeclado(); avisar('Rapid Trigger aplicado.');
});

// ---------------- Remapear ----------------
const USOS_EXTRAS = { 0x31: 'Barra invertida (ANSI)', 0x49: 'Insert', 0x4d: 'End', 0x46: 'PrintScreen', 0x47: 'Scroll Lock', 0x48: 'Pause', 0x65: 'Menu (App)',
  0x53: 'Num Lock', 0x54: 'Num /', 0x55: 'Num *', 0x56: 'Num -', 0x57: 'Num +', 0x58: 'Num Enter', 0x59: 'Num 1', 0x5a: 'Num 2', 0x5b: 'Num 3',
  0x5c: 'Num 4', 0x5d: 'Num 5', 0x5e: 'Num 6', 0x5f: 'Num 7', 0x60: 'Num 8', 0x61: 'Num 9', 0x62: 'Num 0', 0x63: 'Num Del' };
const ALVOS = [
  ...TECLAS.filter((t) => t.padrao[0] === 0 && t.padrao[3]).map((t) => ({ n: t.r, c: [0, 0, 0, t.padrao[3]], g: 'Teclas' })),
  ...Object.entries(USOS_EXTRAS).map(([u, n]) => ({ n, c: [0, 0, 0, Number(u)], g: 'Teclas' })),
  ...Object.entries(NOMES_MOD).map(([m, n]) => ({ n, c: [0, Number(m), 0, 0], g: 'Modificadores' })),
  ...K.CODIGOS_ESPECIAIS,
];
/** Preenche um <select> com os alvos, agrupados. */
function preencherAlvos(sel, { vazio } = {}) {
  sel.innerHTML = '';
  if (vazio) sel.append(new Option('— nenhuma —', ''));
  const grupos = {};
  ALVOS.forEach((a, i) => { (grupos[a.g] ||= Object.assign(document.createElement('optgroup'), { label: a.g })).append(new Option(a.n, i)); });
  sel.append(...Object.values(grupos));
}
preencherAlvos($('#remap-alvo'));
const codigoDe = (sel) => (sel.value === '' ? null : ALVOS[Number(sel.value)].c);
/** Grava a função de uma tecla numa camada (0 padrão, 1 Fn, 2 Fn1), só se mudou. */
async function remapear(k, codigo, camada = 0) {
  if (camada === 0) {
    if (hex(estado.teclas[k].codigo) === hex(codigo)) return;
    await enviar(K.gravarTecla(0, k, codigo)); estado.teclas[k].codigo = [...codigo]; return;
  }
  const atual = K.interpretar.tecla(await enviar(K.lerTecla(camada, k))).codigo;
  if (hex(atual) !== hex(codigo)) await enviar(K.gravarTecla(camada, k, codigo));
}
const camadaRemap = () => Number($('#remap-camada').value);
$('#remap-aplicar').onclick = () => tarefa(async () => {
  exigirLeitura(); const [k] = exigirSel(1, 1);
  if (porIndice[k].padrao[0] === 0x0d) throw new Error('A tecla Fn não pode ser remapeada.');
  const c = ALVOS[Number($('#remap-alvo').value)].c;
  await remapear(k, c, camadaRemap()); desenharTeclado();
  $('#remap-atual').textContent = `${porIndice[k].r}: ${nomeCodigo(c)}`; avisar('Tecla remapeada.');
});
$('#remap-restaurar').onclick = () => tarefa(async () => {
  exigirLeitura(); const [k] = exigirSel(1, 1);
  const orig = K.codigoOriginal(camadaRemap(), k);
  if (!orig) throw new Error('Não há código original guardado para esta tecla.');
  await remapear(k, orig, camadaRemap()); desenharTeclado();
  $('#remap-atual').textContent = `${porIndice[k].r}: restaurada (${nomeCodigo(orig) || 'original'})`; avisar('Tecla restaurada ao padrão.');
});

// ---------------- Teclas avançadas ----------------
const nomeT = (k) => porIndice[k]?.r ?? `0x${k.toString(16)}`;
const mm = (p) => K.passosParaMm(p).toString().replace('.', ',');
async function lerAvancadasTudo() {
  // Pelo receptor a lista às vezes vem com entrada vazia (tecla 0) — visto em 02/12. Só teclas que existem no
  // layout são lidas, e uma tecla que falhar não derruba a leitura inteira.
  estado.avancadas = K.interpretar.avancadas(await enviar(K.lerAvancadas())).filter((k) => porIndice[k]);
  estado.avDetalhe = {};
  for (const k of estado.avancadas) if (!estado.avDetalhe[k]) {
    try {
      const d = K.interpretar.avancada(await enviar(K.lerAvancada(k)));
      if (!d.tipo) continue;   // tipo 0 = sem função avançada
      for (const t of d.teclas.filter((x) => porIndice[x])) estado.avDetalhe[t] = d;
    } catch (e) { registrar('AVANÇADA IGNORADA ' + k + ': ' + e.message, new Uint8Array(0)); }
  }
  estado.avancadas = estado.avancadas.filter((k) => estado.avDetalhe[k]);
}
function descreverAvancada(d) {
  const n = (c) => nomeCodigo(c) || '—';
  if (d.tipo === 0x04) return `SOCD ${nomeT(d.teclas[0])} + ${nomeT(d.teclas[1])}: ${K.SOCD_MODOS[d.modo] ?? 'modo ' + d.modo}`;
  const t = nomeT(d.teclas[0]);
  if (d.tipo === 0x05) return `MPT em ${t}: ` + d.acoes.map((a) => `${n(a.codigo)} a ${mm(a.passos)} mm`).join(', ');
  if (d.tipo === 0x02) return `MT em ${t}: tocar = ${n(d.tocar)}, segurar = ${n(d.segurar)} (${d.ms} ms)`;
  if (d.tipo === 0x01) return `TGL em ${t}: ${n(d.codigo)} (${d.ms} ms)`;
  if (d.tipo === 0x06) return `FIM em ${t}: ao soltar = ${n(d.codigo)}`;
  if (d.tipo === 0x03) return `DKS em ${t}: pontos ${d.pontos.map(mm).join(' / ')} mm; ` + d.acoes.filter((a) => a.codigo.some((v) => v)).map((a) => `${n(a.codigo)} [${a.marcas.join(',') === K.DKS_CONTINUO.todo.join(',') ? 'contínuo' : a.marcas.join(',') === K.DKS_CONTINUO.fundo.join(',') ? 'contínuo no fundo' : a.marcas.map((m) => (m ? '●' : '·')).join('')}]`).join(', ');
  return `${d.nome} em ${t}`;
}
function mostrarSocd() {
  const el = $('#socd-lista'); el.innerHTML = '';
  if (!estado.avancadas.length) { el.textContent = 'Nenhuma tecla avançada no teclado.'; return; }
  const feitos = new Set();
  for (const k of estado.avancadas) {
    if (feitos.has(k)) continue;
    const d = estado.avDetalhe[k] || { teclas: [k], nome: '?' };
    d.teclas.forEach((t) => feitos.add(t));
    const it = document.createElement('div'); it.className = 'item';
    it.textContent = estado.avDetalhe[k] ? descreverAvancada(d) : nomeT(k);
    const b = document.createElement('button'); b.className = 'sec perigo'; b.textContent = 'Apagar';
    b.onclick = () => tarefa(async () => {
      for (const t of d.teclas) await enviar(K.apagarAvancada(t));   // SOCD: o site apaga as duas teclas
      await lerAvancadasTudo(); mostrarSocd(); avisar('Tecla avançada apagada.');
    });
    it.append(b); el.append(it);
  }
}
// campos de cada tipo
const linhaAlvo = (id, rotulo, vazio = false) => `<label>${rotulo} <select id="${id}" data-alvo="${vazio ? 'vazio' : 'sim'}"></select></label>`;
const numero = (id, rotulo, v, min, max, passo, un) => `<label>${rotulo} <input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${passo}"> ${un}</label>`;
const PONTOS_DKS = ['aperta', 'fundo', 'solta do fundo', 'solta'];
const CAMPOS_AV = {
  socd: () => `<label>Quando as duas estão apertadas <select id="av-socd-modo">${Object.entries(K.SOCD_MODOS).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
    <p class="nota">Selecione <b>duas</b> teclas no desenho (ex.: A e D). "1ª tecla" = a de número menor no teclado (a mais à esquerda/acima).</p>`,
  mpt: () => [0, 1, 2].map((i) => `<div class="av-linha">${linhaAlvo('av-mpt-c' + i, `Função ${i + 1}`)} ${numero('av-mpt-p' + i, 'em', [0.5, 1, 1.5][i], 0.1, 3.5, 0.005, 'mm')}</div>`).join(''),
  mt: () => `${linhaAlvo('av-mt-tocar', 'Tocar')} ${linhaAlvo('av-mt-segurar', 'Segurar')} ${numero('av-mt-ms', 'Segurar a partir de', 200, 50, 1000, 10, 'ms')}`,
  tgl: () => `${linhaAlvo('av-tgl-c', 'Tecla')} ${numero('av-tgl-ms', 'Toque até', 200, 50, 1000, 10, 'ms')}`,
  fim: () => `${linhaAlvo('av-fim-c', 'Ao soltar, apertar')}`,
  dks: () => `<div class="av-linha">Pontos: ${PONTOS_DKS.map((n, i) => numero('av-dks-p' + i, n, [1, 3, 3, 1][i], 0.1, 3.5, 0.005, 'mm')).join(' ')}</div>`
    + [0, 1, 2, 3].map((i) => `<div class="av-linha">${linhaAlvo('av-dks-c' + i, `Ação ${i + 1}`, i > 0)}
      <select id="av-dks-modo${i}"><option value="pontos">aciona em:</option><option value="todo">contínuo do início ao fim</option><option value="fundo">contínuo enquanto no fundo</option></select>
      ${PONTOS_DKS.map((n, j) => `<label><input type="checkbox" id="av-dks-m${i}${j}" ${i === j ? 'checked' : ''}> ${n}</label>`).join(' ')}</div>`).join(''),
};
function montarCamposAv() {
  $('#av-campos').innerHTML = CAMPOS_AV[$('#av-tipo').value]();
  $$('#av-campos select[data-alvo]').forEach((s) => preencherAlvos(s, { vazio: s.dataset.alvo === 'vazio' }));
}
$('#av-tipo').onchange = montarCamposAv; montarCamposAv();
const passosDe = (id) => K.mmParaPassos(Number($('#' + id).value));
$('#av-criar').onclick = () => tarefa(async () => {
  exigirLeitura(); const tipo = $('#av-tipo').value;
  let cmd;
  if (tipo === 'socd') {
    const [a, b] = exigirSel(2, 2).sort((x, y) => x - y);
    if (estado.avancadas.includes(a) || estado.avancadas.includes(b)) throw new Error('Tecla já tem função avançada.');
    cmd = K.gravarSocd(a, b, Number($('#av-socd-modo').value));
  } else {
    const [k] = exigirSel(1, 1);
    if (estado.avancadas.includes(k)) throw new Error('Esta tecla já tem uma função avançada. Apague antes.');
    if (tipo === 'mpt') cmd = K.gravarMpt(k, [0, 1, 2].map((i) => ({ codigo: codigoDe($('#av-mpt-c' + i)), passos: passosDe('av-mpt-p' + i) })));
    if (tipo === 'mt') cmd = K.gravarMt(k, codigoDe($('#av-mt-segurar')), codigoDe($('#av-mt-tocar')), Number($('#av-mt-ms').value));
    if (tipo === 'tgl') cmd = K.gravarTgl(k, codigoDe($('#av-tgl-c')), Number($('#av-tgl-ms').value));
    if (tipo === 'fim') cmd = K.gravarFim(k, codigoDe($('#av-fim-c')));
    if (tipo === 'dks') cmd = K.gravarDks(k, [0, 1, 2, 3].map((i) => passosDe('av-dks-p' + i)),
      [0, 1, 2, 3].map((i) => {
        const c = codigoDe($('#av-dks-c' + i)); const modo = $('#av-dks-modo' + i).value;
        if (c && modo !== 'pontos') return { codigo: c, marcas: K.DKS_CONTINUO[modo] };
        return { codigo: c, marcas: [0, 1, 2, 3].map((j) => ($('#av-dks-m' + i + j).checked && c ? K.DKS_MARCA : 0)) };
      }));
  }
  await enviar(cmd);
  await lerAvancadasTudo(); mostrarSocd(); avisar('Tecla avançada criada.');
});

// ---------------- Zona morta ----------------
$('#zm-aplicar').onclick = () => tarefa(async () => {
  exigirLeitura(); const ks = exigirSel();
  const z = { superior: passosDe('zm-sup'), inferior: passosDe('zm-inf'), ligado: $('#zm-ligado').checked };
  let n = 0;
  for (const k of ks) {
    const a = estado.teclas[k].zona;
    if (!a || a.superior !== z.superior || a.inferior !== z.inferior || a.ligado !== z.ligado) {
      await enviar(K.gravarZonaMorta(k, z.superior, z.inferior, z.ligado)); estado.teclas[k].zona = { ...z };
    }
    progresso(++n, ks.length, 'Gravando');
  }
  desenharTeclado(); avisar('Zona morta aplicada.');
});

// ---------------- Cores por tecla (Modo personalizado) ----------------
async function gravarCoresDe(mapa) {   // { k: [r,g,b] } — só as que mudaram, até 11 por mensagem (como o site ao pintar)
  const lista = Object.entries(mapa).map(([k, cor]) => ({ tecla: Number(k), cor })).filter((x) => hex(estado.cores[x.tecla] || [0, 0, 0]) !== hex(x.cor));
  for (let i = 0; i < lista.length; i += 11) {
    const parte = lista.slice(i, i + 11);
    await enviar(K.gravarCores(parte)); parte.forEach((x) => (estado.cores[x.tecla] = x.cor));
  }
}
$('#cores-pintar').onclick = () => tarefa(async () => {
  exigirLeitura(); const ks = exigirSel(); const c = hexParaRgb($('#cores-cor').value);
  await gravarCoresDe(Object.fromEntries(ks.map((k) => [k, c]))); desenharTeclado(); avisar('Cores gravadas.');
});
$('#cores-apagar').onclick = () => tarefa(async () => {
  exigirLeitura(); const ks = exigirSel();
  await gravarCoresDe(Object.fromEntries(ks.map((k) => [k, [0, 0, 0]]))); desenharTeclado(); avisar('Cores apagadas.');
});
$('#cores-limpar').onclick = () => tarefa(async () => {
  exigirLeitura(); const pc = paginas(11);   // igual ao "Limpar todas as cores" do site: 8 páginas
  for (const [i, ks] of pc.entries()) await enviar(K.gravarCores(ks.map((k) => ({ tecla: k, cor: [0, 0, 0] })), i, pc.length));
  estado.cores = {}; desenharTeclado(); avisar('Todas as cores do Modo personalizado foram apagadas.');
});

// ---------------- Macro ----------------
const CODIGO_PARA_USO = (() => {
  const m = {};
  for (let i = 0; i < 26; i++) m['Key' + String.fromCharCode(65 + i)] = 0x04 + i;
  for (let i = 1; i <= 9; i++) m['Digit' + i] = 0x1d + i; m.Digit0 = 0x27;
  Object.assign(m, { Enter: 0x28, Escape: 0x29, Backspace: 0x2a, Tab: 0x2b, Space: 0x2c, Minus: 0x2d, Equal: 0x2e, BracketLeft: 0x2f,
    BracketRight: 0x30, Backslash: 0x31, Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38,
    CapsLock: 0x39, PrintScreen: 0x46, ScrollLock: 0x47, Pause: 0x48, Insert: 0x49, Home: 0x4a, PageUp: 0x4b, Delete: 0x4c, End: 0x4d,
    PageDown: 0x4e, ArrowRight: 0x4f, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52, NumLock: 0x53, NumpadDivide: 0x54,
    NumpadMultiply: 0x55, NumpadSubtract: 0x56, NumpadAdd: 0x57, NumpadEnter: 0x58, NumpadDecimal: 0x63, IntlBackslash: 0x64,
    ContextMenu: 0x65,
    ControlLeft: 0xe0, ShiftLeft: 0xe1, AltLeft: 0xe2, MetaLeft: 0xe3, ControlRight: 0xe4, ShiftRight: 0xe5, AltRight: 0xe6, MetaRight: 0xe7 });
  for (let i = 1; i <= 9; i++) m['Numpad' + i] = 0x58 + i; m.Numpad0 = 0x62;
  for (let i = 1; i <= 12; i++) m['F' + i] = 0x39 + i;
  return m;
})();
const NOMES_MODIF_USO = { 0xe0: 'L-Ctrl', 0xe1: 'L-Shift', 0xe2: 'Alt', 0xe3: 'Win', 0xe4: 'R-Ctrl', 0xe5: 'R-Shift', 0xe6: 'R-Alt', 0xe7: 'R-Win' };
const nomeUso = (u) => NOMES_MODIF_USO[u] || NOMES_USO[u] || USOS_EXTRAS[u] || '0x' + u.toString(16);
const macros = { lista: JSON.parse(localStorage.getItem('macros') || '[]'), atual: 0 };
if (!macros.lista.length) macros.lista.push({ nome: 'macro', acoes: [] });
const salvarMacrosLocal = () => localStorage.setItem('macros', JSON.stringify(macros.lista));
const macroAtual = () => macros.lista[macros.atual];
let gravando = false;
function tamanhoMacros() {
  try { return K.gravarMacros(macros.lista.filter((m) => m.acoes.length)).reduce((s, c) => s + c.msg[6], 0); } catch { return null; }
}
function mostrarMacro() {
  const lista = $('#macro-lista'); lista.innerHTML = '';
  macros.lista.forEach((m, i) => {
    const it = document.createElement('div'); it.className = 'item' + (i === macros.atual ? ' atual' : '');
    it.textContent = `${i + 1}. ${m.nome} (${m.acoes.length} ações)`;
    it.onclick = () => { macros.atual = i; $('#macro-nome').value = m.nome; mostrarMacro(); };
    lista.append(it);
  });
  const t = tamanhoMacros(); $('#macro-espaco').textContent = t == null ? '' : `Espaço: ${t} / 4096 bytes`;
  const el = $('#macro-acoes'); el.innerHTML = '';
  macroAtual().acoes.forEach((a, i) => {
    const it = document.createElement('div'); it.className = 'item' + (a.soltar ? ' solta' : '');
    it.textContent = `${a.soltar ? '↑' : '↓'} ${nomeUso(a.uso)}`;
    const ms = document.createElement('small'); ms.textContent = `${a.atrasoMs} ms`; ms.title = 'Mudar o atraso desta ação';
    ms.onclick = async (ev) => {
      ev.stopPropagation();
      const v = Number(await pedirTexto('Atraso depois desta ação (ms):', String(a.atrasoMs)));
      if (Number.isInteger(v) && v >= 1 && v <= 65535) { a.atrasoMs = v; salvarMacrosLocal(); mostrarMacro(); }
    };
    it.append(ms); el.append(it);
  });
  if (!macroAtual().acoes.length) el.textContent = gravando ? 'Pressione as teclas…' : 'Nenhuma ação gravada.';
}
$('#macro-nome').value = macroAtual().nome;
$('#macro-nome').oninput = () => { macroAtual().nome = $('#macro-nome').value || 'macro'; salvarMacrosLocal(); mostrarMacro(); };
$('#macro-nova').onclick = () => { macros.lista.push({ nome: `macro ${macros.lista.length + 1}`, acoes: [] }); macros.atual = macros.lista.length - 1; $('#macro-nome').value = macroAtual().nome; salvarMacrosLocal(); mostrarMacro(); };
$('#macro-gravar').onclick = () => { gravando = !gravando; $('#macro-gravar').classList.toggle('gravando', gravando); $('#macro-gravar').textContent = gravando ? '■ Parar' : '● Gravar teclas'; $('#macro-gravar').blur(); mostrarMacro(); };
$('#macro-limpar').onclick = () => { macroAtual().acoes = []; salvarMacrosLocal(); mostrarMacro(); };
for (const tipo of ['keydown', 'keyup']) {
  window.addEventListener(tipo, (ev) => {
    if (!gravando || ev.repeat) return;
    ev.preventDefault();
    const uso = CODIGO_PARA_USO[ev.code]; if (!uso) return;
    const acoes = macroAtual().acoes;
    if (acoes.length >= 200) { avisar('Máximo de 200 ações por macro.'); return; }
    acoes.push({ uso, soltar: tipo === 'keyup', atrasoMs: Number($('#macro-atraso').value) || 20 }); salvarMacrosLocal(); mostrarMacro();
  });
}
async function gravarMacrosNoTeclado() {
  const usadas = macros.lista.filter((m) => m.acoes.length);
  if (usadas.length !== macros.lista.length) throw new Error('Macro vazia.');
  for (const cmd of K.gravarMacros(macros.lista.map((m) => ({ nome: m.nome, acoes: m.acoes })))) await enviar(cmd);
}
$('#macro-salvar-teclado').onclick = () => tarefa(async () => { exigirLeitura(); await gravarMacrosNoTeclado(); avisar(`${macros.lista.length} macro(s) gravada(s) no teclado.`); });
$('#macro-ligar').onclick = () => tarefa(async () => {
  exigirLeitura(); const [k] = exigirSel(1, 1);
  if (!macroAtual().acoes.length) throw new Error('Grave as teclas da macro primeiro.');
  const modo = Number($('#macro-modo').value);
  await remapear(k, K.codigoMacro(macros.atual, modo, Number($('#macro-vezes').value)));
  desenharTeclado(); avisar(`Macro "${macroAtual().nome}" ligada à tecla ${porIndice[k].r}.`);
});
$('#macro-modo').onchange = () => ($('#macro-vezes').disabled = $('#macro-modo').value !== '1');
$('#macro-apagar').onclick = () => tarefa(async () => {
  const i = macros.atual;
  if (estado.lido) {
    // teclas ligadas a esta macro voltam ao padrão; as ligadas às seguintes passam a apontar um número abaixo
    for (const t of TECLAS) {
      const c = estado.teclas[t.k]?.codigo; if (!c || c[0] !== 0x03) continue;
      if (c[3] === i) await remapear(t.k, t.padrao);
      else if (c[3] > i) await remapear(t.k, [c[0], c[1], c[2], c[3] - 1]);
    }
  }
  macros.lista.splice(i, 1);
  if (!macros.lista.length) macros.lista.push({ nome: 'macro', acoes: [] });
  macros.atual = Math.min(i, macros.lista.length - 1); $('#macro-nome').value = macroAtual().nome; salvarMacrosLocal();
  if (estado.lido) {
    const cheias = macros.lista.filter((m) => m.acoes.length);
    for (const cmd of K.gravarMacros(cheias.map((m) => ({ nome: m.nome, acoes: m.acoes })))) await enviar(cmd);
  }
  desenharTeclado(); mostrarMacro(); avisar('Macro apagada.');
});

// ---------------- Combinação de teclas (remapear) ----------------
for (const id of ['combo-k1', 'combo-k2']) {
  const s = $('#' + id); s.append(new Option('— nenhuma —', '0'));
  for (const t of ALVOS.filter((a) => a.g === 'Teclas')) s.append(new Option(t.n, t.c[3]));
}
$('#combo-aplicar').onclick = () => tarefa(async () => {
  exigirLeitura(); const [k] = exigirSel(1, 1);
  const mods = $$('[data-mod]').filter((c) => c.checked).reduce((s, c) => s | Number(c.dataset.mod), 0);
  const k1 = Number($('#combo-k1').value), k2 = Number($('#combo-k2').value);
  if (!mods || !(k1 || k2)) throw new Error('Escolha pelo menos 1 modificador e 1 tecla.');
  const c = [0, mods, k1 || k2, k1 ? k2 : 0];
  await remapear(k, c, camadaRemap()); desenharTeclado();
  $('#remap-atual').textContent = `${porIndice[k].r}: ${nomeCodigo(c)}`; avisar('Combinação aplicada.');
});

// ---------------- Mural ----------------
let subAtiva = 'luz';
const mural = { cores: Object.fromEntries(TECLAS.map((t) => [t.k, [0, 0, 0]])), transmitindo: false, timer: null, pintando: false, t0: 0, quadros: 0 };
const hexParaRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbCss = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
function pintarTeclaMural(el, k) {
  const c = mural.cores[k]; el.style.background = rgbCss(c);
  el.style.color = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 140 ? '#111' : '';
}
function pintarCom(k) { mural.cores[k] = hexParaRgb($('#mural-cor').value); const el = document.querySelector(`.tecla[data-k="${k}"]`); if (el) pintarTeclaMural(el, k); }
$('#teclado').addEventListener('pointerdown', (ev) => {
  if (subAtiva !== 'mural') return; const d = ev.target.closest('.tecla'); if (!d) return;
  mural.pintando = true; pintarCom(Number(d.dataset.k));
});
$('#teclado').addEventListener('pointerover', (ev) => {
  if (subAtiva !== 'mural' || !mural.pintando) return; const d = ev.target.closest('.tecla'); if (d) pintarCom(Number(d.dataset.k));
});
window.addEventListener('pointerup', () => { mural.pintando = false; });
$('#mural-preencher').onclick = () => { for (const t of TECLAS) mural.cores[t.k] = hexParaRgb($('#mural-cor').value); desenharTeclado(); };
$('#mural-limpar').onclick = () => { for (const t of TECLAS) mural.cores[t.k] = [0, 0, 0]; desenharTeclado(); };

/** Cores do quadro atual conforme o modo (pintura fixa, arco-íris animado ou respiração). */
// Coluna/fileira de cada tecla pelo layout do modelo (o Mural e o modo música valem para qualquer tamanho)
let TECLAS_MUSICA = posicoesMural();
const colunaDe = (k) => TECLAS_MUSICA.find((t) => t.k === k)?.coluna ?? 0;
function hsvRgb(h, s, v) { const f = (n) => { const k = (n + h * 6) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return [f(5), f(3), f(1)]; }
const audio = { stream: null, ctx: null, an: null, buf: null, ganho: new GanhoAutomatico() };
async function iniciarAudio() {
  if (audio.an) return;
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); }
  catch (e) { throw new Error('Não consegui ouvir o som do PC: ' + e.message); }
  stream.getVideoTracks().forEach((t) => t.stop());           // só o áudio interessa
  if (!stream.getAudioTracks().length) throw new Error('O Windows não entregou o som do PC.');
  const ctx = new AudioContext(); const an = ctx.createAnalyser();
  an.fftSize = 2048; an.smoothingTimeConstant = 0.55;
  ctx.createMediaStreamSource(stream).connect(an);
  Object.assign(audio, { stream, ctx, an, buf: new Uint8Array(an.frequencyBinCount), ganho: new GanhoAutomatico() });
}
function pararAudio() {
  audio.stream?.getTracks().forEach((t) => t.stop()); audio.ctx?.close().catch(() => {});
  Object.assign(audio, { stream: null, ctx: null, an: null, buf: null }); $('#musica-nivel').textContent = '';
}
function niveisMusica() {
  if (!audio.an) return new Array(16).fill(0);
  audio.an.getByteFrequencyData(audio.buf);
  const v = audio.ganho.aplicar(bandas(audio.buf, audio.ctx.sampleRate, 16), Number($('#musica-sens').value));
  $('#musica-nivel').textContent = 'Som: ' + '▁▂▃▄▅▆▇█'.split('').filter((_, i) => i < Math.round(Math.max(...v) * 8)).join('');
  return v;
}
function quadroAtual() {
  const modo = $('#mural-modo').value; const t = (performance.now() - mural.t0) / 1000;
  if (modo === 'pintura') return mural.cores;
  if (modo.startsWith('musica-')) return quadroMusica(modo.slice(7), TECLAS_MUSICA, niveisMusica(), t, hexParaRgb($('#mural-cor').value));
  const out = {};
  for (const tc of TECLAS) {
    if (modo === 'arcoiris') out[tc.k] = hsvRgb(((colunaDe(tc.k) / 16.5) + t * 0.25) % 1, 1, 1);
    else { const b = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * 2)); out[tc.k] = hexParaRgb($('#mural-cor').value).map((c) => Math.round(c * b)); }
  }
  return out;
}
/** Pacotes de um quadro do Mural no formato da conexão: cabo = mensagens 08 01 (como o site no modo Wired); receptor = pacotes de 19 bytes. */
function pacotesMuralDaConexao(cores) {
  return estado.conexao?.modo === 'cabo'
    ? K.mensagensMuralCabo(K.gruposPorCor(K.reduzirCoresMural(cores)))
    : K.pacotesMural(K.gruposPorCor(cores));
}
async function enviarQuadroMural(cores) {
  const ind = indicadorMic();   // mic na Home: a cor vai por cima em cada quadro
  if (ind) cores = { ...cores, [Modos.TECLA_MIC]: Modos.CORES_MIC[ind] };
  const pacotes = pacotesMuralDaConexao(cores);
  exigirModo([0, 0]);   // o Mural muda as cores: conta como gravação
  const ex = estado.conexao?.modo === 'cabo' ? hex(pacotes[0].subarray(0, 7 + pacotes[0][6])) : hex(pacotes[0]);
  await confirmarPrimeiroEnvio({ tipo: 'mural', mostrar: ex + `\n(${pacotes.length} pacotes por quadro, sem confirmação do teclado, ~8 quadros/s)` });
  await estado.tr.enviarSemConfirmacao(pacotes);
}
async function transmitirMural() {
  if (!estado.tr) throw new Error('Conecte o teclado primeiro.');
  if ($('#mural-modo').value.startsWith('musica-')) await iniciarAudio();
  await enviarQuadroMural(quadroAtual());
  mural.transmitindo = true; mural.t0 = performance.now(); mural.quadros = 0;
  $('#mural-transmitir').textContent = 'Parar transmissão';
  let ocupado = false;
  mural.timer = setInterval(async () => {
    if (ocupado) return; ocupado = true;
    try { await enviarQuadroMural(quadroAtual()); mural.quadros++; if ($('#mural-modo').value !== 'pintura') desenharTecladoMural(); }
    catch (e) { avisar('Mural interrompido: ' + e.message, true); pararMural(false); }
    finally { ocupado = false; }
  }, 1000 / Number($('#mural-fps').value));   // 8 quadros/s como o site (ou 12)
  registrar('MURAL INICIADO', new Uint8Array(0));
}
function desenharTecladoMural() {
  const q = quadroAtual();
  for (const t of TECLAS) { const el = document.querySelector(`.tecla[data-k="${t.k}"]`); if (el) { el.style.background = rgbCss(q[t.k]); } }
}
async function pararMural(mandarPreto = true) {
  clearInterval(mural.timer); mural.timer = null; pararAudio();
  const estava = mural.transmitindo; mural.transmitindo = false;
  $('#mural-transmitir').textContent = 'Transmitir ao vivo';
  if (estava) registrar(`MURAL PARADO (${mural.quadros} quadros enviados; pacotes omitidos do registro)`, new Uint8Array(0));
  if (mandarPreto && estado.tr) await estado.tr.enviarSemConfirmacao(pacotesMuralDaConexao(Object.fromEntries(TECLAS.map((t) => [t.k, [0, 0, 0]]))));
  if (subAtiva === 'mural') desenharTeclado();
}
$('#mural-transmitir').onclick = () => tarefa(() => (mural.transmitindo ? pararMural() : transmitirMural()));

// ---------------- Funções básicas ----------------
function mostrarFuncoes() {
  $$('[data-funcao]').forEach((c) => { c.checked = estado.funcoes[c.dataset.funcao] === 1; });
  if (estado.funcoes.hibernacao !== undefined) $('#fn-hibernacao').value = estado.funcoes.hibernacao;
  const pol = $('#fn-polling');
  if (!pol.options.length) for (const v of [3, 2, 1, 0, 6, 5, 4]) pol.append(new Option(K.POLLING[v], v));
  [...pol.options].filter((o) => o.dataset.extra).forEach((o) => o.remove());
  if (estado.polling != null && !(estado.polling in K.POLLING)) { const o = new Option(`outra (código ${estado.polling})`, estado.polling); o.dataset.extra = 1; pol.append(o); }
  if (estado.polling != null) pol.value = estado.polling;
  if (estado.perfil != null) $('#fn-perfil').value = estado.perfil;
}
function funcoesDaTela() {
  const f = {};
  $$('[data-funcao]').forEach((c) => { f[c.dataset.funcao] = c.checked ? 1 : 0; });
  f.hibernacao = Number($('#fn-hibernacao').value);
  return f;
}
async function aplicarFuncoes(novas) {
  for (const [f, v] of Object.entries(novas)) {
    if (estado.funcoes[f] === v) continue;
    await enviar(K.gravarFuncao(f, v));
    estado.funcoes[f] = v;
  }
}
$('#fn-aplicar').onclick = () => tarefa(async () => {
  exigirLeitura();
  const novas = funcoesDaTela();
  if (novas.hibernacao !== 0 && novas.hibernacao < K.HIBERNACAO_MIN) throw new Error(`Hibernação: 0 ou ≥ ${K.HIBERNACAO_MIN} s.`);
  await aplicarFuncoes(novas);
  const pol = Number($('#fn-polling').value);
  if (pol !== estado.polling) {
    if (!(pol in K.POLLING)) throw new Error('Taxa de retorno não suportada pelo app.');
    await enviar(K.gravarPolling(pol)); estado.polling = pol;
  }
  avisar('Funções básicas aplicadas.');
});
$('#fn-perfil-trocar').onclick = () => tarefa(async () => {
  exigirLeitura(); const p = Number($('#fn-perfil').value);
  if (p === estado.perfil) { avisar('Este perfil já está ativo.'); return; }
  await enviar(K.gravarPerfil(p)); estado.perfil = p;
  avisar('Perfil trocado. Lendo a configuração dele…'); await lerTudo();
});

// ---------------- Feedback visual ----------------
const fb = { ativo: false, timer: null, ultimo: {}, hist: [], teclaAtual: null, pico: 0, iniciadoEm: 0 };
const JANELA_MS = 6000, MAX_MM = 4.0;
const mm3 = (p) => K.passosParaMm(p).toFixed(3).replace('.', ',') + ' mm';

window.__fbDiag = { espontaneas: 0, profundidade: 0, maxPassos: 0, teclas: {} };
function aoProfundidade(msg) {
  const dg = window.__fbDiag; dg.espontaneas++;
  if (!K.ehProfundidade(msg)) return;
  const p = K.interpretar.profundidade(msg);
  dg.profundidade++; dg.maxPassos = Math.max(dg.maxPassos, p.passos); dg.teclas[p.tecla] = Math.max(dg.teclas[p.tecla] || 0, p.passos);
  if (!porIndice[p.tecla]) return;
  const agora = performance.now();
  // teclas que pararam de mandar dados por >400 ms voltam a 0 no desenho
  const ant = fb.ultimo[p.tecla];
  fb.ultimo[p.tecla] = { ...p, t: agora };
  // o gráfico acompanha a última tecla apertada de verdade (> 0,05 mm)
  if (p.passos > 10 && fb.teclaAtual !== p.tecla) { fb.teclaAtual = p.tecla; fb.pico = 0; fb.hist = []; }
  if (p.tecla === fb.teclaAtual) {
    fb.hist.push({ t: agora, mm: K.passosParaMm(p.passos), acionada: p.acionada });
    fb.pico = Math.max(fb.pico, p.passos);
  }
  if (!ant || ant.passos !== p.passos || ant.acionada !== p.acionada) pintarTecla(p.tecla);
}

function pintarTecla(k) {
  const el = document.querySelector(`.tecla[data-k="${k}"]`); if (!el) return;
  const u = fb.ultimo[k];
  if (!fb.ativo || !u) { el.classList.remove('prof', 'acionada'); el.style.removeProperty('--fb'); return; }
  el.classList.add('prof'); el.classList.toggle('acionada', u.acionada);
  el.style.setProperty('--fb', `${Math.min(100, (K.passosParaMm(u.passos) / MAX_MM) * 100)}%`);
  let s = el.querySelector('small'); if (!s) { s = document.createElement('small'); el.append(s); }
  s.className = ''; s.textContent = K.passosParaMm(u.passos).toFixed(2);
}

function desenharGrafico() {
  const c = $('#fb-grafico'); const g = c.getContext('2d'); const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const agora = performance.now();
  fb.hist = fb.hist.filter((h) => agora - h.t <= JANELA_MS);
  const y = (mm) => 10 + (mm / MAX_MM) * (H - 20);     // 0 mm em cima, fundo embaixo (como o curso da tecla)
  g.font = '11px Segoe UI'; g.fillStyle = '#6b7080'; g.strokeStyle = '#2d3038'; g.lineWidth = 1;
  for (let mm = 0; mm <= MAX_MM; mm += 0.5) { g.beginPath(); g.moveTo(40, y(mm)); g.lineTo(W, y(mm)); g.stroke(); g.fillText(mm.toFixed(1), 6, y(mm) + 4); }
  const k = fb.teclaAtual;
  const atu = k != null && estado.teclas[k] ? K.passosParaMm(estado.teclas[k].atuacao) : null;
  if (atu != null) { g.setLineDash([6, 4]); g.strokeStyle = '#e0303a'; g.beginPath(); g.moveTo(40, y(atu)); g.lineTo(W, y(atu)); g.stroke(); g.setLineDash([]); }
  if (fb.hist.length > 1) {
    g.strokeStyle = '#3a6df0'; g.lineWidth = 2; g.beginPath();
    fb.hist.forEach((h, i) => { const x = 40 + ((h.t - (agora - JANELA_MS)) / JANELA_MS) * (W - 40); i ? g.lineTo(x, y(h.mm)) : g.moveTo(x, y(h.mm)); });
    g.stroke();
  }
  // painel de números
  const u = k != null ? fb.ultimo[k] : null;
  $('#fb-tecla').textContent = k != null ? porIndice[k].r : '—';
  $('#fb-prof').textContent = mm3(u ? u.passos : 0);
  $('#fb-pico').textContent = mm3(fb.pico);
  $('#fb-estado').textContent = u?.acionada ? 'acionada' : 'solta';
  $('#fb-sensor').textContent = u ? u.sensor : '—';
  // teclas que pararam de mandar dados voltam a zero
  for (const [kk, v] of Object.entries(fb.ultimo)) if (v.passos && agora - v.t > 400) { v.passos = 0; v.acionada = false; pintarTecla(Number(kk)); }
  if (fb.ativo) requestAnimationFrame(desenharGrafico);
}

async function iniciarMonitor() {
  if (!estado.tr) throw new Error('Conecte o teclado primeiro.');
  await enviar(K.monitorManter());
  fb.ativo = true; fb.ultimo = {}; fb.hist = []; fb.pico = 0; fb.teclaAtual = null; quadrosMonitor = 0;
  $('#fb-botao').textContent = 'Parar monitoramento';
  desenharTeclado();
  fb.timer = setInterval(() => enviar(K.monitorManter()).catch((e) => { avisar('Monitoramento interrompido: ' + e.message, true); pararMonitor(false); }), 1000);
  requestAnimationFrame(desenharGrafico);
}
async function pararMonitor(mandar = true) {
  clearInterval(fb.timer); fb.timer = null;
  const estava = fb.ativo; fb.ativo = false;
  $('#fb-botao').textContent = 'Iniciar monitoramento';
  desenharTeclado();
  if (estava) registrar(`MONITOR (${quadrosMonitor} quadros de profundidade/ACKs omitidos)`, new Uint8Array(0));
  if (mandar && estado.tr) await enviar(K.monitorParar());
}
$('#fb-botao').onclick = () => tarefa(() => (fb.ativo ? pararMonitor() : iniciarMonitor()));
$('#fb-zerar').onclick = () => { fb.pico = 0; };
window.addEventListener('beforeunload', () => { if (mural.transmitindo) pararMural(); });
window.addEventListener('resize', () => { clearTimeout(window._redesenho); window._redesenho = setTimeout(desenharTeclado, 150); });
window.addEventListener('beforeunload', () => { if (fb.ativo) estado.tr?.trocar(K.monitorParar().msg).catch(() => {}); });

// ---------------- Headset (Windows + Equalizer APO) ----------------
const hs = { saida: null, mic: null, apo: { instalado: false } };
const eq = JSON.parse(localStorage.getItem('eq') || 'null') || { ligado: true, ganhos: [...PREDEFINICOES['Plano']] };
const ehHeadset = (d) => /USB Audio Device/i.test(d.Nome);

function montarFaixas() {
  const el = $('#eq-faixas'); el.innerHTML = '';
  FAIXAS_HZ.forEach((hz, i) => {
    const f = document.createElement('div'); f.className = 'eq-faixa';
    const v = document.createElement('b'); const r = document.createElement('input');
    r.type = 'range'; r.min = -LIMITE_DB; r.max = LIMITE_DB; r.step = 0.5; r.value = eq.ganhos[i];
    const mostrar = () => { v.textContent = (eq.ganhos[i] > 0 ? '+' : '') + eq.ganhos[i]; };
    r.oninput = () => { eq.ganhos[i] = Number(r.value); $('#eq-predef').value = ''; mostrar(); };
    const nome = document.createElement('span'); nome.textContent = hz >= 1000 ? `${hz / 1000}k` : hz;
    mostrar(); f.append(v, r, nome); el.append(f);
  });
  $('#eq-ligado').checked = eq.ligado;
}
$('#eq-predef').append(new Option('(personalizado)', ''));
for (const n of Object.keys(PREDEFINICOES)) $('#eq-predef').append(new Option(n, n));
$('#eq-predef').onchange = () => { const p = PREDEFINICOES[$('#eq-predef').value]; if (p) { eq.ganhos = [...p]; montarFaixas(); } };
$('#eq-ligado').onchange = () => { eq.ligado = $('#eq-ligado').checked; };

async function aplicarEq() {
  if (!hs.apo.instalado) throw new Error('Instale o Equalizer APO.');
  if (!hs.saida) throw new Error('Headset não encontrado. Ele está conectado?');
  await S.apo.gravar(gerarConfig({ ligado: eq.ligado, ganhos: eq.ganhos, dispositivo: guidDoId(hs.saida.Id) }));
  localStorage.setItem('eq', JSON.stringify(eq));
  hs.apo = await S.apo.estado(); mostrarApo();
}
$('#eq-aplicar').onclick = () => tarefa(async () => { await aplicarEq(); avisar('Equalizador aplicado ao headset.'); });

function mostrarApo() {
  const a = $('#apo-aviso');
  if (!hs.apo.instalado) {
    a.innerHTML = '';
    a.append('Equalizer APO não instalado. ');
    const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Baixar';
    b.title = 'Na instalação, marque "USB Audio Device" e, em "Troubleshooting options", desmarque "Use original APO"';
    b.onclick = () => S.abrir('apo-site'); a.append(b);
  } else {
    // o "original APO" do driver C-Media chiava de um lado só com som 5.1 (filmes)
    a.innerHTML = ''; a.append('Equalizer APO ativo. ');
    const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Configurar';
    b.title = 'Filme com chiado? Marque "Troubleshooting options" e desmarque "Use original APO"';
    b.onclick = () => S.abrir('apo-configurador'); a.append(b);
  }
}

async function atualizarHeadset() {
  const lista = await S.audio.listar();
  hs.saida = lista.find((d) => d.Tipo === 'saida' && ehHeadset(d)) || null;
  hs.mic = lista.find((d) => d.Tipo === 'entrada' && ehHeadset(d)) || null;
  hs.apo = await S.apo.estado();
  const e = $('#hs-estado');
  if (hs.saida) { e.textContent = 'H510 conectado'; e.className = 'ponto on'; }
  else { e.textContent = 'Headset não encontrado'; e.className = 'ponto off'; }
  for (const [d, s, m] of [[hs.saida, 'saida', 'saida'], [hs.mic, 'mic', 'mic']]) {
    $(`#hs-vol-${s}`).disabled = $(`#hs-mudo-${m}`).disabled = !d;
    if (d) { $(`#hs-vol-${s}`).value = d.Volume; $(`#hs-vol-${s}-v`).textContent = d.Volume + '%'; $(`#hs-mudo-${m}`).checked = d.Mudo; }
  }
  mostrarApo();
}
for (const s of ['saida', 'mic']) {
  const disp = () => (s === 'saida' ? hs.saida : hs.mic);
  $(`#hs-vol-${s}`).oninput = (ev) => ($(`#hs-vol-${s}-v`).textContent = ev.target.value + '%');
  $(`#hs-vol-${s}`).onchange = (ev) => tarefa(() => S.audio.definir(disp().Id, Number(ev.target.value), null));
  $(`#hs-mudo-${s}`).onchange = (ev) => tarefa(() => S.audio.definir(disp().Id, null, ev.target.checked));
}
$('#hs-atualizar').onclick = () => tarefa(atualizarHeadset);
$('#hs-abrir-som').onclick = () => S.abrir('som');
$('#hs-abrir-espacial').onclick = () => S.abrir('som-espacial');

// ---------------- Perfis ----------------
function perfilAtual() {
  const teclas = {};
  for (const [k, v] of Object.entries(estado.teclas)) teclas[k] = { atuacao: v.atuacao, rapid: v.rapid, codigo: v.codigo, zona: v.zona };
  const lido = estado.lido;   // sem leitura do teclado, o perfil não leva valores do teclado
  return { versao: 1, salvoEm: new Date().toISOString(), luz: lido ? estado.luz : null, funcoes: lido ? estado.funcoes : null,
    mural: mural.cores, teclas: lido ? teclas : {}, cores: lido ? estado.cores : null, macros: macros.lista, headset: { eq: { ...eq, ganhos: [...eq.ganhos] } } };
}
async function listarPerfis(sel) {
  const s = $('#perfil-lista'); s.length = 1;
  for (const n of await S.perfis.listar()) s.append(new Option(n, n));
  if (sel) s.value = sel;
}
async function pedirTexto(texto, inicial = '') {
  return new Promise((ok) => {
    const d = $('#pergunta'); $('#perg-texto').textContent = texto; $('#perg-valor').value = inicial;
    const fim = (v) => { d.close(); ok(v); };
    $('#perg-sim').onclick = () => fim($('#perg-valor').value.trim()); $('#perg-nao').onclick = () => fim(null); d.oncancel = () => fim(null);
    d.showModal();
  });
}
$('#perfil-salvar').onclick = () => tarefa(async () => {
  const nome = await pedirTexto('Nome do perfil (ex.: Jogo, Digitação):', $('#perfil-lista').value || '');
  if (!nome) return;
  const n = await S.perfis.salvar(nome, perfilAtual()); await listarPerfis(n); avisar(`Perfil "${n}" salvo.`);
});
$('#perfil-apagar').onclick = () => tarefa(async () => {
  const n = $('#perfil-lista').value; if (!n) return;
  await S.perfis.apagar(n); await listarPerfis(); avisar(`Perfil "${n}" apagado.`);
});
$('#perfil-aplicar').onclick = () => tarefa(async () => {
  const n = $('#perfil-lista').value; if (!n) throw new Error('Escolha um perfil na lista.');
  const p = await S.perfis.ler(n);
  if (p.headset?.eq) {   // o headset não depende do teclado conectado
    Object.assign(eq, p.headset.eq); montarFaixas();
    if (hs.apo.instalado && hs.saida) await aplicarEq();
  }
  if (!estado.lido) { avisar(`Perfil "${n}": só o fone (teclado desconectado).`); return; }
  if (p.luz) await aplicarLuz(p.luz);
  if (p.funcoes) { await aplicarFuncoes(p.funcoes); mostrarFuncoes(); }
  if (p.mural) for (const [k, c] of Object.entries(p.mural)) if (mural.cores[k]) mural.cores[k] = c;
  const ks = Object.keys(p.teclas).map(Number).filter((k) => porIndice[k]); let i = 0;
  for (const k of ks) {
    const alvo = p.teclas[k], atual = estado.teclas[k];
    if (alvo.atuacao !== atual.atuacao) { await enviar(K.gravarAtuacao(k, alvo.atuacao)); atual.atuacao = alvo.atuacao; }
    const r = alvo.rapid, a = atual.rapid;
    if (r.ligado !== a.ligado || r.pressionar !== a.pressionar || r.soltar !== a.soltar) { await enviar(K.gravarRapid(k, r.ligado, r.pressionar, r.soltar)); atual.rapid = { ...r }; }
    if (alvo.codigo && K.codigoPermitido(alvo.codigo) && hex(alvo.codigo) !== hex(atual.codigo)) await remapear(k, alvo.codigo);
    const z = alvo.zona, za = atual.zona;
    if (z && (!za || z.superior !== za.superior || z.inferior !== za.inferior || z.ligado !== za.ligado)) { await enviar(K.gravarZonaMorta(k, z.superior, z.inferior, z.ligado)); atual.zona = { ...z }; }
    progresso(++i, ks.length, 'Aplicando perfil');
  }
  if (Array.isArray(p.macros) && JSON.stringify(p.macros) !== JSON.stringify(macros.lista)) {
    macros.lista = p.macros; macros.atual = 0; salvarMacrosLocal(); mostrarMacro();
    if (macros.lista.every((m) => m.acoes.length)) await gravarMacrosNoTeclado();
  }
  if (p.cores) await gravarCoresDe(Object.fromEntries(TECLAS.map((t) => [t.k, p.cores[t.k] || [0, 0, 0]])));
  mostrarLuz(); desenharTeclado(); avisar(`Perfil "${n}" aplicado.`);
});

// ---------------- Modos (teclado + fone): prontos, "Meus modos", mic na Home e troca automática ----------------
// Definições e plano de comandos em modos/modos.mjs; aqui só a execução, pelo mesmo enviar() de sempre
// (bloqueio por modo de conexão, confirmação do 1º envio e conferência do eco da gravação).
let aplicandoModo = false;
let modoParaTeclado = null;   // modo aplicado sem o teclado responder (dormindo, desligado): vai quando ele responder
let meusModos = [];
const todosModos = () => [...Modos.MODOS, ...meusModos];
const modoPorId = (id) => todosModos().find((m) => m.id === id) ?? null;
const modoAtivo = () => localStorage.getItem('modoAtivo');
const tecladoConfiguravel = () => !!(estado.tr && estado.conexao?.config === 'confirmado');
const micNaHome = () => localStorage.getItem('micNaHome') === '1';
/** Cor do mic para a Home, ou null (opção desligada, sem mic, ou modo que não mostra — ex.: Filmes, Música). */
const indicadorMic = (m = modoPorId(modoAtivo())) => (micNaHome() && hs.mic && m?.micNaLuz !== false ? (hs.mic.Mudo ? 'mudo' : 'ativo') : null);
const rgbHex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

function marcarModo(id, aplicando = false) {
  for (const b of $$('#modos-botoes button[data-modo]')) {
    b.classList.toggle('ativo', b.dataset.modo === id && !aplicando);
    b.classList.toggle('aplicando', b.dataset.modo === id && aplicando);
  }
}
function dicaEspacial(m) {
  const d = $('#modo-dica');
  if (m.fone.espacial == null) { d.hidden = true; return; }
  d.innerHTML = '';
  d.append(`Som espacial (Windows Sonic): ${m.fone.espacial ? 'ligue' : 'desligue'} para o modo ${m.nome}. `);
  const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Abrir configuração';
  b.onclick = () => S.abrir('som-espacial');
  d.append(b); d.hidden = false;
}

async function aplicarModo(id, { automatico = null } = {}) {
  const m = modoPorId(id);
  if (!m) throw new Error('Modo desconhecido.');
  if (aplicandoModo) throw new Error('Já existe um modo sendo aplicado.');
  aplicandoModo = true; marcarModo(id, true);
  const avisos = [];
  try {
    // o EQ de antes do primeiro modo vai para o perfil de segurança "antes-dos-modos"
    if (!localStorage.getItem('eqAntesDosModos')) localStorage.setItem('eqAntesDosModos', JSON.stringify(eq));

    // ---- Microfone primeiro: a cor da Home (se ligada) já sai certa junto com as cores do modo ----
    await atualizarHeadset().catch((e) => console.error(e));
    // só muta se o modo pede; só desmuta se foi um modo que mutou (não mexe no mudo de quem usa Discord etc.)
    const mutar = m.fone.micMudo === true, mutadoPorModo = localStorage.getItem('micMudoPorModo') === '1';
    if (hs.mic && (mutar || mutadoPorModo)) {
      await S.audio.definir(hs.mic.Id, null, mutar); hs.mic.Mudo = mutar; $('#hs-mudo-mic').checked = mutar;
      if (mutar) localStorage.setItem('micMudoPorModo', '1'); else localStorage.removeItem('micMudoPorModo');
    }

    // ---- Teclado ---- (sem resposta agora: fica pendente e vai quando o teclado responder)
    modoParaTeclado = tecladoConfiguravel() ? null : id;
    if (tecladoConfiguravel()) { try {
      if (mural.transmitindo && !m.mural) await pararMural();
      if (!estado.lido) await lerTudo();
      if (!localStorage.getItem('backupModos')) {
        const p = perfilAtual(); p.headset.eq = JSON.parse(localStorage.getItem('eqAntesDosModos'));
        await S.perfis.salvar('antes-dos-modos', p); localStorage.setItem('backupModos', new Date().toISOString());
        await listarPerfis();
      }
      const passos = Modos.planejarTeclado(m, estado, { indicador: indicadorMic(m) });
      const dev = estado.dev;   // se a conexão mudar no meio (ex.: tirou o cabo), para em vez de seguir por outra
      let i = 0;
      for (const p of passos) {
        if (estado.dev !== dev) throw new Error(`Conexão mudou. Clique em ${m.nome} de novo.`);
        await enviar(p.cmd); p.depois(estado); progresso(++i, passos.length, `Modo ${m.nome}`);
      }
      if (m.mural) {
        $('#mural-modo').value = m.mural;   // pelo cabo ou pelo receptor, cada um no seu formato
        if (!mural.transmitindo) await transmitirMural().catch((e) => avisos.push('luz da música não iniciou'));
      }
      mostrarLuz(); mostrarFuncoes(); desenharTeclado();
    } catch (e) {
      if (e.message !== 'Envio cancelado.') modoParaTeclado = id;
      throw e;
    } } else {
      avisos.push(bt.presente ? 'teclado no Bluetooth' : 'teclado desconectado');
    }

    // ---- Equalizador ----
    if (!hs.saida) avisos.push('fone não encontrado');
    else if (!hs.apo.instalado) avisos.push('sem Equalizer APO');
    else {
      eq.ligado = true; eq.ganhos = Modos.ganhosDoModo(m); montarFaixas(); $('#eq-predef').value = m.fone.eq ?? '';
      await aplicarEq().catch(() => avisos.push('EQ falhou'));
    }

    localStorage.setItem('modoAtivo', id); S.modos.ativo(id);
    dicaEspacial(m);
    avisar(`Modo ${m.nome}${automatico ? ' (auto)' : ''}.` + (avisos.length ? ` (${avisos.join('; ')})` : ''), false);
  } finally {
    aplicandoModo = false; marcarModo(modoAtivo());
    if (autoPendente) tarefa(processarAuto);   // programas mudaram enquanto o modo era aplicado
  }
}

function montarBarraModos() {
  const bar = $('#modos-botoes'); bar.innerHTML = '';
  for (const m of todosModos()) {
    const b = document.createElement('button');
    b.dataset.modo = m.id; b.textContent = `${m.icone} ${m.nome}`; b.title = m.resumo || 'Modo criado por você';
    b.onclick = () => tarefa(() => aplicarModo(m.id));
    bar.append(b);
    if (!Modos.IDS_PRONTOS.has(m.id)) {
      const e = document.createElement('button'); e.className = 'editar'; e.textContent = '✎'; e.title = `Editar "${m.nome}"`;
      e.onclick = () => abrirEditor(m); bar.append(e);
    }
  }
  const n = document.createElement('button'); n.className = 'novo'; n.textContent = '+'; n.title = 'Criar um modo seu';
  n.onclick = () => abrirEditor(null); bar.append(n);
  S.modos.registrar(todosModos().map(({ id, nome }) => ({ id, nome })));
  if (modoAtivo()) { marcarModo(modoAtivo()); S.modos.ativo(modoAtivo()); }
  const sel = $('#auto-modo'); sel.innerHTML = '';
  for (const m of todosModos()) sel.append(new Option(`${m.icone} ${m.nome}`, m.id));
  mostrarAuto();
}
S.modos.aoPedir((id) => tarefa(() => aplicarModo(id)));   // menu "Modo" da bandeja

// ---- Meus modos: formulário ----
let editando = null;
const GRUPOS_ED = ['movimento', 'acao', 'armas', 'resto'];
function campo(tipo, id, attrs = {}) {
  const i = document.createElement('input'); i.type = tipo; i.id = id;
  for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v);
  return i;
}
function rotulo(...filhos) { const l = document.createElement('label'); l.append(...filhos); return l; }
(function montarEditor() {
  const tb = $('#me-grupos');
  const mmAttrs = (min, max, step) => ({ min, max, step });
  for (const g of GRUPOS_ED) {
    const tr = document.createElement('tr');
    const th = document.createElement('th'); th.textContent = Modos.NOMES_GRUPOS[g];
    const td1 = document.createElement('td'); td1.append(campo('number', `me-${g}-atu`, mmAttrs(0.1, 3.5, 0.05)));
    const td2 = document.createElement('td');
    td2.append(rotulo(campo('checkbox', `me-${g}-rt`), ' ligado '), campo('number', `me-${g}-rtp`, mmAttrs(0.005, 3.5, 0.005)), ' / ', campo('number', `me-${g}-rts`, mmAttrs(0.005, 3.5, 0.005)));
    const td3 = document.createElement('td');
    td3.append(rotulo(campo('checkbox', `me-${g}-zm`), ' ligada '), campo('number', `me-${g}-zs`, mmAttrs(0, 0.5, 0.005)), ' / ', campo('number', `me-${g}-zi`, mmAttrs(0, 0.5, 0.005)));
    tr.append(th, td1, td2, td3); tb.append(tr);
  }
  for (const g of GRUPOS_ED) $('#me-luz-cores').append(rotulo(Modos.NOMES_GRUPOS[g] + ' ', campo('color', `me-cor-${g}`)));
  for (const [id, nome] of Object.entries(K.EFEITOS)) if (Number(id) !== 0x13) $('#me-efeito').append(new Option(nome, id));
  $('#me-luz-tipo').onchange = () => { const t = $('#me-luz-tipo').value; $('#me-luz-cores').hidden = t !== 'cores'; $('#me-luz-efeito').hidden = t !== 'efeito'; };
  $('#me-brilho').oninput = () => ($('#me-brilho-v').textContent = $('#me-brilho').value);
})();

function preencherEditor(m, novo) {
  $('#me-nome').value = novo ? `${m.nome} (meu)`.slice(0, 30) : m.nome;
  $('#me-icone').value = novo && Modos.IDS_PRONTOS.has(m.id) ? '⭐' : m.icone;
  for (const g of GRUPOS_ED) {
    const t = m.grupos[g];
    $(`#me-${g}-atu`).value = t.atuacao;
    $(`#me-${g}-rt`).checked = !!t.rapid; $(`#me-${g}-rtp`).value = t.rapid?.[0] ?? 0.1; $(`#me-${g}-rts`).value = t.rapid?.[1] ?? 0.1;
    $(`#me-${g}-zm`).checked = !!t.zona; $(`#me-${g}-zs`).value = t.zona?.[0] ?? 0.05; $(`#me-${g}-zi`).value = t.zona?.[1] ?? 0.05;
  }
  $('#me-luz-tipo').value = m.mural ? 'musica' : m.luz.tipo; $('#me-luz-tipo').onchange();
  $('#me-brilho').value = m.luz.brilho; $('#me-brilho-v').textContent = m.luz.brilho;
  for (const g of GRUPOS_ED) $(`#me-cor-${g}`).value = rgbHex(m.luz.cores?.[g] ?? [255, 255, 255]);
  $('#me-efeito').value = m.luz.tipo === 'efeito' ? m.luz.efeito : 0x01;
  $('#me-efeito-cor').value = rgbHex(m.luz.cor ?? [255, 255, 255]);
  $('#me-aleatoria').checked = !!m.luz.aleatoria; $('#me-velocidade').value = m.luz.velocidade ?? 1;
  $('#me-polling').value = m.polling; $('#me-win').checked = !!m.funcoes.bloqueioWin; $('#me-economia').checked = !!m.funcoes.baixoConsumo;
  const s = $('#me-eq'); s.innerHTML = '';
  for (const n of Object.keys(PREDEFINICOES)) s.append(new Option(n, n));
  s.append(new Option('Equalizador atual (aba Headset)', '__atual'));
  if (m.fone.ganhos) { s.append(new Option('Curva própria deste modo', '__proprio')); s.dataset.proprio = JSON.stringify(m.fone.ganhos); }
  s.value = m.fone.ganhos ? '__proprio' : m.fone.eq;
  $('#me-mic').checked = !!m.fone.micMudo;
  $('#me-home').checked = m.micNaLuz !== false;
  $('#me-espacial').value = m.fone.espacial == null ? '' : m.fone.espacial ? '1' : '0';
}
function abrirEditor(m) {
  editando = m;
  $('#me-titulo').textContent = m ? `Editar "${m.nome}"` : 'Novo modo';
  const base = $('#me-base'); base.innerHTML = '';
  for (const x of todosModos()) base.append(new Option(`${x.icone} ${x.nome}`, x.id));
  base.value = m ? m.id : (modoPorId(modoAtivo()) ? modoAtivo() : 'cs2');
  base.onchange = () => preencherEditor(modoPorId(base.value), !editando);
  preencherEditor(m ?? modoPorId(base.value), !m);
  $('#me-apagar').hidden = !m; $('#me-erro').textContent = '';
  $('#modo-editor').showModal();
}
function lerEditor() {
  const n = (sel) => Number($(sel).value);
  const grupos = Object.fromEntries(GRUPOS_ED.map((g) => [g, {
    atuacao: n(`#me-${g}-atu`),
    rapid: $(`#me-${g}-rt`).checked ? [n(`#me-${g}-rtp`), n(`#me-${g}-rts`)] : null,
    zona: $(`#me-${g}-zm`).checked ? [n(`#me-${g}-zs`), n(`#me-${g}-zi`)] : null,
  }]));
  const tipo = $('#me-luz-tipo').value, brilho = n('#me-brilho');
  const luz = tipo === 'cores' ? { tipo, brilho, cores: Object.fromEntries(GRUPOS_ED.map((g) => [g, hexParaRgb($(`#me-cor-${g}`).value)])) }
    : tipo === 'musica' ? { tipo: 'efeito', efeito: 0x0d, aleatoria: true, cor: [255, 255, 255], brilho, velocidade: 2 }
      : { tipo, efeito: n('#me-efeito'), aleatoria: $('#me-aleatoria').checked, cor: hexParaRgb($('#me-efeito-cor').value), brilho, velocidade: n('#me-velocidade') };
  const e = $('#me-eq').value;
  const fone = { micMudo: $('#me-mic').checked, espacial: $('#me-espacial').value === '' ? null : $('#me-espacial').value === '1' };
  if (e === '__atual') fone.ganhos = [...eq.ganhos];
  else if (e === '__proprio') fone.ganhos = JSON.parse($('#me-eq').dataset.proprio);
  else fone.eq = e;
  return {
    id: editando?.id ?? 'meu-' + Date.now().toString(36), nome: $('#me-nome').value, icone: $('#me-icone').value || '⭐',
    resumo: 'Modo criado por você', grupos, luz, polling: n('#me-polling'),
    funcoes: { bloqueioWin: $('#me-win').checked ? 1 : 0, baixoConsumo: $('#me-economia').checked ? 1 : 0 }, fone,
    ...(tipo === 'musica' ? { mural: 'musica-espectro' } : {}),
    ...($('#me-home').checked ? {} : { micNaLuz: false }),
  };
}
$('#me-cancelar').onclick = () => $('#modo-editor').close();
$('#me-salvar').onclick = () => tarefa(async () => {
  let m;
  try { m = Modos.validarModo(lerEditor()); } catch (e) { $('#me-erro').textContent = e.message; return; }
  const i = meusModos.findIndex((x) => x.id === m.id);
  if (i >= 0) meusModos[i] = m; else meusModos.push(m);
  await S.dados.salvar('modos-meus', meusModos);
  $('#modo-editor').close(); montarBarraModos();
  avisar(`Modo "${m.nome}" salvo.`);
});
$('#me-apagar').onclick = () => tarefa(async () => {
  if (!editando || !confirm(`Apagar o modo "${editando.nome}"?`)) return;
  meusModos = meusModos.filter((x) => x.id !== editando.id);
  await S.dados.salvar('modos-meus', meusModos);
  auto.regras = auto.regras.filter((r) => r.modo !== editando.id); await S.dados.salvar('automatico', auto);
  if (modoAtivo() === editando.id) localStorage.removeItem('modoAtivo');
  $('#modo-editor').close(); montarBarraModos(); avisar('Modo apagado.');
});

// ---- Microfone na tecla Home (gravada como F24; o app escuta F24 em qualquer programa) ----
let luzMicOcupada = false;
/** Modo ativo com luz no ritmo da música e o Mural parado (ex.: o app acabou de abrir): retoma o Mural. */
async function retomarMuralDoModo() {
  const m = modoPorId(modoAtivo());
  if (!m?.mural || mural.transmitindo || !tecladoConfiguravel()) return false;
  $('#mural-modo').value = m.mural;
  try { await transmitirMural(); return true; }
  catch (e) { avisar(`Clique em ${m.nome} para retomar a luz.`, true); return false; }
}
async function atualizarLuzMic(restaurar = false) {
  if (!restaurar && !micNaHome()) return;
  if (mural.transmitindo) return;   // o Mural desenha a Home em cada quadro
  if (aplicandoModo || luzMicOcupada || !tecladoConfiguravel()) return;
  if (!estado.lido) {   // app recém-aberto: precisa saber as cores atuais (só leitura, uma vez)
    luzMicOcupada = true;   // outro aperto durante a leitura não começa uma segunda leitura
    try { await lerTudo(); } finally { luzMicOcupada = false; }
  }
  if (!restaurar && (await retomarMuralDoModo())) return;   // Música: a Home vai nos quadros do Mural
  const mAtivo = modoPorId(modoAtivo());
  if (mAtivo?.luz.tipo === 'cores' && estado.luz?.efeito !== 0x13) {
    // modo aplicado antes da 0.10 (ex.: Padrão em cor fixa): passa a luz do modo para cores por tecla, já com a Home
    const passos = Modos.planejarTeclado(mAtivo, estado, { indicador: restaurar ? null : indicadorMic() }).filter((p) => p.etapa === 'luz');
    luzMicOcupada = true;
    try { for (const p of passos) { await enviar(p.cmd); p.depois(estado); } mostrarLuz(); desenharTeclado(); } finally { luzMicOcupada = false; }
    return;
  }
  if (estado.luz?.efeito !== 0x13) {   // só com cores por tecla dá para pintar a Home
    if (!restaurar && indicadorMic()) avisar('Este efeito não mostra a cor da Home.', false);
    return;
  }
  const m = modoPorId(modoAtivo());
  const cores = m?.luz.tipo === 'cores' ? Modos.coresDoModo(m) : { ...estado.cores };
  const ind = restaurar ? null : indicadorMic();
  if (ind) cores[Modos.TECLA_MIC] = Modos.CORES_MIC[ind];
  else if (!m || m.luz.tipo !== 'cores') cores[Modos.TECLA_MIC] = estado.cores?.[0x63] ?? [0, 0, 0];   // sem modo: copia a vizinha (Delete)
  if (hex(cores[Modos.TECLA_MIC]) === hex(estado.cores?.[Modos.TECLA_MIC] ?? [])) return;
  luzMicOcupada = true;
  try {
    for (const { cmd, parte } of Modos.comandosCores(cores)) { await enviar(cmd); for (const x of parte) estado.cores[x.tecla] = x.cor; }
    desenharTeclado();
  } finally { luzMicOcupada = false; }
  const agora = indicadorMic();   // apertou de novo enquanto gravava? acerta a cor
  if (!restaurar && agora && hex(Modos.CORES_MIC[agora]) !== hex(estado.cores[Modos.TECLA_MIC])) tarefa(() => atualizarLuzMic());
}
async function alternarMic() {
  if (!hs.mic) await atualizarHeadset().catch(() => {});
  if (!hs.mic) throw new Error('Microfone não encontrado.');
  const mudo = await S.audio.alternarMudo(hs.mic.Id);   // o Windows lê e inverte: não erra se mudaram o mudo por fora
  localStorage.removeItem('micMudoPorModo');
  hs.mic.Mudo = mudo; $('#hs-mudo-mic').checked = mudo;
  await atualizarLuzMic();
}
async function ligarMicNaHome(ligar) {
  if (!tecladoConfiguravel()) throw new Error('Conecte pelo cabo ou receptor.');
  if (!estado.lido) await lerTudo();
  if (ligar) {
    await remapear(Modos.TECLA_MIC, [0x00, 0x00, 0x00, 0x73]);   // Home → F24
    localStorage.setItem('micNaHome', '1');
    if (!(await S.mic.atalho(true))) { localStorage.removeItem('micNaHome'); throw new Error('Tecla F24 em uso por outro programa.'); }
    await atualizarHeadset().catch(() => {});
    await atualizarLuzMic();
    avisar('Home muta o microfone.');
  } else {
    await remapear(Modos.TECLA_MIC, K.codigoOriginal(0, Modos.TECLA_MIC));
    localStorage.removeItem('micNaHome'); await S.mic.atalho(false);
    await atualizarLuzMic(true);
    avisar('Home normal.');
  }
}
$('#hs-home-mic').onchange = (ev) => tarefa(async () => {
  try { await ligarMicNaHome(ev.target.checked); } finally { ev.target.checked = micNaHome(); }
});
$('#hs-mudo-mic').addEventListener('change', () => { localStorage.removeItem('micMudoPorModo'); if (hs.mic) hs.mic.Mudo = $('#hs-mudo-mic').checked; tarefa(() => atualizarLuzMic()); });
S.mic.aoAlternar(() => tarefa(alternarMic));
setInterval(async () => {   // mudo trocado por fora (configurações do Windows): corrige a cor
  if (!micNaHome() || aplicandoModo) return;
  const antes = hs.mic?.Mudo;
  await atualizarHeadset().catch(() => {});
  if (hs.mic && hs.mic.Mudo !== antes) tarefa(() => atualizarLuzMic());
}, 15000);

// ---- Troca automática de modo pelo programa aberto / em foco ----
let auto = { ligado: false, regras: [] }, autoEstado = null, autoPendente = null;
async function carregarAuto() {
  const d = await S.dados.ler('automatico');
  const ids = new Set(todosModos().map((m) => m.id));
  auto = d ? { ligado: !!d.ligado, regras: limparRegras(d.regras, ids) } : { ligado: true, regras: limparRegras(REGRAS_SUGERIDAS, ids) };
  if (!d) await S.dados.salvar('automatico', auto);
  mostrarAuto();
  await S.auto.vigiar(auto.ligado);
}
async function salvarAuto() { await S.dados.salvar('automatico', auto); mostrarAuto(); }
function mostrarAuto() {
  $('#auto-ligado').checked = auto.ligado;
  const tb = $('#auto-lista'); tb.innerHTML = '';
  for (const r of auto.regras) {
    const tr = document.createElement('tr');
    const exe = document.createElement('td'); exe.textContent = r.exe;
    const sm = document.createElement('select'); for (const m of todosModos()) sm.append(new Option(`${m.icone} ${m.nome}`, m.id));
    sm.value = r.modo; sm.onchange = () => tarefa(async () => { r.modo = sm.value; await salvarAuto(); });
    const sq = document.createElement('select'); sq.append(new Option('aberto', 'aberto'), new Option('em foco', 'em-foco'));
    sq.value = r.quando; sq.onchange = () => tarefa(async () => { r.quando = sq.value; await salvarAuto(); });
    const x = document.createElement('button'); x.className = 'sec perigo'; x.textContent = '✕'; x.title = 'Remover';
    x.onclick = () => tarefa(async () => { auto.regras = auto.regras.filter((y) => y !== r); await salvarAuto(); });
    const tds = [sm, sq, x].map((el) => { const td = document.createElement('td'); td.append(el); return td; });
    tr.append(exe, ...tds); tb.append(tr);
  }
}
async function listarAbertos() {
  const sel = $('#auto-prog'); sel.length = 1;
  const ignorar = /^(svchost|conhost|RuntimeBroker|dllhost|backgroundTaskHost|smss|csrss|wininit|winlogon|services|lsass|fontdrvhost|dwm|sihost|taskhostw|ctfmon|SearchHost|StartMenuExperienceHost|TextInputHost|ShellExperienceHost|explorer|System|Registry|Secure System|WmiPrvSE|audiodg|spoolsv|SecurityHealthService|MsMpEng|NisSrv|powershell|tasklist|electron)\.exe$/i;
  for (const p of (await S.auto.abertos()).filter((x) => !ignorar.test(x)).sort((a, b) => a.localeCompare(b))) sel.append(new Option(p, p));
}
$('#auto-ligado').onchange = () => tarefa(async () => {
  auto.ligado = $('#auto-ligado').checked; autoEstado = null;
  await salvarAuto(); await S.auto.vigiar(auto.ligado);
});
$('#auto-atualizar').onclick = () => tarefa(listarAbertos);
$('#btn-config').addEventListener('click', () => tarefa(listarAbertos));
$('#auto-add').onclick = () => tarefa(async () => {
  const exe = $('#auto-prog').value; if (!exe) throw new Error('Escolha um programa.');
  auto.regras = limparRegras([...auto.regras, { exe, modo: $('#auto-modo').value, quando: $('#auto-quando').value }], new Set(todosModos().map((m) => m.id)));
  await salvarAuto();
});
S.auto.aoMudar((p) => { autoPendente = p; tarefa(processarAuto); });
async function processarAuto() {
  if (!auto.ligado || !autoPendente || aplicandoModo) return;
  const p = autoPendente; autoPendente = null;
  const antes = autoEstado?.exe;
  const d = decidirModo({ regras: auto.regras, abertos: p.abertos, foco: p.foco, atual: modoAtivo(), auto: autoEstado });
  autoEstado = d.auto;
  if (d.aplicar && modoPorId(d.aplicar)) await aplicarModo(d.aplicar, { automatico: d.auto.exe ? d.auto.exe : `${antes} fechou` });
}

montarBarraModos();

// ---------------- Abas ----------------
$$('#abas button').forEach((b) => b.addEventListener('click', () => {
  $$('#abas button').forEach((x) => x.classList.toggle('ativa', x === b));
  $$('.aba').forEach((s) => (s.hidden = s.id !== 'aba-' + b.dataset.aba));
}));
$$('#sub button').forEach((b) => b.addEventListener('click', () => {
  $$('#sub button').forEach((x) => x.classList.toggle('ativa', x === b));
  $$('.painel').forEach((p) => (p.hidden = p.id !== 'p-' + b.dataset.sub));
  const antes = subAtiva; subAtiva = b.dataset.sub;
  if (antes === 'mural' || subAtiva === 'mural') desenharTeclado();
}));

$('#btn-conectar').onclick = () => tarefa(conectar);
$('#btn-ler').onclick = () => tarefa(lerTudo);

// ---------------- Configurações (inicialização e atualizações) ----------------
async function configurarJanelaConfig() {
  const d = $('#config');
  $('#btn-config').onclick = () => d.showModal();
  $('#config-fechar').onclick = () => d.close();
  $('#versao-atual').textContent = await S.versao();
  const ini = await S.inicio.ler(); const cx = $('#abrir-com-windows');
  cx.checked = ini.ligado; cx.disabled = !ini.disponivel;
  $('#inicio-nota').textContent = ini.disponivel ? '' : 'Disponível na versão instalada ou portátil.';
  cx.onchange = () => tarefa(async () => {
    cx.checked = await S.inicio.definir(cx.checked);
    avisar(cx.checked ? 'O HE Control vai abrir na bandeja quando você entrar no Windows.' : 'O HE Control não abre mais com o Windows.');
  });
  let pagina = null;
  $('#atu-projeto').onclick = () => S.atualizacao.abrir('https://github.com/queiroz-labs/he-control/');
  $('#atu-baixar').onclick = () => S.atualizacao.abrir(pagina);
  $('#atu-verificar').onclick = async () => {
    const st = $('#atu-estado'); const bt = $('#atu-verificar');
    bt.disabled = true; st.textContent = 'Verificando…'; $('#atu-baixar').hidden = true;
    try {
      const r = await S.atualizacao.verificar();
      if (!r.ultima) st.textContent = 'Nenhuma versão publicada ainda.';
      else if (r.nova) {
        pagina = r.pagina; $('#atu-baixar').hidden = false;
        st.textContent = `Nova versão disponível: ${r.ultima}` + (r.data ? ` (${new Date(r.data).toLocaleDateString('pt-BR')})` : '') + '.';
      } else st.textContent = `Você já está na versão mais recente (${r.atual}).`;
    } catch (e) { st.textContent = e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
    finally { bt.disabled = false; }
  };
}

// ---------------- Início ----------------
(async () => {
  estado.confirmados = await S.confirmados.ler();
  mostrarLuz(); desenharTeclado(); mostrarMacro(); mostrarFuncoes(); listarPerfis(); desenharGrafico(); montarFaixas();
  atualizarHeadset().catch((e) => console.error(e));
  configurarJanelaConfig().catch((e) => console.error(e));
  tarefa(conectarSozinho);
  const meus = await S.dados.ler('modos-meus');
  meusModos = (Array.isArray(meus) ? meus : []).flatMap((m) => { try { return [Modos.validarModo(m)]; } catch (e) { console.error(e); return []; } });
  montarBarraModos();
  await carregarAuto().catch((e) => console.error(e));
  $('#hs-home-mic').checked = micNaHome();
  if (micNaHome()) S.mic.atalho(true);
  // modo Música ativo ao abrir o app: a luz volta a seguir a música quando o teclado conectar
  if (modoPorId(modoAtivo())?.mural) setTimeout(() => tarefa(retomarMuralDoModo), 5000);
})();
