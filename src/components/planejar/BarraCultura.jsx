/** Uma cultura na comparação: quanto sobra e a barra do tamanho em relação à maior. */
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../../lib/movimento';
import { reaisCurto } from '../../lib/planejar';
import IconeCultura from '../IconeCultura';

export default function BarraCultura({ linha, maior, gasto = false, por = 'mes' }) {
  const reduzir = useReducedMotion();
  const { cultura, quando, ajustada } = linha;
  const sobra = por === 'mes' ? linha.porMes : linha.porAno;
  const sufixo = por === 'mes' ? 'por mês' : 'por ano';
  const valor = gasto ? linha.r.custoTotal : sobra; // o número que a lista está ordenando
  const falta = !gasto && sobra < 0;
  const pct = `${Math.max(3, Math.round((Math.abs(valor) / maior) * 100))}%`;
  return (
    <span className="block">
      <span className="flex items-baseline gap-2">
        <IconeCultura id={cultura.id} tamanho="24" className="self-center" />
        <span className="flex-1 min-w-0 truncate text-[15px] font-bold text-foreground">{cultura.nome}</span>
        <span className="text-[15px] font-bold tabular-nums" style={{ color: falta ? 'var(--color-red-700)' : 'var(--color-text-primary)' }}>{gasto ? 'gasta ' : ''}{reaisCurto(valor)}{!gasto && <span className="text-[12.5px] font-normal text-muted-foreground"> {sufixo}</span>}</span>
      </span>
      <span className="block h-3 rounded-full overflow-hidden mt-1.5" style={{ background: 'var(--color-neutral-200)' }}>
        <motion.span className="block h-3 rounded-full" style={{ background: falta ? 'var(--color-red-600)' : cultura.cor }}
          initial={reduzir ? false : { width: 0 }} animate={{ width: pct }} transition={reduzir ? { duration: 0 } : MOLA.entrada} />
      </span>
      <span className="block text-[12.5px] text-muted-foreground mt-1">{gasto ? `${sobra < 0 ? 'falta' : 'sobra'} ${reaisCurto(Math.abs(sobra))} ${sufixo} · ` : ''}{quando}{ajustada ? ' · com seus números' : ''}</span>
    </span>
  );
}
