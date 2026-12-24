// src/components/movimento/JanelaBaixo.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useVoltar } from '../../hooks/useVoltar';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useIsPresent, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { MOLA, DUR, deveFecharArrasto } from '../../lib/movimento';

const FOCAVEIS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Folha que sobe de baixo (acima da barra inferior: z 100 > nav z 50).
 * Fecha no X, tocando fora, com Esc, ou arrastando o cabeçalho para baixo.
 */
export default function JanelaBaixo({ aberta, ...resto }) {
  useVoltar(!!aberta, resto.onFechar); // botão voltar do celular fecha a janela
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>{aberta && <Folha key="folha" {...resto} />}</AnimatePresence>,
    document.body,
  );
}

function Folha({ onFechar, titulo, children }) {
  const reduzir = useReducedMotion();
  const arrasto = useDragControls();
  const presente = useIsPresent(); // false durante a animação de saída
  const folha = useRef(null);
  const pronta = useRef(false); // tocar na alça durante a subida travaria a folha no meio
  const [focoAnterior] = useState(() => document.activeElement);

  // Foco entra na folha ao abrir e volta para quem abriu ao fechar.
  useEffect(() => {
    if (!presente) return undefined;
    const el = folha.current;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => {
      const atual = document.activeElement;
      if (!atual || atual === document.body || el.contains(atual)) focoAnterior?.focus?.({ preventScroll: true });
    };
  }, [presente, focoAnterior]);

  useEffect(() => {
    if (!presente) return undefined;
    const tecla = (e) => {
      const el = folha.current;
      const atual = document.activeElement;
      const janelaAtual = atual?.closest('[role="dialog"]');
      if (e.defaultPrevented || (janelaAtual && janelaAtual !== el)) return; // há outra janela por cima
      if (e.key === 'Escape') { e.preventDefault(); onFechar?.(); }
      if (e.key !== 'Tab') return;
      // Tab circula só dentro da folha (o X garante ao menos um focável)
      const itens = [...el.querySelectorAll(FOCAVEIS)].filter((i) => i.getClientRects().length);
      const [primeiro, ultimo] = [itens[0], itens[itens.length - 1]];
      const fora = !el.contains(atual) || atual === el;
      if (e.shiftKey && (fora || atual === primeiro)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (fora || atual === ultimo)) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [presente, onFechar]);

  return (
    // O clique não sobe pelo portal (um card clicável em volta reabriria a folha);
    // na saída, os toques passam direto para a tela de trás.
    <div onClick={(e) => e.stopPropagation()} style={{ pointerEvents: presente ? undefined : 'none' }}>
      <motion.div
        className="fixed inset-0 z-[90] bg-black/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: DUR.media }}
        onClick={() => onFechar?.()}
      />
      <motion.div
        ref={folha}
        role="dialog"
        aria-modal="true"
        aria-label={titulo || 'Janela'}
        tabIndex={-1}
        className="fixed inset-x-0 bottom-0 z-[100] mx-auto flex max-w-xl flex-col rounded-t-[28px] bg-background-primary-default shadow-xl outline-none"
        style={{ maxHeight: '90dvh' }}
        initial={reduzir ? { opacity: 0 } : { y: '100%' }}
        animate={reduzir ? { opacity: 1 } : { y: 0 }}
        exit={reduzir ? { opacity: 0 } : { y: '100%' }}
        transition={reduzir ? { duration: DUR.rapida } : MOLA.janela}
        onAnimationStart={() => { pronta.current = false; }}
        onAnimationComplete={() => { pronta.current = true; }}
        drag={reduzir ? false : 'y'}
        dragControls={arrasto}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (deveFecharArrasto(info.offset.y, info.velocity.y)) onFechar?.(); }}
      >
        <div
          className="shrink-0 cursor-grab touch-none select-none pt-3 pb-1"
          onPointerDown={(e) => { if (pronta.current && !e.target.closest('button')) arrasto.start(e); }}
        >
          <span className="mx-auto block h-1.5 w-10 rounded-full bg-border-button-default" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2 pl-5 pr-2">
            <h2 className="min-w-0 text-lg font-semibold text-text-primary">{titulo}</h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => onFechar?.()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div
          className="min-h-0 overflow-y-auto overscroll-contain px-5"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}
