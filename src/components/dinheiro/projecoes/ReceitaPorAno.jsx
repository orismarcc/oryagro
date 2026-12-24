import React from 'react';
import { motion } from 'framer-motion';
import { COR_IN_NATURA, COR_POLPA, fmtReais, fmtReaisCurto } from './formato';

const ALTURA = 96;
const mola = { duration: 0.7, ease: [0.16, 1, 0.3, 1] };

/**
 * Colunas da receita por ano (in natura embaixo, polpa em cima), embutidas no
 * card do período. `realizado` (por ano) marca o que já foi registrado.
 * Só faz sentido com 2 anos ou mais (com 1 ano o card do ano já detalha).
 */
export default function ReceitaPorAno({ linhas, realizado = {} }) {
  if (linhas.length < 2) return null;

  const max = Math.max(1, ...linhas.map((l) => Math.max(l.receita, realizado[l.ano] || 0)));
  const temReceita = linhas.some((l) => l.receita > 0);

  return (
    <div className="mt-3.5 pt-3 border-t border-neutral-100">
      <p className="text-[12px] font-semibold text-muted-foreground mb-2">Vendas de cada ano, em reais</p>
      {!temReceita && <SemProducao />}
      <div className="flex items-end justify-around gap-2" style={{ height: ALTURA + 34 }}>
        {linhas.map((l, i) => {
          const hIn = (l.receitaInNatura / max) * ALTURA;
          const hPo = (l.receitaPolpa / max) * ALTURA;
          const real = realizado[l.ano] || 0;
          return (
            <div key={l.ano} className="flex flex-col items-center flex-1 min-w-0 max-w-[64px]">
              <motion.span
                className="text-[12px] font-bold text-foreground tabular-nums mb-1 whitespace-nowrap"
                initial={{ opacity: 0 }} animate={{ opacity: l.receita > 0 ? 1 : 0.4 }}
                transition={{ delay: 0.3 + i * 0.08 }}
              >
                {l.receita > 0 ? fmtReaisCurto(l.receita).replace('R$ ', '') : '—'}
              </motion.span>
              <div className="relative w-full flex flex-col justify-end items-center" style={{ height: ALTURA }}>
                <div className="w-full max-w-[40px] flex flex-col justify-end rounded-t-lg overflow-hidden">
                  <motion.div style={{ background: COR_POLPA }} initial={{ height: 0 }} animate={{ height: hPo }} transition={{ ...mola, delay: 0.15 + i * 0.08 }} />
                  <motion.div style={{ background: COR_IN_NATURA }} initial={{ height: 0 }} animate={{ height: hIn }} transition={{ ...mola, delay: i * 0.08 }} />
                </div>
                {real > 0 && (
                  <motion.div
                    className="absolute left-1/2 -translate-x-1/2 w-[52px] border-t-2 border-dashed"
                    style={{ borderColor: 'var(--color-neutral-700)' }}
                    initial={{ bottom: 0, opacity: 0 }}
                    animate={{ bottom: (real / max) * ALTURA, opacity: 1 }}
                    transition={{ ...mola, delay: 0.4 }}
                    title={`Registrado: ${fmtReais(real)}`}
                  />
                )}
              </div>
              <span className="mt-1 text-[12px] font-semibold text-muted-foreground">{l.ano}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
        <Leg cor={COR_IN_NATURA} t="In natura" />
        {linhas.some((l) => l.receitaPolpa > 0) && <Leg cor={COR_POLPA} t="Polpa" />}
        {Object.values(realizado).some((v) => v > 0) && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed" style={{ borderColor: 'var(--color-neutral-700)' }} /> Já registrado
          </span>
        )}
      </div>
    </div>
  );
}


function Leg({ cor, t }) {
  return <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: cor }} />{t}</span>;
}

function SemProducao() {
  return (
    <p className="text-[12px] text-muted-foreground text-center py-3">
      Nenhuma colheita prevista neste período — as plantas ainda estão crescendo.
    </p>
  );
}
