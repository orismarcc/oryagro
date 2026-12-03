import React from 'react';
import { motion } from 'framer-motion';
import { Sprout, ArrowRight, Wallet } from 'lucide-react';
import NumeroAnimado from './NumeroAnimado';
import { COR_IN_NATURA, COR_POLPA, fmtReais, fmtPeso, fmtQtd, pct } from './formato';

/**
 * Cartão principal: quanto entra no período e de onde vem — a conta inteira
 * em três passos (colheita → destino → dinheiro), animada.
 */
export default function ResumoProjecao({ total, rotuloPeriodo, temPolpa, children }) {
  const pctReceitaPolpa = pct(total.receitaPolpa, total.receita);
  // Colheita em kg e/ou frutos (abacaxi é vendido por fruto)
  const colheita = [total.kg > 0 && fmtPeso(total.kg), total.frutos > 0 && fmtQtd(total.frutos, true)].filter(Boolean);

  return (
    <motion.div
      className="card px-4 pt-4 pb-3.5 overflow-hidden"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <p className="text-[11.5px] font-semibold text-muted-foreground">{rotuloPeriodo.includes(' a ') ? 'Total do período' : 'Receita bruta prevista'} · {rotuloPeriodo}</p>
      <NumeroAnimado
        valor={total.receita}
        formatar={fmtReais}
        className="block text-[30px] leading-tight font-extrabold text-foreground tabular-nums"
      />

      {/* Barra: de onde vem o dinheiro */}
      <div className="mt-2.5 h-3 w-full rounded-full overflow-hidden flex" style={{ background: 'var(--color-neutral-100)' }}>
        <motion.div
          style={{ background: COR_IN_NATURA }}
          initial={{ width: 0 }}
          animate={{ width: `${total.receita > 0 ? 100 - pctReceitaPolpa : 0}%` }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.div
          style={{ background: COR_POLPA }}
          initial={{ width: 0 }}
          animate={{ width: `${pctReceitaPolpa}%` }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
        <Legenda cor={COR_IN_NATURA} texto={`In natura ${fmtReais(total.receitaInNatura)}`} />
        {(temPolpa || total.receitaPolpa > 0) && (
          <Legenda cor={COR_POLPA} texto={`Polpa ${fmtReais(total.receitaPolpa)}`} />
        )}
      </div>

      {/* Como a conta é feita */}
      <div className="mt-3.5 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-1.5">
        <Passo i={0} Icon={Sprout} titulo="Colheita" valor={colheita[0] || '—'} sub={colheita[1] ? `+ ${colheita[1]}` : 'prevista'} />
        <Seta i={0} />
        <Passo
          i={1}
          emoji="🔀"
          titulo="Destino"
          valor={pctReceitaPolpa > 0 ? `${100 - pctReceitaPolpa}% · ${pctReceitaPolpa}%` : '100% fresco'}
          sub={pctReceitaPolpa > 0 ? `fresco · polpa (${fmtPeso(total.kgPolpa)})` : 'tudo in natura'}
        />
        <Seta i={1} />
        <Passo i={2} Icon={Wallet} titulo="Dinheiro" valor={fmtReais(total.receita)} sub="antes dos custos" />
      </div>
      {children}
    </motion.div>
  );
}

function Legenda({ cor, texto }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: cor }} />
      {texto}
    </span>
  );
}

function Passo({ i, Icon, emoji, titulo, valor, sub }) {
  return (
    <motion.div
      className="rounded-xl px-2 py-2 text-center"
      style={{ background: 'var(--color-neutral-50)', border: '1px solid var(--color-neutral-200)' }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay: 0.25 + i * 0.18 }}
    >
      <div className="flex justify-center mb-0.5 text-accent-700">
        {Icon ? <Icon size={15} /> : <span className="text-[14px] leading-none">{emoji}</span>}
      </div>
      <p className="text-[10px] font-semibold text-muted-foreground">{titulo}</p>
      <p className="text-[12px] font-bold text-foreground leading-tight truncate">{valor}</p>
      <p className="text-[9.5px] text-muted-foreground leading-tight">{sub}</p>
    </motion.div>
  );
}

function Seta({ i }) {
  return (
    <motion.div
      className="flex items-center text-neutral-400"
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, delay: 0.4 + i * 0.18 }}
    >
      <ArrowRight size={13} />
    </motion.div>
  );
}
