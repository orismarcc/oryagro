import { describe, it, expect } from 'vitest';
import {
  gerarVencimentos, dividirProporcional, gerarParcelas, colapsarRateio, expandirRateio,
  montarParcelamento, desfazerParcelamento, resumoParcelamento, aVencer, proximoMes, lerParcelamento,
} from './parcelamento';

const soma = (xs) => Math.round(xs.reduce((s, v) => s + Number(v), 0) * 100) / 100;
const ORI = 'ori', EU = 'eu';

describe('vencimentos e parcelas', () => {
  it('mês a mês, dia 31 vira o último dia do mês, vira o ano', () => {
    expect(gerarVencimentos('2026-12-31', 3)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    expect(gerarVencimentos('2026-12-10', 2)).toEqual(['2026-12-10', '2027-01-10']);
    expect(gerarVencimentos('', 3)).toEqual([]);
  });
  it('parcelas iguais fecham o total', () => {
    const ps = gerarParcelas(100, 3, '2027-01-05');
    expect(ps.map(p => p.valor)).toEqual([33.34, 33.33, 33.33]);
    expect(ps[2]).toMatchObject({ numero_parcela: 3, data_vencimento: '2027-03-05' });
  });
  it('divisão proporcional fecha no centavo', () => {
    const v = dividirProporcional(10, [1, 1, 1]);
    expect(soma(v)).toBe(10);
    expect(dividirProporcional(5, [0, 0])).toEqual([0, 0]);
  });
});

describe('montarParcelamento — mudas de abacaxi', () => {
  const mudas = {
    id: 'mudas', valor: 9000, valor_a_vista: null,
    rateio: [
      { membro_id: ORI, valor: 4500, status: 'pendente', membro: { nome: 'Ori' } },
      { membro_id: EU, valor: 4500, status: 'pago', quitado_em: '2026-11-26', membro: { nome: 'Orismar' } },
    ],
  };
  const [r] = montarParcelamento({ itens: [mudas], total: 10200, n: 12, primeiroVencimento: '2027-01-10', hoje: '2026-12-09' });

  it('valor vira o total com juros e guarda o à vista', () => {
    expect(r.valor).toBe(10200);
    expect(r.valor_a_vista).toBe(9000);
    expect(r.parcelas).toHaveLength(12);
    expect(soma(r.parcelas.map(p => p.valor))).toBe(10200);
    expect(r.parcelas[0].valor).toBe(850);
  });

  it('a parte do Ori (metade, com juros) vira 12 pedaços pendentes, cada um com vencimento', () => {
    const ori = r.rateios.filter(x => x.membro_id === ORI);
    expect(ori).toHaveLength(12);
    expect(soma(ori.map(x => x.valor))).toBe(5100);
    expect(ori.every(x => x.status === 'pendente')).toBe(true);
    expect(ori[0]).toMatchObject({ parcela: 1, vence_em: '2027-01-10', valor: 425 });
    const eu = r.rateios.filter(x => x.membro_id === EU);
    expect(eu.every(x => x.status === 'pago' && x.quitado_em === '2026-11-26')).toBe(true);
  });

  it('cada parcela fecha: soma das partes = valor da parcela', () => {
    for (const p of r.parcelas) {
      expect(soma(r.rateios.filter(x => x.parcela === p.numero_parcela).map(x => x.valor))).toBe(p.valor);
    }
  });

  it('re-parcelar mantém pedaços e parcelas já quitados', () => {
    const gravado = { ...mudas, valor: r.valor, valor_a_vista: r.valor_a_vista, parcelas: r.parcelas.map((p, i) => (i === 0 ? { ...p, status: 'pago', data_pagamento: '2027-01-10' } : p)),
      rateio: r.rateios.map(x => (x.membro_id === ORI && x.parcela === 1 ? { ...x, status: 'pago', quitado_em: '2027-01-11' } : x)) };
    const [r2] = montarParcelamento({ itens: [gravado], total: 10300, n: 12, primeiroVencimento: '2027-01-10', hoje: '2027-02-01' });
    expect(r2.valor_a_vista).toBe(9000);
    expect(r2.parcelas[0].status).toBe('pago');
    expect(r2.rateios.find(x => x.membro_id === ORI && x.parcela === 1)).toMatchObject({ status: 'pago', quitado_em: '2027-01-11' });
    expect(r2.rateios.find(x => x.membro_id === ORI && x.parcela === 2).status).toBe('pendente');
  });

  it('voltar para à vista: valor original, sem parcelas, parte única por sócio', () => {
    const gravado = { ...mudas, valor: r.valor, valor_a_vista: 9000, rateio: r.rateios.map(x => ({ ...x, membro: { nome: 'x' } })) };
    const [v] = desfazerParcelamento([gravado], '2026-12-09');
    expect(v).toMatchObject({ valor: 9000, valor_a_vista: null, parcelas: [] });
    expect(v.rateios).toEqual([
      expect.objectContaining({ membro_id: ORI, valor: 4500, status: 'pendente', parcela: null }),
      expect.objectContaining({ membro_id: EU, valor: 4500, status: 'pago' }),
    ]);
  });
});

describe('montarParcelamento — nota com vários itens', () => {
  it('juros e parcelas repartidos pelos itens, fechando por item e por parcela', () => {
    const itens = [
      { id: 'a', valor: 100, rateio: [] },
      { id: 'b', valor: 200, rateio: [] },
    ];
    const out = montarParcelamento({ itens, total: 330, n: 3, primeiroVencimento: '2027-01-01' });
    expect(out.map(o => o.valor)).toEqual([110, 220]);
    expect(out.map(o => o.valor_a_vista)).toEqual([100, 200]);
    for (let k = 0; k < 3; k++) expect(soma(out.map(o => o.parcelas[k].valor))).toBe(110);
    out.forEach(o => expect(soma(o.parcelas.map(p => p.valor))).toBe(o.valor));
  });
});

describe('colapsar / expandir / resumo', () => {
  it('colapsa pedaços por sócio; pendente se algum pedaço pendente', () => {
    expect(colapsarRateio([
      { membro_id: ORI, valor: 10, status: 'pago' }, { membro_id: ORI, valor: 5.5, status: 'pendente' },
    ])).toEqual([expect.objectContaining({ membroId: ORI, valor: 15.5, status: 'pendente' })]);
  });
  it('expandir sem parcelas = uma parte por sócio', () => {
    const r = expandirRateio([{ membroId: ORI, valor: 10, status: 'pendente', cobertoPor: [EU] }], [], { hoje: '2026-12-09' });
    expect(r).toEqual([{ membro_id: ORI, valor: 10, status: 'pendente', quitado_em: null, coberto_por: [EU], parcela: null, vence_em: null }]);
  });
  it('resumo: parcela, juros, pagas e próxima', () => {
    const ds = [{ id: 'x', valor: 330, valor_a_vista: 300 }];
    const ps = { x: gerarParcelas(330, 3, '2027-01-01').map((p, i) => ({ ...p, status: i === 0 ? 'pago' : 'pendente' })) };
    const r = resumoParcelamento(ds, ps);
    expect(r).toMatchObject({ n: 3, valorParcela: 110, juros: 30, pagas: 1 });
    expect(r.proxima.numero).toBe(2);
    expect(resumoParcelamento(ds, {})).toBeNull();
  });
  it('aVencer só depois de hoje', () => {
    expect(aVencer({ vence_em: '2027-01-10' }, '2026-12-09')).toBe(true);
    expect(aVencer({ vence_em: '2026-12-09' }, '2026-12-09')).toBe(false);
    expect(aVencer({ vence_em: null }, '2026-12-09')).toBe(false);
  });
});

describe('formulário', () => {
  it('próximo mês e leitura dos campos', () => {
    expect(proximoMes('2026-01-31')).toBe('2026-02-28');
    expect(lerParcelamento({ total: '10.200,00', n: '12', primeiro: '2027-01-10' })).toEqual({ total: 10200, n: 12, primeiro: '2027-01-10' });
    expect(lerParcelamento({ total: '', n: '12', primeiro: '2027-01-10' })).toBeNull();
    expect(lerParcelamento({ total: '10', n: '0', primeiro: '2027-01-10' })).toBeNull();
  });
});
