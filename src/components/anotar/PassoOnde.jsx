/**
 * Anotar, passo 2 — em qual lote. Atividade e colheita aceitam vários; a compra
 * é de um lote só (tocar já avança) ou da propriedade toda.
 */
import React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import Pressable from '../movimento/Pressable';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import IconeCultura from '../IconeCultura';

export default function PassoOnde({ lotes, selIds, umSo, permiteSemLote, onEscolher }) {
  const linha = (id, desenho, nome, sub) => {
    const on = id ? selIds.includes(id) : false;
    return (
      <Pressable onClick={() => onEscolher(id)} aria-pressed={umSo ? undefined : on}
        className="w-full min-h-[64px] flex items-center gap-3 px-4 py-3 rounded-2xl text-left"
        style={{ background: on && !umSo ? 'var(--color-accent-50)' : 'var(--color-neutral-100)', border: `1.5px solid var(--color-${on && !umSo ? 'accent-500' : 'neutral-200'})` }}>
        <span className="text-[24px] leading-none flex-shrink-0" aria-hidden="true">{desenho}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold text-foreground leading-snug">{nome}</span>
          {sub && <span className="block text-[12px] text-muted-foreground">{sub}</span>}
        </span>
        {umSo ? <ChevronRight size={18} className="text-muted-foreground flex-shrink-0" aria-hidden="true" /> : (
          <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-white"
            style={on ? { background: 'var(--color-accent-700)' } : { border: '2px solid var(--color-neutral-400)' }}>
            {on && <Check size={16} aria-hidden="true" />}
          </span>
        )}
      </Pressable>
    );
  };
  if (!lotes.length) return <p className="text-[14px] text-muted-foreground py-6 text-center">Cadastre um lote primeiro.</p>;
  return (
    <ListaEscalonada>
      {lotes.map((l, i) => (
        <ListaItem key={l.id} indice={i} className="mb-2.5">
          {linha(l.id, <IconeCultura id={l.cultura_id} />, l.nome,
            l.total_plantas ? `${Number(l.total_plantas).toLocaleString('pt-BR')} plantas` : CULTURAS[l.cultura_id]?.nome)}
        </ListaItem>
      ))}
      {umSo && permiteSemLote && (
        <ListaItem indice={lotes.length}>{linha(null, '🏡', 'Propriedade toda', 'Despesa geral, sem lote')}</ListaItem>
      )}
    </ListaEscalonada>
  );
}
