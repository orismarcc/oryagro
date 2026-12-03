import { describe, it, expect } from 'vitest';
import { alternativasDaEtapa, parseDoseMassa, fontesNoTexto, parseFormula } from './alternativas';

const acido = { ph: 4.4, k: 30, mg: 0.4, zn: 0.5 };

describe('leitura de dose e fontes', () => {
  it('dose por planta e por hectare', () => {
    expect(parseDoseMassa('30 g/planta de sulfato + 20 g/planta de nitrato')).toEqual({ base: 'planta', valores: [30, 20], faixa: false });
    expect(parseDoseMassa('60 kg/ha')).toEqual({ base: 'ha', valores: [60], faixa: false });
    expect(parseDoseMassa('100–200 g por cova').valores).toEqual([150]);
    expect(parseDoseMassa('10 mL / 20 L de água')).toBeNull();
  });
  it('acha as fontes na ordem do texto', () => {
    expect(fontesNoTexto('Sulfato de amônia + Nitrato de cálcio').map(f => f.id)).toEqual(['sulfato_amonio', 'nitrato_calcio']);
    expect(parseFormula('Adubo granulado 20-00-20')).toMatchObject({ N: 20, P: 0, K: 20 });
  });
});

describe('equivalência pelo nutriente (sem inventar dose)', () => {
  it('sulfato de amônio → ureia com o mesmo N', () => {
    const alts = alternativasDaEtapa({ tipo: 'adubo', etapa: 'Cobertura nitrogenada', produto: 'Sulfato de amônia', dose: '45 g/planta' }, { plantas: 100 });
    const ureia = alts.find(a => /ureia/i.test(a.titulo));
    // 45 × 21% = 9,45 g N → 9,45 / 45% = 21 g de ureia
    expect(ureia.linhas[0]).toContain('21 g/planta');
    expect(ureia.linhas[0]).toContain('total 2,1 kg');
  });
  it('solo ácido põe o sulfato de amônio na frente e avisa da ureia', () => {
    const alts = alternativasDaEtapa({ tipo: 'adubo', etapa: 'Cobertura', produto: 'Ureia', dose: '20 g/planta' }, { analise: acido });
    expect(alts[0].titulo).toMatch(/sulfato de amônio/);
    expect(alts[0].recomendada).toBe(true);
  });
  it('formulado vira adubos simples e opção de fertirrigação', () => {
    const alts = alternativasDaEtapa({ tipo: 'adubo', etapa: 'Adubação de produção — 20-00-20', produto: 'Adubo granulado 20-00-20', dose: '70 g/planta' }, { plantas: 440 });
    expect(alts.map(a => a.titulo).join(' ')).toMatch(/adubos simples/);
    expect(alts.map(a => a.titulo).join(' ')).toMatch(/fertirrigação/);
    // 70 × 20% K₂O = 14 g → 14 / 60% = 23 g de KCl
    expect(alts[0].linhas.some(l => /Cloreto de potássio.*23 g/.test(l))).toBe(true);
  });
  it('nitrato de cálcio mantém o cálcio na 1ª opção', () => {
    const alts = alternativasDaEtapa({ tipo: 'adubo', etapa: 'Cobertura de cálcio', produto: 'Nitrato de cálcio', dose: '45 g/planta' }, {});
    expect(alts[0].titulo).toMatch(/gesso/i);
  });
  it('MAP em cobertura só troca por fontes solúveis', () => {
    const alts = alternativasDaEtapa({ tipo: 'adubo', etapa: 'Adubação de cobertura — MAP 11-52 (fertirrigação)', produto: 'MAP 11-52', dose: '20 g/planta' }, {});
    expect(alts.length).toBeGreaterThan(0);
    expect(alts.every(a => !/Superfosfato/.test(a.titulo))).toBe(true);
  });
});

describe('foliar e defensivo', () => {
  it('bioestimulante: alternativas sem número inventado', () => {
    const alts = alternativasDaEtapa({ tipo: 'foliar', etapa: 'Foliar — Crop Set (bioestimulante)', produto: 'Crop Set', dose: '10 mL / 20 L' }, {});
    expect(alts.length).toBeGreaterThanOrEqual(2);
    expect(alts.every(a => a.linhas.every(l => /rótulo/.test(l)))).toBe(true);
  });
  it('defensivo: nunca traz dose', () => {
    const alts = alternativasDaEtapa({ tipo: 'aplicacao', etapa: 'Manejo preventivo', produto: 'Inseticida', dose: 'rótulo' }, {});
    expect(alts.every(a => !/\d+\s*(g|mL|kg)\b/.test(a.linhas.join(' ')))).toBe(true);
  });
  it('zinco baixo na análise acrescenta opção de zinco no foliar', () => {
    const alts = alternativasDaEtapa({ tipo: 'foliar', etapa: 'Foliar pré-florada — Cálcio + Boro', produto: 'Cálcio + boro', dose: '50 mL / 20 L' }, { analise: acido });
    expect(alts.some(a => /zinco/i.test(a.titulo))).toBe(true);
  });
});
