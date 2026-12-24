/** Uma etapa do guia: dose, total no lote e dia; aberta, mostra como fazer e os botões. */
import React from 'react';
import { ChevronRight, CalendarClock, CheckCircle2, SlidersHorizontal, RotateCcw } from 'lucide-react';
import Pressable from '../movimento/Pressable';
import Recolher from '../inicio/Recolher';
import { fmtBR } from '../../lib/recomendacao';

const temTexto = (s) => s && s !== '—';

export default function LinhaEtapa({ etapa: e, meta, cor, total, hoje, aberta, ultima, onAbrir, onAnotar, onAlterar, onRefazer }) {
  const feita = e.estado === 'feita';
  const aviso = e.pulada ? 'Pulada neste lote'
    : feita ? `Feita em ${fmtBR(e.data)}`
      : e.estado === 'pulada' ? 'Perdeu a vez: siga com a próxima'
      : e.data < hoje && e.estado ? (e.registroId ? 'Atrasada na Agenda' : e.estado === 'recuperar' ? 'Atrasada' : null)
        : e.registroId ? 'Já está na Agenda' : null;
  const atrasada = aviso?.startsWith('Atrasada');
  return (
    <div style={{ borderBottom: ultima ? 'none' : '1px solid var(--color-neutral-200)' }}>
      <button onClick={onAbrir} aria-expanded={aberta} className="w-full flex items-start gap-3 px-3.5 py-3 text-left">
        <span className="text-[18px] leading-none mt-0.5" aria-hidden="true" style={{ opacity: e.pulada ? 0.45 : 1 }}>{meta.emoji}</span>
        <span className="flex-1 min-w-0">
          <span className={`block text-[14.5px] font-bold leading-snug ${e.pulada ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{e.etapa}</span>
          {!e.pulada && temTexto(e.produto) && <span className="block text-[13px] text-muted-foreground leading-snug">{e.produto}</span>}
          {!e.pulada && temTexto(e.dose) && <span className="block text-[13px] font-semibold text-foreground leading-snug">{e.dose}{total ? ` · no lote: ${total}` : ''}</span>}
          {(aviso || e.alterada) && (
            <span className="flex flex-wrap gap-x-2 text-[12.5px] font-semibold mt-0.5" style={{ color: 'var(--color-accent-700)' }}>
              {aviso && <span className="flex items-center gap-1" style={atrasada ? { color: 'var(--color-orange-800)' } : undefined}>{feita && <CheckCircle2 size={13} aria-hidden="true" />}{aviso}</span>}
              {e.alterada && !e.pulada && <span className="flex items-center gap-1"><SlidersHorizontal size={12} aria-hidden="true" />Mudada por você</span>}
            </span>
          )}
        </span>
        <span className="text-right flex-shrink-0">
          {e.data && <span className="block text-[13px] font-bold text-foreground">{fmtBR(e.data).slice(0, 5)}</span>}
          <span className={`block text-[12px] ${e.data ? 'text-muted-foreground' : 'font-bold text-foreground'}`}>{e.data && e.data.slice(0, 4) !== hoje.slice(0, 4) ? e.data.slice(0, 4) : `Dia ${e.dia}`}</span>
        </span>
        <ChevronRight size={15} className="text-muted-foreground mt-0.5 transition-transform flex-shrink-0" aria-hidden="true"
          style={{ transform: aberta ? 'rotate(90deg)' : 'none' }} />
      </button>
      <Recolher aberto={aberta}>
        <div className="px-3.5 pb-3.5 pl-11">
          {e.forma && <p className="text-[13px] text-foreground mb-1.5"><strong>Como:</strong> {e.forma}</p>}
          {e.descricao && <p className="text-[13px] text-muted-foreground leading-relaxed mb-2.5">{e.descricao}</p>}
          <div className="flex flex-wrap gap-2">
            {onRefazer && (
              <Pressable onClick={onRefazer} className="min-h-11 px-3.5 rounded-xl flex items-center gap-1.5 text-[14px] font-bold card tecla-cartao" style={{ color: 'var(--color-accent-700)' }}>
                <RotateCcw size={16} aria-hidden="true" /> Voltar a fazer
              </Pressable>
            )}
            {onAnotar && (
              <Pressable onClick={onAnotar} className="min-h-11 px-3.5 rounded-xl flex items-center gap-1.5 text-[14px] font-bold text-white" style={{ background: cor }}>
                {e.data > hoje ? <><CalendarClock size={16} aria-hidden="true" /> Agendar</> : <><CheckCircle2 size={16} aria-hidden="true" /> Já fiz</>}
              </Pressable>
            )}
            {onAlterar && (
              <Pressable onClick={onAlterar} className="min-h-11 px-3.5 rounded-xl flex items-center gap-1.5 text-[14px] font-bold card tecla-cartao" style={{ color: 'var(--color-accent-700)' }}>
                <SlidersHorizontal size={16} aria-hidden="true" /> Alterar
              </Pressable>
            )}
          </div>
        </div>
      </Recolher>
    </div>
  );
}
