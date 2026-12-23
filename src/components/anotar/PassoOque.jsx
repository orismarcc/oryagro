/**
 * Anotar, passo 1 — "O que você fez?": repetir a última vez ou escolher num
 * botão grande. Tocar já leva ao passo seguinte.
 */
import React, { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { getCategoria } from '../../hooks/useAtividades';
import Pressable from '../movimento/Pressable';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import Recolher from '../inicio/Recolher';

// [valor, já feito, a fazer] — 'colheita' e 'compra' são modos do formulário
const PRINCIPAIS = [
  ['adubacao_solo', 'Adubei', 'Adubar'], ['adubacao_foliar', 'Adubo na folha', 'Adubo na folha'], ['defensivo', 'Defensivo', 'Defensivo'],
  ['irrigacao', 'Irriguei', 'Irrigar'], ['poda', 'Podei', 'Podar'], ['solo', 'Capinei', 'Capinar'],
  ['plantio', 'Plantei', 'Plantar'], ['colheita', 'Colhi', 'Colher'], ['compra', 'Comprei', null],
];
const OUTRAS = [
  ['fertirrigacao', 'Fertirrigação', 'Fertirrigação'], ['monitoramento', 'Vistoria / análise', 'Vistoria / análise'],
  ['anotacao', 'Só uma anotação', 'Lembrete'], ['outros', 'Outra coisa', 'Outra coisa'],
];

const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const fmtDia = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

export default function PassoOque({ agendado, repetiveis, loteFixo, lotePorId, onEscolher, onRepetir }) {
  const [outras, setOutras] = useState(false);
  const botao = ([valor, feito, fazer]) => (agendado && !fazer ? null : (
    <Pressable key={valor} onClick={() => onEscolher(valor)}
      className="min-h-[84px] px-1 py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-center"
      style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' }}>
      <span className="text-[26px] leading-none" aria-hidden="true">{valor === 'compra' ? '🛒' : getCategoria(valor).emoji}</span>
      <span className="text-[13px] font-bold leading-tight text-foreground">{agendado ? fazer : feito}</span>
    </Pressable>
  ));

  return (
    <>
      {repetiveis.length > 0 && (
        <section className="mb-5" aria-label="Igual à última vez">
          <h3 className="text-[13px] font-bold text-muted-foreground mb-2">Igual à última vez</h3>
          <ListaEscalonada>
            {repetiveis.map((r, i) => {
              const nomes = (loteFixo ? [loteFixo] : r.plantioIds).map(id => lotePorId[id]).filter(Boolean);
              return (
                <ListaItem key={r.id} indice={i} className="mb-2">
                  <Pressable onClick={() => onRepetir(r)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left"
                    style={{ background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-200)' }}>
                    <span className="text-[21px] leading-none flex-shrink-0" aria-hidden="true">{getCategoria(r.preencher.categoria).emoji}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-bold text-foreground truncate">{r.titulo}</span>
                      <span className="block text-[12px] text-muted-foreground truncate">
                        {[nomes.map(l => `${CULTURAS[l.cultura_id]?.emoji || ''} ${l.nome}`).join(', '),
                          r.preencher.quantidade && `${fmtQ(r.preencher.quantidade)} ${r.preencher.unidade}`, fmtDia(r.data)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <RotateCcw size={17} className="flex-shrink-0" style={{ color: 'var(--color-accent-700)' }} aria-hidden="true" />
                  </Pressable>
                </ListaItem>
              );
            })}
          </ListaEscalonada>
          <h3 className="text-[13px] font-bold text-muted-foreground mt-4">Ou escolha</h3>
        </section>
      )}
      <div className={`grid grid-cols-3 gap-2 ${repetiveis.length ? '-mt-3' : ''}`}>{PRINCIPAIS.map(botao)}</div>
      <button type="button" onClick={() => setOutras(v => !v)} aria-expanded={outras}
        className="w-full h-12 flex items-center justify-center gap-1 text-[13.5px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
        Outras atividades
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform duration-300 ${outras ? 'rotate-180' : ''}`} />
      </button>
      <Recolher aberto={outras}><div className="grid grid-cols-2 gap-2 pb-1">{OUTRAS.map(botao)}</div></Recolher>
    </>
  );
}
