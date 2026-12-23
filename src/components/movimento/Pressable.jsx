// src/components/movimento/Pressable.jsx
import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOLA } from '../../lib/movimento';

/**
 * Botão "palpável" do Campo vivo: cede ao toque e volta com mola.
 * `tecla` = visual de tecla (base verde que some ao afundar; CSS `.tecla-vivo`).
 * `tamanho="grande"` garante 48 px de altura (ações principais).
 * Vibra 8 ms no toque quando o aparelho permite e não pediu menos movimento.
 */
export default function Pressable({
  tecla = false, tamanho = 'normal', className = '', onClick, disabled, type = 'button', children, ...resto
}) {
  const reduzir = useReducedMotion();
  // Estado próprio em vez de `whileTap`: o framer ignora o fim do toque em botão
  // desabilitado, e um "Salvar" que se desabilita no clique ficaria encolhido.
  const [apertado, setApertado] = useState(false);
  if (disabled && apertado) setApertado(false);

  const tocar = (e) => {
    if (!reduzir && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(8); } catch { /* aparelho sem vibração */ }
    }
    onClick?.(e);
  };

  const afunda = apertado && !disabled && !reduzir;
  const classes = [tecla ? 'tecla-vivo' : '', tamanho === 'grande' ? 'min-h-12' : '', className]
    .filter(Boolean).join(' ');

  return (
    <motion.button
      type={type}
      data-mov=""
      disabled={disabled}
      onClick={tocar}
      onTapStart={() => setApertado(true)}
      onTap={() => setApertado(false)}
      onTapCancel={() => setApertado(false)}
      initial={false}
      animate={tecla ? { y: afunda ? 3 : 0 } : { scale: afunda ? 0.96 : 1 }}
      transition={MOLA.toque}
      className={classes}
      {...resto}
    >
      {children}
    </motion.button>
  );
}
