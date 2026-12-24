/** Recado curto de resultado: deu certo (verde) ou precisa de atenção (vermelho). */
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { DUR } from '../lib/movimento';

export default function Recado({ texto, erro = false }) {
  const tom = erro ? 'red' : 'accent';
  const Icon = erro ? AlertCircle : CheckCircle2;
  return (
    <AnimatePresence initial={false}>
      {texto && (
        <motion.div role={erro ? 'alert' : 'status'} className="overflow-hidden"
          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DUR.media }}>
          <p className="flex items-start gap-2 rounded-xl px-3.5 py-3 text-[14px] font-medium leading-snug"
            style={{ background: `var(--color-${tom}-50)`, border: `1px solid var(--color-${tom}-200)`, color: `var(--color-${tom}-800)` }}>
            <Icon size={18} className="flex-shrink-0 mt-px" aria-hidden="true" />{texto}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
