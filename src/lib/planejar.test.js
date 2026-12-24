import { describe, it, expect } from 'vitest';
import { calcularSimulacao } from '../hooks/useSimulador';
import { CULTURAS, CULTURAS_LIST } from '../data/culturas';
import {
  canteirosNaArea, fazerConta, lerAjustes, lerNumero, limparAjustes, linhaComparar, mediaNoTempo,
  mudarAjuste, passoArea, precosPagos, reaisCurto, temAjustes, tempoPadrao, vezesParaMeta,
} from './planejar';

const custo = (r, nome) => r.composicaoCustos.find(c => c.name === nome)?.value ?? 0;
const { maracuja, abacaxi, uva, alface, coentro, acerola } = CULTURAS;

describe('conta única: a área entra uma vez só', () => {
  it('maracujá: adubo de 2 ha é o dobro de 1 ha (antes era 4×)', () => {
    const adubo = (a) => ['Calcário', 'Esterco', 'NPK', 'Ureia', 'Nitrato de cálcio'].reduce((s, n) => s + custo(calcularSimulacao(maracuja, { areaHa: a }), n), 0);
    expect(adubo(2)).toBeCloseTo(10952, 0);
    expect(adubo(1)).toBeCloseTo(5476, 0);
  });

  it('frete, embalagem, defensivo e energia acompanham a área', () => {
    const op = (a) => ['Transporte', 'Embalagem', 'Defensivos', 'Energia'].reduce((s, n) => s + custo(calcularSimulacao(maracuja, { areaHa: a }), n), 0);
    expect(op(1)).toBe(1600);
    expect(op(0.44)).toBeCloseTo(704);
  });

  it('em toda cultura, os custos somados dão o total e o que não é estaca nem mão de obra dobra com o tamanho', () => {
    for (const c of CULTURAS_LIST) {
      const k = c.tipo === 'campo' ? 'areaHa' : 'canteiros';
      const a = calcularSimulacao(c, { [k]: 1 }), b = calcularSimulacao(c, { [k]: 2 });
      expect(a.composicaoCustos.reduce((s, x) => s + x.value, 0), c.id).toBeCloseTo(a.custoTotal, 1);
      const sem = (r) => r.custoTotal - r.custoEstacas - custo(r, 'Mão de Obra');
      expect(sem(b) / sem(a), c.id).toBeCloseTo(2, 1);
      expect(b.receita / a.receita, c.id).toBeCloseTo(2, 1);
    }
  });

  it('digitado vale por hectare e zero é zero', () => {
    const r = calcularSimulacao(acerola, { areaHa: 0.5, esterco: 0, npk: 200, maoObraMes: 0 });
    expect(custo(r, 'Esterco')).toBe(0);
    expect(custo(r, 'Mão de Obra')).toBe(0);
    expect(r.quantidades.npk).toBe(100);
  });

  it('mão de obra: R$ 1.000 por mês de ciclo em toda cultura, seja qual for o tamanho', () => {
    const mo = (c, v) => custo(calcularSimulacao(c, v), 'Mão de Obra');
    expect(mo(abacaxi, { areaHa: 1 })).toBe(18000);
    expect(mo(abacaxi, { areaHa: 0.1 })).toBe(18000);
    expect(mo(abacaxi, { cicloTempo: 15 })).toBe(15000);
    expect(mo(abacaxi, { maoObraMes: 500 })).toBe(9000);
    expect(mo(alface, {})).toBeCloseTo(1000 * 60 / (365 / 12), 1);
    expect(mo(maracuja, {})).toBe(12000);
    const anos = calcularSimulacao(maracuja, {}).projecaoMultiAno, sem = calcularSimulacao(maracuja, { maoObraMes: 0 }).projecaoMultiAno;
    anos.forEach((a, i) => expect(a.custo - sem[i].custo).toBeCloseTo(12000)); // todo ano, não só o da formação
    for (const c of CULTURAS_LIST) expect(mo(c, {}), c.id).toBeGreaterThanOrEqual(1000);
  });

  it('canteiro maior gasta e rende na mesma proporção', () => {
    const a = calcularSimulacao(coentro, {}), b = calcularSimulacao(coentro, { comprimento: coentro.canteiro.comprimento * 2 });
    expect(b.producaoTotal).toBe(a.producaoTotal * 2);
    expect(b.quantidades.esterco).toBe(a.quantidades.esterco * 2);
  });
});

