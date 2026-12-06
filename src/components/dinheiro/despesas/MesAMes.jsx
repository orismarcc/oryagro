import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { corCategoria } from './cores';
import { fmtReais, fmtReaisCurto } from '../projecoes/formato';

const ALTURA = 112;

/**
 * Colunas empilhadas por mês, cada cor uma categoria. Com uma categoria
 * escolhida, mostra só ela (a escala se ajusta). Tocar num mês detalha.
 */
export default function MesAMes({ serie, categorias, selecionada }) {
  const [mesAberto, setMesAberto] = useState(null);
  if (serie.length < 2) return null;

  const ordem = categorias.map((c) => c.nome);
  const valorMes = (m) => (selecionada ? m.porCategoria[selecionada] || 0 : m.total);
  const max = Math.max(1, ...serie.map(valorMes));
  const poucos = serie.length <= 7;
  const detalhe = serie.find((m) => m.mes === mesAberto);

  return (
    <div className="mt-4">
      <p className="text-[11.5px] font-bold text-foreground mb-2">
        Mês a mês{selecionada ? <span className="font-semibold text-muted-foreground"> · {selecionada}</span> : null}
      </p>
      <div className="flex items-end gap-1" style={{ height: ALTURA + 16 }}>
        {serie.map((m, i) => {
          const v = valorMes(m);
          const h = (v / max) * ALTURA;
          const segs = selecionada
            ? [{ nome: selecionada, v }]
            : ordem.map((nome) => ({ nome, v: m.porCategoria[nome] || 0 })).filter((s) => s.v > 0);
          const aberto = mesAberto === m.mes;
          return (
            <button
              key={m.mes}
              type="button"
              onClick={() => setMesAberto(aberto ? null : m.mes)}
              className="flex-1 min-w-0 h-full flex flex-col items-center justify-end"
              aria-label={`${m.rotulo}: ${fmtReais(v)}`}
            >
              {poucos && v > 0 && (
                <motion.span
                  className="text-[8.5px] font-semibold text-muted-foreground tabular-nums mb-0.5 whitespace-nowrap"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.05 }}
                >
                  {fmtReaisCurto(v).replace('R$ ', '')}
                </motion.span>
              )}
              <motion.div
                className="w-full max-w-[30px] rounded-t-md overflow-hidden flex flex-col-reverse"
                style={{ outline: aberto ? '2px solid var(--color-neutral-300)' : 'none', outlineOffset: 1 }}
                initial={{ height: 0 }}
                animate={{ height: Math.max(v > 0 ? 3 : 0, h) }}
                transition={{ duration: 0.65, delay: 0.1 + i * 0.05, ease: [0.16, 1, 0.3, 1] }}
              >
                {segs.map((s) => (
                  <div
                    key={s.nome}
                    style={{ height: `${(s.v / (v || 1)) * 100}%`, background: corCategoria(s.nome, ordem.indexOf(s.nome)) }}
                  />
                ))}
              </motion.div>
            </button>
          );
        })}
      </div>
      <div className="flex gap-1 mt-1">
        {serie.map((m) => (
          <span key={m.mes}
            className={`flex-1 min-w-0 text-center text-[9px] tabular-nums truncate ${mesAberto === m.mes ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
            {poucos ? m.rotulo : m.rotulo.slice(0, 3)}
          </span>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {detalhe && (
          <motion.div
            key={detalhe.mes}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            style={{ overflow: 'hidden' }}
          >
            <div className="mt-2 rounded-xl px-3 py-2" style={{ background: 'var(--color-neutral-50)', border: '1px solid var(--color-neutral-200)' }}>
              <p className="text-[11px] font-bold text-foreground">
                {detalhe.rotulo}: {fmtReais(detalhe.total)}
              </p>
              {detalhe.total > 0 ? (
                <div className="mt-1 flex flex-col gap-0.5">
                  {ordem.filter((nome) => detalhe.porCategoria[nome] > 0).map((nome) => (
                    <p key={nome} className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                      <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: corCategoria(nome, ordem.indexOf(nome)) }} />
                      <span className="flex-1 truncate">{nome}</span>
                      <span className="font-semibold text-foreground tabular-nums">{fmtReais(detalhe.porCategoria[nome])}</span>
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-[10.5px] text-muted-foreground">Nenhuma despesa neste mês.</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
