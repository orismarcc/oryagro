/**
 * Caminho da planta: onde o lote está entre o plantio e a 1ª colheita.
 * Funções puras — o desenho fica em `components/lote/CaminhoPlanta.jsx`.
 */
import { fmtDiasRestantes } from './lifecycle';

const semNota = (s) => String(s || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
const limitar = (n) => Math.min(1, Math.max(0, n));

/**
 * Resumo do caminho a partir de `resolveLifecycle`. `null` sem data de plantio.
 * `pos` vai de 0 (plantio) a 1 (1ª colheita); `paradas` são as trocas de fase no meio.
 */
export function resumoCaminho(lc, { dataPlantio, hoje, concluido = false } = {}) {
  if (!lc || lc.dataInvalida || !(lc.diasPrimeiraProducao > 0)) return null;
  const total = lc.diasPrimeiraProducao;
  const pos = concluido ? 1 : limitar(lc.diasDecorridos / total);
  const paradas = (lc.faseLimites || []).filter(d => d > 0 && d < total)
    .map(d => ({ pos: d / total, passada: pos >= d / total }));

  if (concluido) return { pos, paradas, fase: 'Ciclo concluído', falta: null };
  if (dataPlantio && hoje && dataPlantio > hoje) {
    const [, m, d] = dataPlantio.split('-');
    return { pos: 0, paradas, fase: 'Ainda não plantado', falta: `Plantio em ${d}/${m}` };
  }
  const fase = semNota(lc.faseAtual) || (pos >= 1 ? 'Em colheita' : 'Crescendo');
  return { pos, paradas, fase, falta: pos >= 1 ? 'Já pode colher' : `1ª colheita ${fmtDiasRestantes(lc.diasParaColheita)}` };
}

/** Curva em S amostrada: devolve o traçado e o ponto a uma fração do comprimento. */
export function criarCurva({ largura, altura, margem }) {
  const x0 = margem, x1 = largura - margem, y0 = altura - margem, y1 = margem;
  const N = 80;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const sobe = t * t * (3 - 2 * t);
    return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * sobe + Math.sin(t * Math.PI * 2) * (y0 - y1) * 0.16 };
  });
  const acum = [0];
  for (let i = 1; i <= N; i++) acum.push(acum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = acum[N];
  return {
    d: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(''),
    ponto(fracao) {
      const alvo = limitar(Number.isFinite(fracao) ? fracao : 0) * total;
      let i = 1;
      while (i < N && acum[i] < alvo) i++;
      const k = (alvo - acum[i - 1]) / (acum[i] - acum[i - 1] || 1);
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
    },
  };
}
