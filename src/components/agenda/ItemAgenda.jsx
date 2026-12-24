/**
 * ItemAgenda — uma tarefa ou parcela na Agenda.
 *  - `cartao`: com os botões à mão (Feito · Mudar o dia, ou Paguei/Recebi);
 *  - sem `cartao`: linha curta; tocar abre a janela com os detalhes.
 */
import React from 'react';
import { CalendarClock, Check, ChevronRight, CreditCard, HandCoins, Loader2 } from 'lucide-react';
import { prazoAgenda } from '../../lib/calendario';
import Pressable from '../movimento/Pressable';

function Icone({ e, atrasado }) {
  const tom = atrasado ? 'red' : e.kind === 'pagar' ? 'purple' : e.kind === 'receber' ? 'amber' : 'accent';
  const Icon = e.estado === 'feito' ? Check : e.kind === 'pagar' ? CreditCard : e.kind === 'receber' ? HandCoins : null;
  return (
    <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-[19px]" aria-hidden="true"
      style={{ background: `var(--color-${tom}-${atrasado ? 100 : 50})`, color: `var(--color-${tom}-700)` }}>
      {Icon ? <Icon size={19} /> : e.emoji}
    </span>
  );
}

function Textos({ e, hoje, atrasado, mostrarData }) {
  return (
    <span className="flex-1 min-w-0">
      <span className="block text-[14.5px] font-bold text-foreground leading-snug">{e.titulo}</span>
      <span className="block text-[12.5px] text-muted-foreground leading-snug mt-0.5">{e.sub}</span>
      {mostrarData && (
        <span className="block text-[12.5px] font-bold mt-0.5" style={{ color: atrasado ? 'var(--color-red-700)' : 'var(--color-neutral-600)' }}>
          {prazoAgenda(e.data, hoje)}
        </span>
      )}
    </span>
  );
}

const VERBO = { tarefa: 'Feito', pagar: 'Paguei', receber: 'Recebi' };

/** Os botões da tarefa/parcela (no cartão e na janela de detalhes). */
export function BotoesItem({ e, ocupado, onResolver, onMudarDia }) {
  return (
    <div className="flex gap-2.5 pb-1">
      <Pressable tecla tamanho="grande" onClick={() => onResolver(e)} disabled={ocupado}
        className="flex-1 flex items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white disabled:opacity-60"
        style={{ background: 'var(--color-accent-700)' }}>
        {ocupado ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} aria-hidden="true" />} {VERBO[e.kind]}
      </Pressable>
      {e.kind === 'tarefa' && (
        <Pressable tamanho="grande" onClick={() => onMudarDia(e)} disabled={ocupado}
          className="tecla-cartao flex-1 flex items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-foreground"
          style={{ background: 'var(--color-neutral-100)', border: '1px solid var(--color-neutral-200)' }}>
          <CalendarClock size={17} aria-hidden="true" /> Mudar o dia
        </Pressable>
      )}
    </div>
  );
}

export default function ItemAgenda({ e, hoje, cartao = false, mostrarData = true, ocupado, onAbrir, onResolver, onMudarDia }) {
  const atrasado = e.estado !== 'feito' && e.data < hoje;
  const linha = (
    <>
      <Icone e={e} atrasado={atrasado} />
      <Textos e={e} hoje={hoje} atrasado={atrasado} mostrarData={mostrarData} />
      <ChevronRight size={17} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
    </>
  );
  if (!cartao) {
    return (
      <Pressable onClick={() => onAbrir(e)} className="card w-full flex items-center gap-3 px-3.5 py-3 text-left">{linha}</Pressable>
    );
  }
  return (
    <div className="card p-3.5" style={atrasado ? { background: 'var(--color-red-50)', borderColor: 'var(--color-red-200)' } : undefined}>
      <button type="button" onClick={() => onAbrir(e)} className="w-full flex items-center gap-3 text-left mb-3">{linha}</button>
      <BotoesItem e={e} ocupado={ocupado} onResolver={onResolver} onMudarDia={onMudarDia} />
    </div>
  );
}
