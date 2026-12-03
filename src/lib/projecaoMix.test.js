import { describe, it, expect } from 'vitest';
import {
  mixPadrao, dividirColheita, comparativoKg, projetarAnosMix, somarPeriodo,
  lerMixSalvo, salvarMix, podePolpa, RENDIMENTO_PADRAO, frutosNoAno, diaColheitaGuia,
  faseProducao, fatorPonderado, anoConsolidacao, colheitaUnica, anoDaColheita, producaoCicloNoAno,
} from './projecaoMix';

const maracuja = { id: 'maracuja', venda: { precoUnitario: 7 } };
const alface = { id: 'alface', venda: { precoUnitario: 3 } };

describe('mixPadrao', () => {
  it('fruta sem nada salvo: tudo in natura, rendimento de referência, preço da polpa a informar', () => {
    const m = mixPadrao(maracuja);
    expect(m).toMatchObject({ pctPolpa: 0, rendimento: 35, precoInNatura: 7, precoPolpa: 0 });
    expect(m.precoPolpaInformado).toBe(false);
  });
  it('cultura que não vai para polpa fica sempre 100% in natura', () => {
    expect(podePolpa('alface')).toBe(false);
    expect(mixPadrao(alface, { pctPolpa: 60 }).pctPolpa).toBe(0);
  });
  it('fruta sem referência usa o rendimento padrão; limites respeitados', () => {
    expect(mixPadrao({ id: 'uva', venda: {} }).rendimento).toBe(RENDIMENTO_PADRAO);
    const m = mixPadrao(maracuja, { pctPolpa: 150, rendimento: 0, precoPolpa: -2 });
    expect(m.pctPolpa).toBe(100);
    expect(m.rendimento).toBe(1);
    expect(m.precoPolpa).toBe(0);
  });
  it('valores salvos inválidos não viram NaN', () => {
    const m = mixPadrao(maracuja, { pctPolpa: 'x', precoInNatura: 'abc' });
    expect(m.pctPolpa).toBe(0);
    expect(m.precoInNatura).toBe(7);
  });
});

describe('dividirColheita', () => {
  it('60% in natura + 40% polpa somam as duas receitas', () => {
    const d = dividirColheita(1000, { pctPolpa: 40, rendimento: 35, precoInNatura: 7, precoPolpa: 20 });
    expect(d.kgInNatura).toBe(600);
    expect(d.kgFrutaPolpa).toBe(400);
    expect(d.kgPolpa).toBeCloseTo(140);
    expect(d.receitaInNatura).toBe(4200);
    expect(d.receitaPolpa).toBeCloseTo(2800);
    expect(d.receita).toBeCloseTo(7000);
  });
  it('0% polpa = só in natura; kg negativo vira 0', () => {
    expect(dividirColheita(500, { pctPolpa: 0, rendimento: 35, precoInNatura: 7, precoPolpa: 20 }).receita).toBe(3500);
    expect(dividirColheita(-5, { pctPolpa: 50, precoInNatura: 7 }).receita).toBe(0);
  });
});

describe('comparativoKg', () => {
  it('preço de empate = preço in natura ÷ rendimento', () => {
    const c = comparativoKg({ rendimento: 35, precoInNatura: 7, precoPolpa: 25 });
    expect(c.precoEmpate).toBeCloseTo(20);
    expect(c.porKgPolpa).toBeCloseTo(8.75);
    expect(c.melhor).toBe('polpa');
    expect(comparativoKg({ rendimento: 35, precoInNatura: 7, precoPolpa: 15 }).melhor).toBe('inNatura');
  });
});

