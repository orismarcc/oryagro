import { describe, it, expect } from 'vitest';
import { agruparContas, nomeConta, rotuloParcela } from './contasPagar';

const p = (id, nota, n, valor, venc, extra = {}) => ({
  id, despesa_id: `d${id}`, numero_parcela: n, valor, data_vencimento: venc,
  despesa: { id: `d${id}`, nota_id: nota, produto: 'Mudas de abacaxi' }, ...extra,
});

describe('contas a pagar', () => {
  it('junta itens da mesma nota e ordena pelo vencimento', () => {
    const g = agruparContas([p(1, 'n', 2, 10.1, '2027-02-01'), p(2, 'n', 2, 20.2, '2027-02-01'), p(3, null, 2, 799.94, '2027-01-16', { totalParcelas: 12 })]);
    expect(g.map(x => [x.ids, x.valor])).toEqual([[[3], 799.94], [[1, 2], 30.3]]);
    expect(nomeConta(g[0])).toBe('Mudas de abacaxi');
    expect(nomeConta(g[1])).toBe('Compra com 2 itens');
    expect(rotuloParcela(g[0])).toBe('Parcela 2 de 12');
    expect(rotuloParcela(g[1])).toBe('Parcela 2');
  });
});
