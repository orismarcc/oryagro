import { describe, it, expect } from 'vitest';
import { contaDe, contasDosLotes, contaGeral, contaPorCultura, filtrarDespesas, FILTRO_VAZIO } from './contaLote';
import { buildDreMap, periodFromDate } from '../components/finance/helpers';

const plantios = [
  { id: 'a', cultura_id: 'abacaxi', propriedade_id: 'p1', data_plantio: '2026-12-16', total_plantas: 100 },
  { id: 'b', cultura_id: 'acerola', propriedade_id: null, data_plantio: '2026-04-01', area_ha: 0.5 },
];
const raw = {
  plantios,
  despesas: [
    { id: 1, plantio_id: 'a', valor: 900, data: '2026-11-26', categoria: 'x' },
    { id: 2, plantio_id: 'b', valor: 100, data: '2026-04-10', categoria: 'x' },
    { id: 3, plantio_id: 'b', valor: 50, data: '2027-01-10', categoria: 'x' },
    { id: 4, plantio_id: null, propriedade_id: 'p1', valor: 30, data: '2026-05-10', categoria: 'x' },
  ],
  vendas: [{ id: 9, plantio_id: 'b', quantidade: 10, preco_unitario: 20, data: '2027-01-15' }],
  movimentos: [
    { id: 'm1', plantio_id: 'a', insumo_id: 'comprado', quantidade: 5, data: '2026-12-16', estoque_insumos: { preco_unitario: 10 } },
    { id: 'm2', plantio_id: 'a', insumo_id: 'avulso', quantidade: 2, data: '2026-12-16', estoque_insumos: { preco_unitario: 10 } },
  ],
  insumosComCompra: ['comprado'],
};
const mapa = buildDreMap(raw, 'ano');
const com = (f) => ({ ...FILTRO_VAZIO, ...f });

describe('contaDe', () => {
  it('sem venda falta tudo', () => {
    expect(contaDe(100, 0)).toEqual({ gasto: 100, vendido: 0, falta: 100, sobrou: 0, pct: 0, pago: false });
  });
  it('só mostra 100% quando se pagou', () => {
    expect(contaDe(1000, 999.99)).toMatchObject({ pct: 99, pago: false, falta: 0.01 });
    expect(contaDe(1000, 1000)).toMatchObject({ pct: 100, pago: true, falta: 0, sobrou: 0 });
    expect(contaDe(100, 150)).toMatchObject({ pct: 100, sobrou: 50 });
  });
  it('sem gasto e sem venda não está pago; valor inválido vira zero', () => {
    expect(contaDe(0, 0)).toMatchObject({ pct: 0, pago: false });
    expect(contaDe(NaN, undefined)).toMatchObject({ gasto: 0, vendido: 0 });
  });
});

describe('contasDosLotes', () => {
  it('soma os períodos e não conta duas vezes o produto comprado e usado', () => {
    const [a, b] = contasDosLotes({ plantios, dreMap: mapa });
    expect([a.lote.id, a.gasto, a.insumos]).toEqual(['a', 920, 20]);
    expect(b).toMatchObject({ gasto: 150, vendido: 200, sobrou: 50, pago: true });
    expect(b.anos.map((x) => x.periodo)).toEqual(['2027', '2026']);
  });
  it('respeita período, propriedade e cultura', () => {
    expect(contasDosLotes({ plantios, dreMap: mapa, filtro: com({ periodo: '2027' }) }).map((c) => c.gasto)).toEqual([50]);
    expect(contasDosLotes({ plantios, dreMap: mapa, filtro: com({ propriedade: 'p1' }) }).map((c) => c.lote.id)).toEqual(['a']);
    expect(contasDosLotes({ plantios, dreMap: mapa, filtro: com({ propriedade: '__sem__' }) }).map((c) => c.lote.id)).toEqual(['b']);
    expect(contasDosLotes({ plantios, dreMap: mapa, filtro: com({ cultura: 'acerola' }) }).map((c) => c.lote.id)).toEqual(['b']);
  });
});

describe('filtrarDespesas', () => {
  const ids = (f) => filtrarDespesas({ despesas: raw.despesas, plantios, filtro: com(f), periodoDe: periodFromDate }).map((d) => d.id);
  it('gasto sem lote entra pela propriedade e sai com filtro de cultura', () => {
    expect(ids({})).toEqual([1, 2, 3, 4]);
    expect(ids({ propriedade: 'p1' })).toEqual([1, 4]);
    expect(ids({ cultura: 'acerola' })).toEqual([2, 3]);
    expect(ids({ periodo: '2026/27', modo: 'safra' })).toEqual([1, 3]);
  });
});

describe('totais', () => {
  const contas = contasDosLotes({ plantios, dreMap: mapa });
  it('soma os gastos sem lote', () => {
    expect(contaGeral(contas, 30)).toMatchObject({ gasto: 1100, vendido: 200, falta: 900 });
  });
  it('por cultura mostra só quem já vendeu', () => {
    expect(contaPorCultura(contas)).toMatchObject([{ culturaId: 'acerola', resultado: 50, porPlanta: null, porHa: 100 }]);
  });
});