describe('projetarAnosMix', () => {
  const lotes = [
    { id: 1, cultura_id: 'maracuja' },
    { id: 2, cultura_id: 'maracuja' },
    { id: 3, cultura_id: 'alface' },
  ];
  const culturas = { maracuja, alface };
  const kgDoAno = (l, c, ano) => (ano === 2027 ? 1000 : ano === 2028 ? 2000 : 0);
  const mixes = { maracuja: { pctPolpa: 50, rendimento: 40, precoInNatura: 7, precoPolpa: 20 } };
  const res = projetarAnosMix({
    lotes, anos: [2026, 2027, 2028], getCultura: (id) => culturas[id], kgDoAno,
    mixDe: (c) => mixPadrao(c, mixes[c.id]),
  });

  it('junta os lotes da mesma fruta e separa in natura de polpa por ano', () => {
    expect(res[0].receita).toBe(0);
    const y = res[1];
    // maracujá: 2000 kg → 1000 in natura (7.000) + 1000 → 400 kg polpa (8.000); alface 1000 × 3
    expect(y.porCultura.maracuja.receitaInNatura).toBe(7000);
    expect(y.porCultura.maracuja.receitaPolpa).toBeCloseTo(8000);
    expect(y.porCultura.alface.receita).toBe(3000);
    expect(y.receita).toBeCloseTo(18000);
    expect(y.kgPolpa).toBeCloseTo(400);
  });
  it('soma do período', () => {
    const t = somarPeriodo(res);
    expect(t.receita).toBeCloseTo(18000 * 3);
    expect(t.kg).toBe(9000);
  });
});

describe('lerMixSalvo/salvarMix', () => {
  it('guarda e lê; lixo no armazenamento vira {}', () => {
    const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = x; } };
    salvarMix({ maracuja: { pctPolpa: 30 } }, mem);
    expect(lerMixSalvo(mem)).toEqual({ maracuja: { pctPolpa: 30 } });
    mem.v['oryagro.projecoes.mix.v1'] = '{quebrado';
    expect(lerMixSalvo(mem)).toEqual({});
    expect(lerMixSalvo(null)).toEqual({});
  });
});

describe('cultura vendida por fruto (abacaxi)', () => {
  const abacaxi = { id: 'abacaxi', venda: { precoUnitario: 6.5, unidade: 'fruto' } };
  it('receita = frutos × R$/fruto; polpa usa kg de polpa POR FRUTO (sem padrão inventado)', () => {
    const m = mixPadrao(abacaxi, { pctPolpa: 25 });
    expect(m.porFruto).toBe(true);
    expect(m.kgPolpaPorFruto).toBe(0);
    let d = dividirColheita(1000, m);
    expect(d.receitaInNatura).toBe(750 * 6.5);
    expect(d.receitaPolpa).toBe(0);
    d = dividirColheita(1000, mixPadrao(abacaxi, { pctPolpa: 25, kgPolpaPorFruto: 0.8, precoPolpa: 12 }));
    expect(d.kgPolpa).toBeCloseTo(200);
    expect(d.receitaPolpa).toBeCloseTo(2400);
  });
  it('comparativo por fruto e frutos somados à parte dos kg', () => {
    const c = comparativoKg(mixPadrao(abacaxi, { kgPolpaPorFruto: 0.8, precoPolpa: 10 }));
    expect(c.porKgInNatura).toBe(6.5);
    expect(c.porKgPolpa).toBeCloseTo(8);
    expect(c.precoEmpate).toBeCloseTo(8.125);
    const [y] = projetarAnosMix({
      lotes: [{ cultura_id: 'abacaxi' }, { cultura_id: 'maracuja' }], anos: [2028],
      getCultura: (id) => ({ abacaxi, maracuja })[id], kgDoAno: (l, cu) => (cu.id === 'abacaxi' ? 36000 : 1000),
      mixDe: (cu) => mixPadrao(cu),
    });
    expect(y.frutos).toBe(36000);
    expect(y.kg).toBe(1000);
    expect(y.receita).toBe(36000 * 6.5 + 7000);
    expect(y.porCultura.abacaxi.porFruto).toBe(true);
  });
});

