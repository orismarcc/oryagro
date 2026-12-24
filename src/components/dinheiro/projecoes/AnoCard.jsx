import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, CalendarDays } from 'lucide-react';
import NumeroAnimado from './NumeroAnimado';
import { COR_IN_NATURA, COR_POLPA, fmtReais, fmtPeso, fmtQtd, pct } from './formato';
import IconeCultura from '../../IconeCultura';

const mola = { duration: 0.7, ease: [0.16, 1, 0.3, 1] };

/**
 * Um ano da projeção: quanto entra, quanto se colhe, de que cultura vem
 * (fresco × polpa) e, ao abrir, de que lote vem.
 *
 * props:
 *  linha      linha do ano (projetarAnosMix): { ano, kg, frutos, kgPolpa, receita*, porCultura }
 *  lotes      [{ lote, cultura, porFruto, qtd, receita, receitaPolpa, fase }] do ano
 *  fases      { [culturaId]: { chave, rotulo, pct } } — fase da produção da cultura no ano
 *  realizado  R$ já registrado em colheitas nesse ano (0 se nada)
 *  i          posição (para escalonar a animação)
 */
export default function AnoCard({ linha, lotes = [], fases = {}, realizado = 0, i = 0 }) {
  const [verLotes, setVerLotes] = useState(false);
  const culturas = Object.values(linha.porCultura).sort((a, b) => b.receita - a.receita);
  const max = Math.max(1, ...culturas.map((x) => x.receita));
  const pctPolpa = pct(linha.receitaPolpa, linha.receita);
  const colheita = [linha.kg > 0 && fmtPeso(linha.kg), linha.frutos > 0 && fmtQtd(linha.frutos, true)].filter(Boolean);
  const vazio = linha.receita <= 0 && !culturas.length;

  return (
    <motion.div
      className="card px-4 pt-3.5 pb-3"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 + i * 0.07 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-accent-700">
            <CalendarDays size={13} /> {linha.ano}
          </p>
          <NumeroAnimado valor={linha.receita} formatar={fmtReais}
            className="block text-[22px] leading-tight font-extrabold text-foreground tabular-nums" />
        </div>
        <div className="text-right text-[12px] text-muted-foreground leading-snug pt-0.5">
          {colheita.length ? colheita.map((c) => <p key={c}>{c}</p>) : <p>sem colheita</p>}
          {linha.kgPolpa > 0 && <p style={{ color: COR_POLPA }}>{fmtPeso(linha.kgPolpa)} de polpa</p>}
        </div>
      </div>

      {vazio ? (
        <p className="mt-2 text-[12px] text-muted-foreground">
          Nenhuma colheita prevista em {linha.ano}: as plantas ainda estão crescendo.
        </p>
      ) : (
        <>
          {/* Fresco × polpa no ano */}
          <div className="mt-2 h-2 w-full rounded-full overflow-hidden flex" style={{ background: 'var(--color-neutral-100)' }}>
            <motion.div style={{ background: COR_IN_NATURA }} initial={{ width: 0 }} animate={{ width: `${100 - pctPolpa}%` }} transition={mola} />
            <motion.div style={{ background: COR_POLPA }} initial={{ width: 0 }} animate={{ width: `${pctPolpa}%` }} transition={{ ...mola, delay: 0.1 }} />
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Fresco {fmtReais(linha.receitaInNatura)}
            {linha.receitaPolpa > 0 && <> · Polpa {fmtReais(linha.receitaPolpa)}</>}
          </p>

          {/* Por cultura */}
          <div className="mt-2.5 flex flex-col gap-2">
            {culturas.map((x, k) => (
              <div key={x.cultura.id}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-foreground truncate">
                    <IconeCultura id={x.cultura.id} /> {x.cultura.nome}
                    <span className="font-normal text-muted-foreground"> · {fmtQtd(x.kg, x.porFruto)}</span>
                  </span>
                  <span className="font-bold text-foreground tabular-nums">{fmtReais(x.receita)}</span>
                </div>
                {fases[x.cultura.id] && <ChipFase fase={fases[x.cultura.id]} />}
                <div className="mt-1 h-2.5 rounded-full overflow-hidden flex" style={{ background: 'var(--color-neutral-100)' }}>
                  <motion.div style={{ background: COR_IN_NATURA }} initial={{ width: 0 }} animate={{ width: `${(x.receitaInNatura / max) * 100}%` }} transition={{ ...mola, delay: k * 0.06 }} />
                  <motion.div style={{ background: COR_POLPA }} initial={{ width: 0 }} animate={{ width: `${(x.receitaPolpa / max) * 100}%` }} transition={{ ...mola, delay: 0.1 + k * 0.06 }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {realizado > 0 && (
        <p className="mt-2 text-[12px] text-muted-foreground">
          Já registrado em colheitas: <strong className="text-foreground">{fmtReais(realizado)}</strong>
        </p>
      )}

      {lotes.length > 1 && (
        <>
          <button
            onClick={() => setVerLotes((v) => !v)}
            className="mt-1 w-full min-h-11 flex items-center justify-between text-[12px] font-semibold text-accent-700 py-1"
            aria-expanded={verLotes}
          >
            Por lote ({lotes.length})
            <ChevronDown size={14} style={{ transform: verLotes ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </button>
          <AnimatePresence initial={false}>
            {verLotes && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                style={{ overflow: 'hidden' }}
              >
                <div className="divide-y divide-neutral-100">
                  {lotes.map((l) => (
                    <div key={l.lote.id} className="flex items-center gap-2 py-2">
                      <span className="text-[14px] leading-none"><IconeCultura id={l.cultura.id} /></span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-semibold text-foreground truncate">{l.lote.nome}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {fmtQtd(l.qtd, l.porFruto)}{l.receitaPolpa > 0 ? ` · polpa ${fmtReais(l.receitaPolpa)}` : ''}
                          {l.fase ? ` · ${l.fase.rotulo}` : ''}
                        </p>
                      </div>
                      <span className="text-[12px] font-bold text-foreground tabular-nums">{fmtReais(l.receita)}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.div>
  );
}

const COR_FASE = {
  inicio: 'var(--color-orange-500)',
  crescendo: 'var(--color-blue-500)',
  plena: 'var(--color-accent-600)',
  ciclo: 'var(--color-purple-500)',
  sem: 'var(--color-neutral-400)',
};

/** Etiqueta da fase: 1º ano / crescendo (com % do pleno) / produção plena. */
function ChipFase({ fase }) {
  const cor = COR_FASE[fase.chave] || COR_FASE.sem;
  return (
    <span className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-semibold rounded-full px-2 py-0.5"
      style={{ color: cor, background: `color-mix(in srgb, ${cor} 10%, transparent)` }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: cor }} />
      {fase.rotulo}
    </span>
  );
}
