/**
 * BarraConta — quanto do gasto já voltou em vendas. Enche de verde conforme as
 * vendas entram; cheia = o lote (ou tudo) se pagou. A frase embaixo diz quanto falta.
 */
import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import { MOLA } from '../../lib/movimento';
import { fmtBRL } from '../finance/helpers';

export default function BarraConta({ conta, alta = false }) {
  const reduzir = useReducedMotion();
  const largura = conta.vendido > 0 ? Math.max(3, conta.pct) : 0;
  return (
    <span className="block w-full">
      <span className="block w-full rounded-full overflow-hidden" aria-hidden="true"
        style={{ height: alta ? 14 : 10, background: 'var(--color-neutral-200)' }}>
        <motion.span className="block h-full rounded-full" style={{ background: 'var(--color-accent-600)' }}
          initial={{ width: reduzir ? `${largura}%` : 0 }} animate={{ width: `${largura}%` }}
          transition={reduzir ? { duration: 0 } : MOLA.entrada} />
      </span>
      <span className="flex items-center gap-1 mt-1.5 text-[12.5px] leading-snug"
        style={{ color: conta.pago ? 'var(--color-accent-700)' : 'var(--color-neutral-600)' }}>
        {conta.pago && <Check size={14} aria-hidden="true" className="flex-shrink-0" />}
        {conta.pago
          ? <span>Já se pagou{conta.sobrou > 0 && <> · sobrou <strong>{fmtBRL(conta.sobrou)}</strong></>}</span>
          : conta.vendido > 0
            ? <span>Falta vender <strong>{fmtBRL(conta.falta)}</strong> para se pagar</span>
            : <span>Nada vendido ainda · falta vender <strong>{fmtBRL(conta.falta)}</strong></span>}
      </span>
    </span>
  );
}
