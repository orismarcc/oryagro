/**
 * TarefaDestaque — o centro do Início: UMA tarefa por vez.
 * "Feito" marca hoje e chama a próxima (com Desfazer logo abaixo); "Pular" só
 * manda para o fim da fila; "Ver todas" abre a lista completa.
 * Também é a próxima tarefa da tela do lote (`noLote`: sem repetir o nome dele).
 */
import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, CheckCircle2, ChevronDown, Loader2, PartyPopper, Undo2 } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { getCategoria } from '../../hooks/useAtividades';
import { ordenarFila, pular, rotuloPrazo } from '../../lib/filaTarefas';
import { MOLA, DUR } from '../../lib/movimento';
import Pressable from '../movimento/Pressable';
import Recolher from './Recolher';
import IconeCultura from '../IconeCultura';

const BRAND = 'var(--color-accent-700)';
const COR_PRAZO = { atrasada: 'var(--color-red-600)', hoje: 'var(--color-orange-700)', futura: 'var(--color-blue-700)' };
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/** "13,2 kg · 30 g por planta" — só o que foi anotado. */
const detalhe = (a) => [
  Number.isFinite(parseFloat(a.quantidade)) ? `${fmtQ(a.quantidade)} ${a.unidade || ''}`.trim() : null,
  a.dose || a.produto,
].filter(Boolean).join(' · ');

export default function TarefaDestaque({
  tarefas, lotePorId, hoje, concluindo, onFeito, onEditar, onAgenda, onAgendar, ultimaFeita, onDesfazer, noLote = false,
}) {
  const reduzir = useReducedMotion();
  const [pulados, setPulados] = useState([]);
  const [voltou, setVoltou] = useState(null); // id da tarefa desfeita: volta para a frente
  const [todas, setTodas] = useState(false);

  const desfazer = () => {
    setPulados(p => p.filter(id => id !== ultimaFeita.id));
    setVoltou(ultimaFeita.id);
    onDesfazer();
  };

  const fila = ordenarFila(tarefas, pulados, voltou);
  const a = fila[0];
  const lote = a && lotePorId[a.plantio_id];
  const prazo = a && rotuloPrazo(a.data_prevista, hoje);

  return (
    <section className="card mb-3 overflow-hidden" aria-label="Próxima tarefa">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={a?.id || 'em-dia'} className="p-4"
          initial={reduzir ? { opacity: 0 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0, transition: reduzir ? { duration: DUR.rapida } : MOLA.entrada }}
          exit={{ opacity: 0, ...(reduzir ? {} : { x: -28 }), transition: { duration: DUR.rapida } }}>
          {a ? (
            <>
              <button type="button" onClick={() => onEditar(a)} className="w-full flex items-start gap-3 text-left">
                <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-[23px] flex-shrink-0"
                  style={{ background: 'var(--color-accent-50)' }} aria-hidden="true">{getCategoria(a.categoria).emoji}</span>
                <span className="flex-1 min-w-0" aria-live="polite">
                  <span className="block text-[12px] font-bold" style={{ color: COR_PRAZO[prazo.tom] }}>{prazo.texto}</span>
                  <span className="block text-[17px] font-bold leading-snug text-foreground mt-0.5">{a.etapa}</span>
                  {!noLote && <span className="block text-[13px] text-muted-foreground mt-1"><IconeCultura id={lote?.cultura_id} /> {lote?.nome}</span>}
                  {detalhe(a) && <span className="block text-[13px] text-muted-foreground line-clamp-2">{detalhe(a)}</span>}
                </span>
              </button>
              <div className="flex gap-2.5 mt-4 pb-1">
                <Pressable tecla tamanho="grande" onClick={() => onFeito(a)} disabled={concluindo === a.id}
                  className="flex-1 flex items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white disabled:opacity-60"
                  style={{ background: BRAND }}>
                  {concluindo === a.id ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Feito
                </Pressable>
                {fila.length > 1 && (
                  <Pressable tamanho="grande" onClick={() => setPulados(p => pular(p, a.id))} disabled={concluindo === a.id}
                    className="px-5 rounded-2xl text-[14px] font-bold text-foreground"
                    style={{ background: 'var(--color-neutral-100)' }}>
                    Pular
                  </Pressable>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'var(--color-accent-50)', color: BRAND }}><PartyPopper size={22} aria-hidden="true" /></span>
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold text-foreground">Nada para fazer agora</p>
                <p className="text-[13px] text-muted-foreground">
                  {noLote ? 'Nenhuma tarefa agendada neste lote.' : 'Nenhuma tarefa nos próximos 7 dias.'}{' '}
                  <button type="button" onClick={onAgendar} className="font-bold underline py-1" style={{ color: BRAND }}>Agendar uma</button>
                </p>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Recolher aberto={!!ultimaFeita}>
        <div className="flex items-center gap-2 pl-4 pr-2 py-1" style={{ background: 'var(--color-accent-50)', color: 'var(--color-accent-800)' }}>
          <CheckCircle2 size={16} className="flex-shrink-0" aria-hidden="true" />
          <p className="flex-1 min-w-0 truncate text-[12.5px] font-semibold">Feito: {ultimaFeita?.etapa}</p>
          <button type="button" onClick={desfazer} disabled={!!ultimaFeita && concluindo === ultimaFeita.id}
            className="h-11 px-2 flex items-center gap-1 text-[12.5px] font-bold">
            <Undo2 size={14} aria-hidden="true" /> Desfazer
          </button>
        </div>
      </Recolher>

      <div className="flex border-t border-border-button-default divide-x divide-border-button-default">
        {fila.length > 1 && (
          <button type="button" onClick={() => setTodas(v => !v)} aria-expanded={todas}
            className="flex-1 h-11 flex items-center justify-center gap-1 text-[13px] font-bold" style={{ color: BRAND }}>
            {todas ? 'Esconder lista' : `Ver todas (${fila.length})`}
            <ChevronDown size={15} aria-hidden="true" className={`transition-transform duration-300 ${todas ? 'rotate-180' : ''}`} />
          </button>
        )}
        <button type="button" onClick={onAgenda} className="flex-1 h-11 text-[13px] font-bold" style={{ color: BRAND }}>{noLote ? 'Ver calendário' : 'Abrir agenda'}</button>
      </div>
      <Recolher aberto={todas && fila.length > 1}>
        {tarefas.map(t => {
          const p = rotuloPrazo(t.data_prevista, hoje);
          const l = lotePorId[t.plantio_id];
          return (
            <div key={t.id} className="flex items-center gap-3 px-4 py-2.5 border-t border-border-button-default">
              <span className="text-[18px] flex-shrink-0" aria-hidden="true">{getCategoria(t.categoria).emoji}</span>
              <button type="button" className="flex-1 min-w-0 text-left" onClick={() => onEditar(t)}>
                <span className="block text-[13px] font-bold text-foreground leading-snug">{t.etapa}</span>
                {!noLote && <span className="block text-[11.5px] text-muted-foreground truncate"><IconeCultura id={l?.cultura_id} /> {l?.nome}</span>}
                <span className="block text-[11.5px] font-bold" style={{ color: COR_PRAZO[p.tom] }}>{p.texto}</span>
              </button>
              <button type="button" onClick={() => onFeito(t)} disabled={concluindo === t.id} aria-label={`Marcar como feito: ${t.etapa}`}
                className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                style={{ background: 'var(--color-accent-50)', color: BRAND }}>
                {concluindo === t.id ? <Loader2 size={17} className="animate-spin" /> : <Check size={18} />}
              </button>
            </div>
          );
        })}
      </Recolher>
    </section>
  );
}
