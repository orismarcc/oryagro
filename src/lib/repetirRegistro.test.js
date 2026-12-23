import { describe, it, expect } from 'vitest';
import { ultimosParaRepetir } from './repetirRegistro';

const r = (o) => ({ id: Math.random(), status: 'feito', plantio_id: 'm', categoria: 'adubacao_solo', data_execucao: '2026-12-19', etapa: 'Adubação', produto: 'Sulfato', insumo_id: 's', quantidade: 4.4, unidade: 'kg', ...o });

describe('ultimosParaRepetir', () => {
  it('traz o mais recente de cada coisa e ignora agendados', () => {
    const l = ultimosParaRepetir([
      r({ data_execucao: '2026-12-01', quantidade: 3 }), r({}),
      r({ categoria: 'poda', produto: null, insumo_id: null, etapa: 'Desbrota', quantidade: null, data_execucao: '2026-12-20' }),
      r({ status: 'agendado', data_execucao: null, data_prevista: '2026-12-30', insumo_id: 'z' }),
    ]);
    expect(l.map(x => x.titulo)).toEqual(['Desbrota', 'Sulfato']);
    expect(l[1].preencher.quantidade).toBe('4.4');
    expect(l[0].preencher.quantidade).toBe('');
  });
  it('junta lotes do mesmo dia com a mesma quantidade; separa se for diferente', () => {
    expect(ultimosParaRepetir([r({}), r({ plantio_id: 'a' })])[0].plantioIds).toEqual(['m', 'a']);
    expect(ultimosParaRepetir([r({}), r({ plantio_id: 'a', quantidade: 2 })])).toHaveLength(2);
  });
  it('não leva título numerado nem a quantidade de plantio e colheita', () => {
    expect(ultimosParaRepetir([r({ etapa: 'Foliar — Crop Set nº 2' })])[0].preencher.etapa).toBe('');
    expect(ultimosParaRepetir([r({ etapa: '1ª cobertura' })])[0].preencher.etapa).toBe('');
    expect(ultimosParaRepetir([r({ etapa: 'Irrigação (até ~18/11)' })])[0].preencher.etapa).toBe('');
    expect(ultimosParaRepetir([r({ categoria: 'plantio', insumo_id: null, produto: null, etapa: 'Plantio', quantidade: 800, unidade: 'mudas' })])[0].preencher.quantidade).toBe('');
  });
  it('respeita o limite e aceita lista vazia', () => {
    expect(ultimosParaRepetir()).toEqual([]);
    expect(ultimosParaRepetir(['a', 'b', 'c', 'd'].map(i => r({ insumo_id: i })))).toHaveLength(3);
  });
});
