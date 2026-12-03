import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp } from 'lucide-react';
import { fmtReais } from './formato';

/**
 * "Quando a produção se firma": rampa ano a ano (% da produção plena do
 * conjunto de lotes) até o ano em que todos os lotes estão plenos — dali em
 * diante a receita anual é a expectativa realista ("de cruzeiro").
 *
 * props:
 *  rampa        [{ ano, pct }]  (% do pleno, 0–100)
 *  ano          ano da consolidação (ou null se não consolida no horizonte)
 *  receitaAno   receita prevista no ano da consolidação
 *  foraDaConta  culturas de colheita única (anuais) deixadas de fora (ex.: Abacaxi)
 */
export default function ConsolidacaoCard({ rampa, ano, receitaAno, foraDaConta = [] }) {
  if (!rampa.length) return null;
  return (
    <motion.div
      className="card px-4 py-3.5"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 }}
    >
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-accent-700">
        <TrendingUp size={13} /> Quando a produção se firma
      </p>
      {ano ? (
        <p className="mt-1 text-[13px] text-foreground leading-snug">
          A partir de <strong>{ano}</strong> todos os lotes estão em produção plena: espere cerca de{' '}
          <strong>{fmtReais(receitaAno)}</strong> por ano.
        </p>
      ) : (
        <p className="mt-1 text-[13px] text-foreground leading-snug">
          Os lotes ainda não chegam à produção plena nos próximos 10 anos.
        </p>
      )}

      {/* Rampa: cada ano uma coluna com o % do pleno */}
      <div className="mt-3 flex items-end gap-1.5" style={{ height: 64 }}>
        {rampa.map((r, i) => {
          const plena = r.pct >= 100;
          return (
            <div key={r.ano} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full">
              <span className="text-[9.5px] font-semibold text-muted-foreground tabular-nums mb-0.5">{r.pct}%</span>
              <motion.div
                className="w-full max-w-[34px] rounded-t-md"
                style={{ background: plena ? 'var(--color-accent-600)' : 'color-mix(in srgb, var(--color-accent-600) 40%, transparent)' }}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(3, r.pct * 0.42)}px` }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.06, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 mt-1">
        {rampa.map((r) => (
          <span key={r.ano} className={`flex-1 text-center text-[10px] tabular-nums ${r.ano === ano ? 'font-bold text-accent-700' : 'text-muted-foreground'}`}>
            {String(r.ano).slice(2)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[10.5px] text-muted-foreground leading-snug">
        % da produção plena dos lotes em cada ano (curva de produção de cada cultura, pela idade do lote).
        {foraDaConta.length > 0 && ` ${foraDaConta.join(', ')}: colheita única (o ciclo encerra), fora desta conta.`}
      </p>
    </motion.div>
  );
}
