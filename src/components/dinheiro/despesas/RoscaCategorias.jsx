import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { corCategoria } from './cores';
import { fmtReais } from '../projecoes/formato';

const R = 54;
const C = 2 * Math.PI * R;
const ESPESSURA = 16;

/**
 * Rosca das categorias: cada fatia "desenha" no lugar; tocar escolhe a
 * categoria (as outras apagam) e o centro mostra o valor dela.
 */
export default function RoscaCategorias({ categorias, total, selecionada, onSelecionar }) {
  const vao = categorias.length > 1 ? 2.5 : 0;
  const fatias = categorias.map((c, i) => ({
    c,
    i,
    len: Math.max(0, (c.total / total) * C - vao),
    // início da fatia = soma das anteriores
    inicio: categorias.slice(0, i).reduce((s, x) => s + (x.total / total) * C, 0),
    cor: corCategoria(c.nome, i),
  }));
  const sel = categorias.find((c) => c.nome === selecionada);

  return (
    <div className="relative mx-auto" style={{ width: 168, height: 168 }}>
      <svg viewBox="0 0 140 140" width="168" height="168" role="img" aria-label="Despesas por categoria">
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-neutral-100)" strokeWidth={ESPESSURA} />
        <g transform="rotate(-90 70 70)">
          {fatias.map(({ c, i, len, inicio: ini, cor }) => {
            const ativa = !selecionada || selecionada === c.nome;
            return (
              // `background` no style não pinta SVG: só faz o tema devolver o tom cheio, igual ao da lista
              <motion.circle
                key={c.nome}
                cx="70" cy="70" r={R} fill="none"
                stroke={cor}
                strokeLinecap="butt"
                strokeDashoffset={-ini}
                initial={{ strokeDasharray: `0 ${C}`, opacity: 1 }}
                animate={{
                  strokeDasharray: `${len} ${C}`,
                  opacity: ativa ? 1 : 0.22,
                  strokeWidth: selecionada === c.nome ? ESPESSURA + 6 : ESPESSURA,
                }}
                transition={{
                  strokeDasharray: { duration: 0.9, delay: 0.15 + i * 0.08, ease: [0.16, 1, 0.3, 1] },
                  default: { duration: 0.25 },
                }}
                style={{ cursor: 'pointer', background: cor }}
                onClick={() => onSelecionar(selecionada === c.nome ? null : c.nome)}
              />
            );
          })}
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-8 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={sel ? sel.nome : '__total'}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.18 }}
          >
            <p className="text-[12px] font-semibold text-muted-foreground leading-tight line-clamp-2">
              {sel ? sel.nome : 'Total gasto'}
            </p>
            <p className="text-[15px] font-extrabold text-foreground tabular-nums leading-tight">
              {fmtReais(sel ? sel.total : total)}
            </p>
            <p className="text-[12px] font-semibold tabular-nums" style={{ color: sel ? corCategoria(sel.nome, categorias.indexOf(sel)) : 'var(--color-neutral-500)' }}>
              {sel ? `${Math.round(sel.pct)}% do total` : `${categorias.length} categoria${categorias.length > 1 ? 's' : ''}`}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
