import { describe, it, expect } from 'vitest';
import { dosesDoLote, partesDaDose, textoTotal, ultimaDose } from './quantoUsar';

const lote = { plantas: 440, areaHa: 0.44 };

describe('partes da dose', () => {
  it('g por planta', () => {
    expect(partesDaDose({ produto: 'Sulfato de amônia (21% N + 24% S)', dose: '50 g/planta' }, lote))
      .toEqual([{ nome: null, qtd: '50 g', onde: 'em cada planta', total: '22 kg' }]);
  });
  it('dois produtos na mesma etapa, um por linha', () => {
    const p = partesDaDose({ produto: 'Ureia (45% N) + Cloreto de Potássio (KCl 60%)', dose: '15 g Ureia + 25 g KCl / planta' }, { plantas: 3500, areaHa: 1 });
    expect(p.map(x => [x.nome, x.qtd, x.total])).toEqual([['Ureia', '15 g', '52,5 kg'], ['Cloreto de potássio', '25 g', '87,5 kg']]);
  });
  it('kg por hectare vira por planta e mostra a conta do guia', () => {
    const [p] = partesDaDose({ produto: 'Ureia 46%', dose: '25 kg/ha' }, { plantas: 426, areaHa: 0.5 });
    expect(p).toMatchObject({ qtd: '29 g', onde: 'em cada planta (25 kg por hectare)', total: '12,5 kg' });
  });
  it('calda', () => {
    expect(partesDaDose({ produto: 'Crop Set', dose: '10 mL / 20 L de água' }, lote)[0]).toMatchObject({ qtd: '10 mL', onde: 'em cada 20 litros de água' });
    expect(partesDaDose({ produto: 'Ureia (foliar)', dose: '20 g/L' }, lote)[0]).toMatchObject({ qtd: '20 g', onde: 'em cada litro de água' });
  });
  it('faixa e dose mista ficam como no guia', () => {
    expect(partesDaDose({ produto: 'Calcário', dose: '150 a 300 g/cova', total: '66–132 kg' }, lote)[0]).toEqual({ nome: null, qtd: '150 a 300 g/cova', onde: null, total: '66–132 kg' });
    expect(partesDaDose({ produto: 'FTE + Aminoácidos', dose: '2 g/L + 2 mL/L' }, lote)[0].qtd).toBe('2 g/L + 2 mL/L');
  });
  it('sem número de plantas não inventa total', () => {
    expect(partesDaDose({ produto: 'Ureia', dose: '10 g/planta' }, {})[0].total).toBe(null);
  });
  it('totais', () => expect([textoTotal(4400), textoTotal(0.8), textoTotal(1500, 'mL')]).toEqual(['4,4 kg', '0,8 g', '1,5 L']));
});

describe('última vez e lista do lote', () => {
  const feitos = [
    { status: 'feito', data_execucao: '2026-12-19', produto: 'Sulfato de amônia 21-00-00', dose: '10 g de sulfato de amônia por planta (4,4 kg p/ 440 plantas)' },
    { status: 'feito', data_execucao: '2026-12-20', produto: 'Sulfato de amônia 21-00-00', dose: '25 g em 5 L de água' },
  ];
  it('acha a última dose por planta do mesmo produto', () => {
    expect(ultimaDose({ produto: 'Sulfato de amônia (21% N)' }, feitos)).toEqual({ qtd: '10 g', data: '2026-12-19' });
    expect(ultimaDose({ produto: 'Ureia' }, feitos)).toBe(null);
  });
  it('série vira um cartão; manejo e irrigação ficam fora', () => {
    const i = (n, prevista, x = {}) => ({ etapa: `Crop Set (nº ${n})`, produto: 'Crop Set (ou equivalente)', dose: '10 mL / 20 L de água', serie: { chave: 'crop', n }, prevista, estado: 'proxima', ...x });
    const d = dosesDoLote({ lote, recuperar: [i(2, '2026-12-20', { novaData: '2026-12-24' })], proximas: [i(4, '2027-01-10'), i(3, '2026-12-30'),
      { etapa: 'Poda', produto: '—', dose: '—', prevista: '2026-12-25' }, { etapa: 'Irrigação', produto: 'Irrigação', dose: '4 L/planta/dia', prevista: '2026-12-25' }] });
    expect(d).toHaveLength(1);
    expect(dosesDoLote({ lote, recuperar: [], proximas: [{ etapa: 'N+K', produto: 'Ureia (45% N) + Cloreto de Potássio (KCl 60%)', dose: '15 g Ureia + 25 g KCl / planta', prevista: '2027-01-02' }] })[0].produto).toBe('Ureia e cloreto de potássio');
    expect(d[0]).toMatchObject({ produto: 'Crop Set', data: '2026-12-24', atrasada: true, repete: ['2026-12-30', '2027-01-10'] });
  });
});
