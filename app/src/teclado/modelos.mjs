// Modelos de teclado compatíveis com o site oficial (catálogo gerado por ferramentas/modelos-do-site.mjs).
// O modelo é descoberto pelo "UUID" que o teclado responde ao comando 82 01.
import CATALOGO from './modelos.json' with { type: 'json' };
import { usarLayout } from './teclas.mjs';
import { usarCamadas, ORDEM_K767, camadasDoK767 } from './camadas.mjs';

export const UUID_K767 = '0x12000000001f';
/** Modelos já conferidos no teclado de verdade. */
export const TESTADOS = new Set([UUID_K767]);

/** Nome para mostrar: o comercial, o da placa quando é um nome (ex.: "AreoX 68") ou "Placa 7655". */
export function nomeDoModelo(m) {
  if (m.nome) return m.nome;
  if (m.placa && !/^\d+(\s|$)/.test(m.placa)) return m.placa;
  return m.placa ? `Placa ${m.placa}` : 'Teclado desconhecido';
}

/** Dados do modelo pelo UUID (segue as variações até o layout). null se o site não conhece o UUID. */
export function resolverModelo(uuid) {
  const cat = CATALOGO.modelos;
  let m = cat[uuid]; if (!m) return null;
  const base = m.variacaoDe ? cat[m.variacaoDe] : m;
  if (!base?.teclas) return null;
  return {
    uuid, nome: nomeDoModelo(m.variacaoDe ? { ...base, nome: m.nome ?? base.nome } : m),
    teclas: base.teclas, capacidades: base.capacidades ?? {}, testado: TESTADOS.has(uuid),
  };
}

/** Lista para o README / tela: [{ uuid, nome, teclas, testado }] */
export const listarModelos = () => Object.keys(CATALOGO.modelos).map(resolverModelo).filter(Boolean);

/**
 * Passa o app para o layout de um modelo.
 * originais: códigos de fábrica por camada guardados da 1ª leitura desse modelo (só o K767 tem os capturados).
 */
export function ativarModelo(modelo, originais = null) {
  usarLayout(modelo.teclas);
  usarCamadas([...new Set(modelo.teclas.map((t) => t.id))], modelo.uuid === UUID_K767 ? camadasDoK767() : originais);
}
export { ORDEM_K767 };
