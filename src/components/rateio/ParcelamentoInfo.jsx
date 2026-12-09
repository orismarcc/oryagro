/**
 * ParcelamentoInfo — no card da despesa/compra: "💳 12x de R$ 850 · 3/12
 * pagas · juros R$ 1.200" (toque edita) ou o botão discreto "Parcelar".
 */
import React, { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { resumoParcelamento } from '../../lib/parcelamento';
import ParcelarSheet from './ParcelarSheet';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDia = (iso) => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : '—'; };

export default function ParcelamentoInfo({ despesas = [], parcelasPorDespesa = {}, temSocios, cor, podeEditar = true, onMudou }) {
  const [aberto, setAberto] = useState(false);
  const r = resumoParcelamento(despesas, parcelasPorDespesa);
  if (!r && !podeEditar) return null;

  return (
    <>
      {r ? (
        <button type="button" onClick={() => podeEditar && setAberto(true)}
          className="w-full text-left mt-2 rounded-xl px-3 py-2 flex items-start gap-2"
          style={{ background: 'var(--color-blue-50)', border: '1px solid var(--color-blue-200)' }}>
          <CreditCard size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--color-blue-700)' }} />
          <span className="min-w-0">
            <span className="block text-[12px] font-bold" style={{ color: 'var(--color-blue-800)' }}>
              {r.n}x de {fmtBRL(r.valorParcela)} · {r.pagas}/{r.n} pagas
            </span>
            <span className="block text-[10.5px] text-muted-foreground leading-snug">
              {r.juros > 0 ? `À vista ${fmtBRL(r.aVista)} · juros ${fmtBRL(r.juros)}` : `Total ${fmtBRL(r.total)}`}
              {r.proxima ? ` · próxima ${fmtDia(r.proxima.vencimento)}` : ' · quitado'}
              {podeEditar ? ' · editar' : ''}
            </span>
          </span>
        </button>
      ) : (
        <button type="button" onClick={() => setAberto(true)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 mt-2 text-[11px] font-bold"
          style={{ background: `color-mix(in srgb, ${cor} 7%, transparent)`, color: cor }}>
          <CreditCard size={12} /> Parcelar
        </button>
      )}
      {aberto && (
        <ParcelarSheet despesas={despesas} parcelasPorDespesa={parcelasPorDespesa} temSocios={temSocios} cor={cor}
          onClose={() => setAberto(false)} onSaved={onMudou} />
      )}
    </>
  );
}
