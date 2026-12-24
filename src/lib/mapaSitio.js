/**
 * mapaSitio.js — desenho do sítio a partir dos terrenos já marcados nos lotes.
 * Conta pura (sem mapa de satélite): funciona sem internet.
 */
import { centroid, geojsonToPoints } from './geo';

const ALTURA_MIN = 150;

/** Lote com terreno desenhado (3 cantos ou mais). */
export const temDesenho = (lote) => geojsonToPoints(lote?.geojson).length >= 3;

/**
 * Projeta os lotes desenhados numa caixa de `largura` × até `alturaMax`, norte para cima,
 * todos na mesma escala. `null` quando nenhum lote tem desenho.
 */
export function desenharSitio(lotes = [], { largura = 340, alturaMax = 230, margem = 18 } = {}) {
  const itens = lotes.map(lote => ({ lote, geo: geojsonToPoints(lote?.geojson) })).filter(i => i.geo.length >= 3);
  if (!itens.length) return null;

  const meio = centroid(itens.flatMap(i => i.geo));
  const k = Math.cos((meio.lat * Math.PI) / 180);
  const plano = itens.map(i => ({ ...i, pts: i.geo.map(p => ({ x: (p.lng - meio.lng) * k, y: meio.lat - p.lat })) }));
  const todos = plano.flatMap(i => i.pts);
  const lim = (eixo) => { const v = todos.map(p => p[eixo]); return [Math.min(...v), Math.max(...v)]; };
  const [x0, x1] = lim('x');
  const [y0, y1] = lim('y');
  if (!(x1 > x0) || !(y1 > y0)) return null;

  const escala = Math.min((largura - 2 * margem) / (x1 - x0), (alturaMax - 2 * margem) / (y1 - y0));
  const altura = Math.max(ALTURA_MIN, Math.round((y1 - y0) * escala + 2 * margem));
  const dx = (largura - (x1 - x0) * escala) / 2;
  const dy = (altura - (y1 - y0) * escala) / 2;

  return {
    largura, altura,
    lotes: plano.map(({ lote, pts }) => {
      const p = pts.map(q => ({ x: dx + (q.x - x0) * escala, y: dy + (q.y - y0) * escala }));
      const xs = p.map(q => q.x), ys = p.map(q => q.y);
      return {
        lote,
        pontos: p.map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' '),
        cx: xs.reduce((s, v) => s + v, 0) / p.length,
        cy: ys.reduce((s, v) => s + v, 0) / p.length,
        // só cabe a área escrita quando o terreno não fica miúdo no desenho
        cabeTexto: Math.max(...xs) - Math.min(...xs) >= 62 && Math.max(...ys) - Math.min(...ys) >= 56,
      };
    }),
  };
}

/** Diferença a partir da qual vale perguntar qual área usar (ha). */
const DIFERENCA_HA = 0.005;

/** O desenho mede uma área diferente da que está no cadastro do lote? */
export function areaDiferente(lote, areaDesenho) {
  const atual = parseFloat(lote?.area_ha);
  return atual > 0 && areaDesenho > 0 && Math.abs(atual - areaDesenho) > DIFERENCA_HA + 1e-9;
}
