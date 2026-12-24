import { describe, it, expect } from 'vitest';
import { produtoIndicado } from './produtosIndicados';
import { CULTURAS } from '../data/culturas';

const acida = { ph: 4.4, mg: 0.4, zn: 1.5 };

describe('produtoIndicado', () => {
  it('Ca + B + Mg foliar → sais simples, magnésio separado do cálcio', () => {
    const r = produtoIndicado({ etapa: 'Foliar — Cálcio + Boro + Magnésio', produto: 'Cálcio + Boro + Magnésio (foliar)', tipo: 'foliar' });
    expect(r.nome).toMatch(/Nitrato de cálcio \+ ácido bórico/);
    expect(r.preparo.join(' ')).toMatch(/100 g em 20 L/);
    expect(r.preparo.join(' ')).toMatch(/OUTRA pulverização/);
    expect(r.notas.join(' ')).toMatch(/não vai no mesmo tanque/);
  });

  it('FTE BR-12 na folha → avisa que é produto de solo e indica sais solúveis', () => {
    const r = produtoIndicado({ etapa: 'Foliar micronutrientes', produto: 'FTE BR-12 + Aminoácidos', tipo: 'foliar' });
    expect(r.porque).toMatch(/SOLO/);
    expect(r.preparo.join(' ')).toMatch(/Ácido bórico/);
    expect(r.preparo.join(' ')).toMatch(/aminoácido/);
  });

  it('foliar complexado → boro + zinco; bioestimulante → dose do rótulo', () => {
    expect(produtoIndicado({ etapa: 'Foliar — Fruit Liqui Plex', produto: 'Fruit Liqui Plex (ou foliar complexado equivalente)', tipo: 'foliar' }).nome)
      .toMatch(/bórico \+ sulfato de zinco/);
    const bio = produtoIndicado({ etapa: 'Foliar — Crop Set', produto: 'Crop Set (ou bioestimulante equivalente)', tipo: 'foliar' });
    expect(bio.preparo).toEqual(['Dose do rótulo do produto escolhido']);
    const amino = produtoIndicado({ etapa: 'Foliar — Super Amino (bioestimulante)', produto: 'Super Amino', tipo: 'foliar' });
    expect(amino.nome).toBe('Super Amino'); // lote que trocou o Crop Set não recebe Crop Set de volta
    const cab = produtoIndicado({ etapa: 'Foliar — Super CaB (cálcio + boro)', produto: 'Super CaB', tipo: 'foliar' });
    expect(cab.nome).toMatch(/^Super CaB/);
    expect(cab.preparo.join()).toMatch(/1 a 2 L por hectare/);
  });

  it('defensivo nunca recebe marca', () => {
    const r = produtoIndicado({ etapa: 'Manejo preventivo (MIP)', produto: 'Calda bordalesa (cobre) preventiva', tipo: 'aplicacao' });
    expect(r.nome).toMatch(/registrado/);
    expect(r.porque).toMatch(/receituário/);
  });

  it('ureia em solo ácido aponta o sulfato de amônio; formulado aponta a mistura', () => {
    expect(produtoIndicado({ etapa: 'Cobertura', produto: 'Ureia 46%', tipo: 'adubo' }, { analise: acida }).porque).toMatch(/sulfato de amônio/);
    expect(produtoIndicado({ etapa: 'Adubação de produção', produto: 'Adubo granulado 20-00-20', tipo: 'adubo' }).porque).toMatch(/ureia \+ cloreto/);
  });

  it('todas as culturas: nenhuma indicação sem motivo, nenhuma dose de defensivo', () => {
    for (const c of Object.values(CULTURAS)) {
      for (const e of c.cronograma || []) {
        const r = produtoIndicado(e);
        if (!r) continue;
        expect(r.nome).toBeTruthy();
        expect(r.porque).toBeTruthy();
        if (e.tipo === 'aplicacao') expect(r.preparo).toEqual([]);
      }
    }
  });
});