describe('simulações antigas', () => {
  it('uva 0,5 ha: adubo já multiplicado não vira ajuste; o que foi mudado fica', () => {
    const a = lerAjustes(uva, { npk: 200, ureia: 75, areaHa: 0.5, esterco: 7500, calcareo: 1000, nitratoCalcio: 20, precoNPK: 2.8, numLinhas: 4,
      precoVenda: 8, valorEstaca: 26, espEstaca: 4, comprimentoLinha: 33, sobrevivencia: uva.venda.sobrevivencia, modObra: 3000 });
    expect(a).toMatchObject({ v: 2, areaHa: 0.5, precoVenda: 8, valorEstaca: 26, espEstaca: 4, comprimentoLinha: 33 });
    ['modObra', 'npk', 'precoNPK', 'numLinhas', 'sobrevivencia'].forEach(k => expect(a).not.toHaveProperty(k));
  });
  it('adubo mudado à mão volta para por hectare', () => {
    expect(lerAjustes(uva, { areaHa: 0.5, npk: 300 }).npk).toBe(600);
  });
  it('já convertida passa igual; nada salvo = sem ajustes', () => {
    const a = { v: 2, areaHa: 2, npk: 10 };
    expect(lerAjustes(uva, a)).toBe(a);
    expect(lerAjustes(uva, { ...a, modObra: 1 })).toEqual(a); // mão de obra antiga, por ciclo, não vale mais
    expect(temAjustes(lerAjustes(uva, null))).toBe(false);
    expect(temAjustes(a)).toBe(true);
    expect(limparAjustes(a)).toEqual({ v: 2, areaHa: 2 });
    expect(mudarAjuste(a, 'npk', null)).toEqual({ v: 2, areaHa: 2 });
  });
});

describe('preço que a pessoa pagou', () => {
  const estoque = [
    { nome: 'Calcário', unidade: 'kg', preco_medio: 0.12, ultima_compra_data: '2026-11-03' },
    { nome: 'NPK 20-00-20', unidade: 'kg', preco_medio: 3.24, ultima_compra_data: '2026-12-02' },
    { nome: 'Mudas de abacaxi', unidade: 'un', preco_medio: 0.27 },
    { nome: 'Super CaB (cálcio + boro)', unidade: 'L', preco_medio: 21.85 },
  ];
  it('usa calcário e muda; não troca NPK por outra fórmula', () => {
    const p = precosPagos(estoque, abacaxi);
    expect(p.precoCalcareo.valor).toBe(0.12);
    expect(p.precoSementes.valor).toBe(0.27);
    expect(p.precoNPK).toBeUndefined();
    expect(p.precoNitratoCa).toBeUndefined();
    expect(precosPagos(estoque, maracuja).precoNPK).toBeUndefined(); // falta o 10-10-10
    expect(precosPagos(estoque, acerola).precoSementes).toBeUndefined();
  });
  it('o que a pessoa digitou ganha do que pagou', () => {
    const p = precosPagos(estoque, abacaxi);
    const base = fazerConta(abacaxi, { areaHa: 1 }, p), meu = fazerConta(abacaxi, { areaHa: 1, precoCalcareo: 1 }, p);
    expect(custo(base, 'Calcário')).toBeCloseTo(abacaxi.insumos.calcareo.padrao * 0.12);
    expect(custo(meu, 'Calcário')).toBeCloseTo(abacaxi.insumos.calcareo.padrao);
  });
});

describe('quero ganhar um valor certo', () => {
  it('a mão de obra não cresce com a área: a conta fecha no tamanho sugerido', () => {
    for (const [c, k] of [[abacaxi, 'areaHa'], [alface, 'canteiros'], [acerola, 'areaHa']]) {
      const conta = (n) => { const a = { [k]: n }, r = fazerConta(c, a); return { r, m: mediaNoTempo(c, r, a) }; };
      const { r, m } = conta(1);
      const n = vezesParaMeta(c, r, m, 5000);
      expect(Math.abs(conta(k === 'canteiros' ? Math.ceil(n) : n).m.porMes - 5000), c.id).toBeLessThan(k === 'canteiros' ? 400 : 5);
    }
  });
});