describe('frutosNoAno (abacaxi: 1 fruto por planta na colheita)', () => {
  const base = { plantas: 41020, sobrevivencia: 90, dataPlantio: '2026-12-10', diasColheita: 450 };
  it('plantio 10/12/2026 + 450 dias = março/2028: nada em 2027, tudo em 2028, nada em 2029', () => {
    expect(frutosNoAno({ ...base, ano: 2027 })).toBe(0);
    expect(frutosNoAno({ ...base, ano: 2028 })).toBe(36918);
    expect(frutosNoAno({ ...base, ano: 2029 })).toBe(0);
  });
  it('sem data ou sem dia de colheita → 0', () => {
    expect(frutosNoAno({ ...base, dataPlantio: null, ano: 2028 })).toBe(0);
    expect(frutosNoAno({ ...base, diasColheita: undefined, ano: 2028 })).toBe(0);
  });
  it('dia da colheita vem do guia', () => {
    expect(diaColheitaGuia({ cronograma: [{ dia: 60, tipo: 'adubo' }, { dia: 450, tipo: 'colheita' }] })).toBe(450);
    expect(diaColheitaGuia({})).toBe(null);
  });
});

describe('fase da produção e consolidação', () => {
  it('faseProducao pelo fator da curva', () => {
    expect(faseProducao(0).chave).toBe('sem');
    expect(faseProducao(0.6, 0)).toMatchObject({ chave: 'inicio', pct: 60 });
    expect(faseProducao(0.85, 0.6)).toMatchObject({ chave: 'crescendo', pct: 85 });
    expect(faseProducao(1, 0.85)).toMatchObject({ chave: 'plena', rotulo: 'Produção plena' });
    expect(faseProducao(1, 0).rotulo).toMatch(/1º ano/);
  });
  it('fatorPonderado: lote maior pesa mais', () => {
    expect(fatorPonderado([{ fator: 1, peso: 3000 }, { fator: 0, peso: 1000 }])).toBeCloseTo(0.75);
    expect(fatorPonderado([])).toBe(0);
  });
  it('anoConsolidacao: todos os lotes plenos; colheita única fica de fora', () => {
    // maracujá plantado 2026 (0, .6, 1) e acerola 2026 (0, .1, .3, .6, .85, 1)
    const curvas = { maracuja: [0, 0.6, 1, 1, 1, 1, 1], acerola: [0, 0.1, 0.3, 0.6, 0.85, 1, 1] };
    const lotes = [{ c: 'maracuja', p: 2026 }, { c: 'acerola', p: 2026 }, { c: 'abacaxi', p: 2026 }];
    const fatorDe = (l, ano) => (curvas[l.c] ? curvas[l.c][Math.min(ano - l.p, 6)] ?? 1 : 0);
    const ignorar = (l) => l.c === 'abacaxi';
    expect(anoConsolidacao({ lotes, fatorDe, ignorar, anoInicio: 2027 })).toBe(2031);
    expect(anoConsolidacao({ lotes: lotes.slice(0, 1), fatorDe, anoInicio: 2027 })).toBe(2028);
    expect(anoConsolidacao({ lotes: lotes.slice(2), fatorDe, ignorar, anoInicio: 2027 })).toBe(null);
  });
});

describe('colheita única (anuais): colhe uma vez e acaba', () => {
  it('anual ou por fruto = colheita única; perene não', () => {
    expect(colheitaUnica({ tipoCultura: 'anual' })).toBe(true);
    expect(colheitaUnica({ tipoCultura: 'perene', venda: { unidade: 'fruto' } })).toBe(true);
    expect(colheitaUnica({ tipoCultura: 'perene', venda: { unidade: 'kg' } })).toBe(false);
  });
  it('produção do ciclo só no ano da colheita, sem continuidade', () => {
    // melancia plantada 01/11/2026, colheita dia 80 → janeiro/2027
    const p = { quantidadeCiclo: 45000, dataPlantio: '2026-11-01', diasColheita: 80 };
    expect(anoDaColheita(p.dataPlantio, p.diasColheita)).toBe(2027);
    expect(producaoCicloNoAno({ ...p, ano: 2026 })).toBe(0);
    expect(producaoCicloNoAno({ ...p, ano: 2027 })).toBe(45000);
    expect(producaoCicloNoAno({ ...p, ano: 2028 })).toBe(0);
  });
});
