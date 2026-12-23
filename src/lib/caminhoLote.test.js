import { describe, it, expect } from 'vitest';
import { resumoCaminho, criarCurva } from './caminhoLote';

const lc = (extra = {}) => ({
  diasDecorridos: 135, diasPrimeiraProducao: 270, diasParaColheita: 135,
  faseAtual: 'Viveiro (semente)', faseLimites: [90, 200, 540], ...extra,
});

describe('resumoCaminho', () => {
  it('posiciona entre o plantio e a 1ª colheita e tira a nota da fase', () => {
    const r = resumoCaminho(lc(), { dataPlantio: '2026-08-10', hoje: '2026-12-23' });
    expect(r.pos).toBe(0.5);
    expect(r.fase).toBe('Viveiro');
    expect(r.paradas.map(p => p.passada)).toEqual([true, false]); // 540 fica depois da colheita
    expect(r.falta).toBe('1ª colheita em ~5 meses');
  });
  it('para no fim quando já produz e aceita cultura sem fases', () => {
    const r = resumoCaminho(lc({ diasDecorridos: 900, faseAtual: null, faseLimites: null }));
    expect(r).toMatchObject({ pos: 1, fase: 'Em colheita', falta: 'Já pode colher', paradas: [] });
  });
  it('trata plantio futuro, lote concluído e data inválida', () => {
    expect(resumoCaminho(lc({ diasDecorridos: 0 }), { dataPlantio: '2027-01-05', hoje: '2026-12-23' }))
      .toMatchObject({ pos: 0, fase: 'Ainda não plantado', falta: 'Plantio em 05/01' });
    expect(resumoCaminho(lc(), { concluido: true })).toMatchObject({ pos: 1, fase: 'Ciclo concluído' });
    expect(resumoCaminho({ dataInvalida: true })).toBeNull();
  });
});

describe('criarCurva', () => {
  const c = criarCurva({ largura: 320, altura: 100, margem: 20 });
  it('começa embaixo à esquerda e termina em cima à direita', () => {
    expect(c.ponto(0).x).toBeCloseTo(20); expect(c.ponto(0).y).toBeCloseTo(80);
    expect(c.ponto(1).x).toBeCloseTo(300); expect(c.ponto(1).y).toBeCloseTo(20);
  });
  it('não sai do traçado com valor inválido', () => {
    expect(c.ponto(NaN)).toEqual(c.ponto(0));
    expect(c.ponto(5)).toEqual(c.ponto(1));
  });
});
