/**
 * QuemPagouCard — no lote: quanto cada sócio colocou nas despesas divididas,
 * em R$ e %, quanto já pagou, quanto falta e a diferença para a média.
 */
import React from 'react';
import { Scale } from 'lucide-react';
import { resumoPorSocio } from '../../lib/rateio';
import { hojeLocalISO } from '../../hooks/useAtividades';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// Parte pendente que ninguém cobriu ainda (a coberta aparece como "Deve … a …")
const semCredor = (s) => s.pendente - s.deve.reduce((t, d) => t + d.valor, 0);
const fmtPct = (v) => `${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

export default function QuemPagouCard({ despesas, rateios, membros, cor }) {
  const r = resumoPorSocio(despesas, rateios, membros, hojeLocalISO());
  if (!r.socios.length || r.totalDividido <= 0) return null;

  const media = r.totalDividido / r.socios.length;
  const empatado = r.socios.every(s => Math.abs(s.diferenca) < 0.01);

  return (
    <div className="card p-4 mb-5">
      <p className="section-label mb-1 flex items-center gap-1.5"><Scale size={13} /> Quem pagou o quê</p>
      <p className="text-[11px] text-muted-foreground mb-3">
        Total dividido entre os sócios: <strong>{fmtBRL(r.totalDividido)}</strong> · média por sócio {fmtBRL(media)}
      </p>

      <div className="flex flex-col gap-3">
        {r.socios.map(s => {
          const dif = s.diferenca;
          const corDif = Math.abs(dif) < 0.01 ? 'var(--color-neutral-500)' : dif > 0 ? 'var(--color-accent-700)' : 'var(--color-orange-700)';
          return (
            <div key={s.membroId}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-bold truncate">{s.nome}</span>
                <span className="text-[13px] font-extrabold flex-shrink-0" style={{ color: cor }}>
                  {fmtBRL(s.parte)} <span className="text-[11px] font-bold text-muted-foreground">({fmtPct(s.percentual)})</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full mt-1 overflow-hidden" style={{ background: 'var(--color-neutral-200)' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.percentual)}%`, background: cor }} />
              </div>
              <p className="text-[11px] mt-1 flex flex-wrap gap-x-3">
                <span style={{ color: 'var(--color-accent-700)' }}>Pagou {fmtBRL(s.desembolso)}</span>
                {semCredor(s) > 0.005 && <span className="font-bold" style={{ color: 'var(--color-orange-700)' }}>Falta {fmtBRL(semCredor(s))}</span>}
                {s.aVencer > 0.005 && <span className="text-muted-foreground">A vencer {fmtBRL(s.aVencer)}</span>}
                <span style={{ color: corDif }}>
                  {Math.abs(dif) < 0.01 ? 'Igual à média' : `${dif > 0 ? '+' : '−'}${fmtBRL(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'} da média`}
                </span>
              </p>
              {s.cobriuDe.length > 0 && (
                <p className="text-[11px] font-semibold mt-0.5" style={{ color: 'var(--color-blue-800)' }}>
                  ↪ Inclui {fmtBRL(s.cobriu)} que pagou por {s.cobriuDe.length === 1 ? s.cobriuDe[0].nome : s.cobriuDe.map(c => `${c.nome} (${fmtBRL(c.valor)})`).join(', ')}
                </p>
              )}
              {s.deve.length > 0 && (
                <p className="text-[11px] font-bold mt-0.5" style={{ color: 'var(--color-orange-700)' }}>
                  Deve {s.deve.map(c => `${fmtBRL(c.valor)} a ${c.nome}`).join(' e ')}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {!empatado && (
        <p className="text-[10.5px] text-muted-foreground mt-3">
          A diferença compara com a divisão em partes iguais. Se o combinado for outro (ex.: participação diferente no lote), ela é esperada.
        </p>
      )}
      {r.semDivisao > 0 && (
        <p className="text-[10.5px] text-muted-foreground mt-2">
          {fmtBRL(r.semDivisao)} em despesas sem divisão entre sócios (lançadas antes ou sem sócios marcados).
        </p>
      )}
    </div>
  );
}
