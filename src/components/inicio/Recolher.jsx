/** Conteúdo que abre e fecha com altura animada (sem animação em "menos movimento"). */
import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { DUR } from '../../lib/movimento';

export default function Recolher({ aberto, children }) {
  const reduzir = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {aberto && (
        <motion.div className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduzir ? 0 : DUR.media }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
