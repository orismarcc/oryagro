import { describe, expect, it } from 'vitest';
import { casaBusca, formatarDocumento, formatarTelefone, iniciais, jeitoDePagar, linkLigar, resumirCobrancas, textoVencimento } from './compradores';

const HOJE = '2026-12-24';

describe('compradores', () => {
  it('formata documento e telefone enquanto a pessoa digita', () => {
    expect(formatarDocumento('12345678901', 'cpf')).toBe('123.456.789-01');
    expect(formatarDocumento('1234', 'cpf')).toBe('123.4');
    expect(formatarDocumento('12345678000199', 'cnpj')).toBe('12.345.678/0001-99');
    expect(formatarTelefone('38999991234')).toBe('(38) 99999-1234');
    expect(formatarTelefone('3833331234')).toBe('(38) 3333-1234');
    expect(formatarTelefone('38')).toBe('(38');
  });
  it('só liga para número completo', () => {
    expect(linkLigar('(38) 99999-1234')).toBe('tel:+5538999991234');
    expect(linkLigar('99999')).toBeNull();
    expect(linkLigar(null)).toBeNull();
  });
  it('iniciais pulam "do", "da"', () => {
    expect(iniciais('Feira do Centro')).toBe('FC');
    expect(iniciais('Ana')).toBe('A');
    expect(iniciais('')).toBe('?');
  });
  it('busca sem acento em nome, cidade e tipo', () => {
    const c = { nome: 'Polpas São João', cidade: 'Montes Claros', tipo: 'atacado' };
    expect(casaBusca(c, 'sao')).toBe(true);
    expect(casaBusca(c, 'joao montes')).toBe(true);
    expect(casaBusca(c, 'atacado')).toBe(true);
    expect(casaBusca(c, 'feira')).toBe(false);
    expect(casaBusca(c, '')).toBe(true);
  });
  it('texto do vencimento', () => {
    expect(textoVencimento('2026-12-24', HOJE)).toBe('Vence hoje');
    expect(textoVencimento('2026-12-25', HOJE)).toBe('Vence amanhã');
    expect(textoVencimento('2027-01-05', HOJE)).toBe('Vence em 12 dias');
    expect(textoVencimento('2026-12-20', HOJE)).toBe('Venceu há 4 dias');
  });
  it('jeito de pagar: média das 5 últimas, e dívida velha pesa mais', () => {
    const paga = (v, p) => ({ data_vencimento: v, data_pagamento: p });
    expect(jeitoDePagar({ hoje: HOJE })).toBeNull();
    expect(jeitoDePagar({ pagas: [paga('2026-12-01', '2026-12-03')], hoje: HOJE }).nivel).toBe('bom');
    expect(jeitoDePagar({ pagas: [paga('2026-12-01', '2026-12-11')], hoje: HOJE }).texto).toBe('Costuma atrasar 10 dias');
    expect(jeitoDePagar({ abertas: [{ data_vencimento: '2026-11-01' }], hoje: HOJE }).nivel).toBe('atrasado');
    expect(jeitoDePagar({ abertas: [{ data_vencimento: '2026-12-20' }], hoje: HOJE })).toBeNull();
  });
  it('soma o que falta e o que já venceu (o de hoje ainda não venceu)', () => {
    const r = resumirCobrancas([
      { id: 1, valor: '1250', data_vencimento: '2027-01-05' }, { id: 2, valor: 600, data_vencimento: '2026-12-20' }, { id: 3, valor: 50, data_vencimento: HOJE },
    ], HOJE);
    expect(r.lista.map(p => p.id)).toEqual([2, 3, 1]);
    expect([r.total, r.vencido]).toEqual([1900, 600]);
  });
});
