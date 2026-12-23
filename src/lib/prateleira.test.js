import { describe, it, expect } from 'vitest';
import {
  situacaoDe, nivelDe, recipienteDe, textoQtd, textoSaldo, arrumarPrateleira, resumoPrateleira, ajusteDaContagem, mudaSugerida,
} from './prateleira';

const i = (nome, quantidade, extra = {}) => ({ nome, quantidade, unidade: 'kg', quantidade_minima: 12.5, quantidade_referencia: 50, ...extra });

describe('prateleira', () => {
  it('classifica pela sobra e pelo mínimo', () => {
    expect(situacaoDe(i('a', 0))).toBe('acabou');
    expect(situacaoDe(i('a', -2))).toBe('acabou');
    expect(situacaoDe(i('a', 12.5))).toBe('acabando');
    expect(situacaoDe(i('a', 13))).toBe('tem');
    expect(situacaoDe(i('a', 1, { quantidade_minima: 0 }))).toBe('tem');
  });
  it('mede o nível contra a última compra, sem passar de cheio nem ficar negativo', () => {
    expect(nivelDe(i('a', 25))).toBe(0.5);
    expect(nivelDe(i('a', 80))).toBe(1);
    expect(nivelDe(i('a', -5))).toBe(0);
    expect(nivelDe(i('a', 5, { quantidade_referencia: null }))).toBe(1);
  });
  it('escreve quantidades simples', () => {
    expect(textoQtd(14872.2, 'kg')).toBe('14,87 t');
    expect(textoSaldo(i('a', 45.325))).toBe('45,33 de 50 kg');
    expect(textoSaldo(i('a', 900, { quantidade_referencia: 1500 }))).toBe('900 kg de 1,5 t');
    expect(textoSaldo(i('a', 50))).toBe('50 kg');
    expect([textoQtd(0.025, 'kg'), textoQtd(0.5, 'L')]).toEqual(['25 g', '500 mL']);
    expect(textoSaldo(i('a', 0))).toBe('Acabou');
    expect([recipienteDe('mL'), recipienteDe('un'), recipienteDe('kg')]).toEqual(['frasco', 'caixote', 'saco']);
  });
  it('põe o que acabou na frente e acha sem acento', () => {
    const l = [i('Ureia', 40), i('Calcário', 5), i('NPK', 0)];
    expect(arrumarPrateleira(l).map(x => x.nome)).toEqual(['NPK', 'Calcário', 'Ureia']);
    expect(arrumarPrateleira(l, 'calcario')).toHaveLength(1);
    expect(resumoPrateleira(l)).toBe('1 produto acabou · 1 acabando');
    expect(resumoPrateleira([])).toBe('Nada acabando');
  });
  it('acha as mudas da cultura só quando não há dúvida', () => {
    const m = i('Mudas de abacaxi', 100, { unidade: 'un' });
    expect(mudaSugerida([m, i('NPK', 1)], 'Abacaxi')).toBe(m);
    expect(mudaSugerida([m, { ...m, nome: 'Muda abacaxi pérola' }], 'Abacaxi')).toBeNull();
    expect(mudaSugerida([m], 'Acerola')).toBeNull();
    expect(mudaSugerida([m], '')).toBeNull();
  });
  it('transforma a contagem em entrada ou saída', () => {
    expect(ajusteDaContagem(i('a', 45.3), '40')).toMatchObject({ tipo: 'saida', quantidade: 5.3, observacao: 'Contagem: de 45,3 kg para 40 kg' });
    expect(ajusteDaContagem(i('a', -2), '0')).toMatchObject({ tipo: 'entrada', quantidade: 2 });
    expect(ajusteDaContagem(i('a', 40), '40')).toBeNull();
    expect(ajusteDaContagem(i('a', 40), '')).toBeNull();
    expect(ajusteDaContagem(i('a', 40), '-1')).toBeNull();
  });
});
