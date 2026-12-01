import { describe, it, expect } from 'vitest';
import { buildDreMap } from './helpers';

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
