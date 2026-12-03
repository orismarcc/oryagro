import { describe, it, expect } from 'vitest';
import { buildDreMap } from './helpers';
import { lucroDaEntry } from '../../lib/financeiro';

describe('buildDreMap — custo de insumos', () => {
  const base = {
    vendas: [],
    plantios: [{ id: 'l1', data_plantio: '2026-04-18' }],
    despesas: [{ id: 'd1', plantio_id: 'l1', valor: 109.09, data: '2026-05-05', categoria: 'Insumos Agrícolas' }],
    movimentos: [{ plantio_id: 'l1', insumo_id: 'hort', quantidade: 20, data: '2026-11-07', estoque_insumos: { preco_unitario: 4.3636 } }],
  };

  it('uso de insumo comprado como despesa não conta de novo', () => {
    const e = buildDreMap({ ...base, insumosComCompra: ['hort'] })['l1']['2026'];
    expect(e.custo_insumos).toBe(0);
    expect(e.custo_despesas).toBeCloseTo(109.09);
  });

  it('insumo sem compra registrada continua entrando pelo uso', () => {
    const e = buildDreMap(base)['l1']['2026'];
    expect(e.custo_insumos).toBeCloseTo(87.27, 2);
  });
});

describe('lucro do lote — estimativa antiga de mão de obra', () => {
  // Caso real do abacaxi (03/12/2026): 11.107,68 de despesas e 10.000 digitados
  // como mão de obra na tela de Doses → aparecia −21.107,68.
  const lote = { id: 'abx', data_plantio: '2026-12-10', mao_obra_total: 10000 };
  const despesas = [
    { id: 'a', plantio_id: 'abx', valor: 9000, data: '2026-11-26', categoria: 'Insumos Agrícolas' },
    { id: 'b', plantio_id: 'abx', valor: 2107.68, data: '2026-12-02', categoria: 'Insumos Agrícolas' },
  ];

  it('lote com despesas: o lucro é só −despesas (a estimativa não soma de novo)', () => {
    const map = buildDreMap({ plantios: [lote], despesas }, 'ano');
    const total = Object.values(map.abx).reduce((s, e) => s + lucroDaEntry(lote, e).lucro, 0);
    expect(total).toBeCloseTo(-11107.68, 2);
  });

  it('lote sem despesas: a estimativa antiga ainda conta', () => {
    const map = buildDreMap({ plantios: [lote], despesas: [] }, 'ano');
    const total = Object.values(map.abx).reduce((s, e) => s + lucroDaEntry(lote, e).lucro, 0);
    expect(total).toBe(-10000);
  });
});