describe('comparação', () => {
  it('é a mesma conta da tela Vale a pena, com estacas e arame', () => {
    expect(linhaComparar(maracuja).r.lucro).toBe(fazerConta(maracuja, { areaHa: 1 }).lucro);
    expect(Math.round(linhaComparar(maracuja).r.lucro)).toBe(183402);
  });
  it('abacaxi: o que sobra em 18 meses + preparo, por mês e por ano', () => {
    const l = linhaComparar(abacaxi);
    const meses = 18 + 30 / (365 / 12);
    expect(l.porMes).toBeCloseTo(l.r.lucro / meses);
    expect(l.porAno).toBeCloseTo(l.porMes * 12);
    expect(l.quando).toBe('ciclo de 18 meses + 30 dias de preparo');
    expect(linhaComparar(abacaxi, { ajustes: { cicloTempo: 15, pausaDias: 0 } }).porMes).toBeCloseTo((l.r.lucro + 3000) / 15); // 3 meses a menos de mão de obra
  });
  it('maracujá: soma todos os anos, com a formação, e aceita anos e produção da pessoa', () => {
    const l = linhaComparar(maracuja);
    expect(l.porMes).toBeCloseTo(l.r.projecaoMultiAno[2].acumulado / 36);
    const m = linhaComparar(maracuja, { ajustes: { vidaAnos: 2, prod1: 0 } });
    expect(m.r.projecaoMultiAno).toHaveLength(2);
    expect(m.r.projecaoMultiAno[0].receita).toBe(0);
    expect(m.porMes).toBeCloseTo(m.r.projecaoMultiAno[1].acumulado / 24);
  });
  it('hortaliça conta os ciclos que cabem no ano, com o preparo do canteiro', () => {
    const l = linhaComparar(alface); // 60 + 15 dias
    expect(l.vezesNoAno).toBeCloseTo(365 / 75);
    expect(l.porAno).toBeCloseTo(l.r.lucro * (365 / 75));
    expect(l.quando).toContain('4,9 vezes no ano');
  });
  it('quiabo e couve contam os meses de colheita, não só até a primeira', () => {
    expect(tempoPadrao(CULTURAS.quiabo)).toMatchObject({ n: 8, un: 'meses' });
    expect(tempoPadrao(CULTURAS.couve)).toMatchObject({ n: 8, un: 'meses' });
    expect(tempoPadrao(CULTURAS.melancia)).toMatchObject({ n: 90, un: 'dias' });
  });
  it('fruteira só produz na curva dela: mamão não usa a genérica e cupuaçu espera a 1ª safra', () => {
    const f = (id) => linhaComparar(CULTURAS[id]).r.projecaoMultiAno.slice(0, 4).map(a => a.fator);
    expect(f('mamao_tainung')).toEqual([0.4, 0.8, 1, 1]);
    expect(f('banana_ana')).toEqual([0.5, 0.9, 1, 1]);
    expect(f('cupuacu')).toEqual([0, 0, 0.7, 1]);
  });
  it('toda cultura tem média mensal válida', () => {
    CULTURAS_LIST.forEach(c => expect(Number.isFinite(linhaComparar(c).porMes), c.id).toBe(true));
  });
  it('canteiros por hectare descontam o corredor', () => {
    expect(canteirosNaArea(alface, 1)).toBe(Math.floor(10000 / (20 * 2.1)));
  });
});

describe('textos e números', () => {
  it('reais curtos', () => {
    expect([reaisCurto(185202), reaisCurto(850), reaisCurto(-12000), reaisCurto(1200000), reaisCurto(2400000)])
      .toEqual(['R$ 185 mil', 'R$ 850', '− R$ 12 mil', 'R$ 1,2 milhão', 'R$ 2,4 milhões']);
  });
  it('número digitado', () => {
    expect([lerNumero('1,5'), lerNumero('1.5'), lerNumero('1.234,5'), lerNumero('0'), lerNumero(''), lerNumero('abc')]).toEqual([1.5, 1.5, 1234.5, 0, null, null]);
  });
  it('50.000 em dinheiro é cinquenta mil; em área, 1.005 é decimal', () => {
    expect([lerNumero('50.000', true), lerNumero('1.200.000', true), lerNumero('1.5', true), lerNumero('0.125', true), lerNumero('1.005')]).toEqual([50000, 1200000, 1.5, 0.125, 1.005]);
  });
  it('passo da área', () => {
    expect([passoArea(0.4, 1), passoArea(1, -1), passoArea(1, 1), passoArea(5, 1), passoArea(0.1, -1)]).toEqual([0.5, 0.9, 1.5, 6, 0.1]);
  });
});
