/**
 * CamposParcelamento — total a pagar (com juros), nº de parcelas e 1º
 * vencimento, com a prévia "12x de R$ 850 · juros R$ 1.200". Usado no
 * Anotar → Compra e na folha "Parcelar" (ParcelarSheet).
 * value = { total, n, primeiro } (strings do formulário)
 */
import React from 'react';
import { gerarParcelas, lerParcelamento } from '../../lib/parcelamento';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDia = (iso) => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${String(y).slice(2)}` : '—'; };
const inputCls = 'w-full rounded-xl border px-3 py-2.5 text-[13px] font-semibold focus:outline-none focus:ring-2';
const Lbl = ({ children }) => <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">{children}</label>;

export default function CamposParcelamento({ value, onChange, aVista, cor = 'var(--color-accent-700)' }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const ok = lerParcelamento({ ...value, total: value.total || (Number(aVista) > 0 ? String(aVista) : '') }); // vazio = sem juros
  const parcelas = ok ? gerarParcelas(ok.total, ok.n, ok.primeiro) : [];
  const juros = ok && Number.isFinite(Number(aVista)) ? Math.round((ok.total - Number(aVista)) * 100) / 100 : null;
  const inputStyle = { background: 'var(--color-neutral-100)', borderColor: 'var(--color-neutral-200)', '--tw-ring-color': cor };

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <Lbl>Total a pagar, com juros (R$)</Lbl>
          <input type="text" inputMode="decimal" value={value.total} onChange={e => set('total', e.target.value)}
            placeholder={aVista ? String(aVista).replace('.', ',') : '0,00'} className={inputCls} style={inputStyle} />
        </div>
        <div>
          <Lbl>Nº de parcelas</Lbl>
          <input type="number" min="1" max="120" inputMode="numeric" value={value.n} onChange={e => set('n', e.target.value)}
            className={inputCls} style={inputStyle} />
        </div>
        <div>
          <Lbl>1º vencimento</Lbl>
          <input type="date" value={value.primeiro} onChange={e => set('primeiro', e.target.value)} className={inputCls} style={inputStyle} />
        </div>
      </div>

      {ok && (
        <div className="mt-2.5 rounded-xl px-3 py-2.5" style={{ background: `color-mix(in srgb, ${cor} 7%, transparent)` }}>
          <p className="text-[13px] font-extrabold" style={{ color: cor }}>
            {ok.n}x de {fmtBRL(parcelas[0]?.valor)}{parcelas.length > 1 && parcelas[0].valor !== parcelas[parcelas.length - 1].valor ? '*' : ''}
          </p>
          {juros != null && (
            <p className="text-[11.5px] text-muted-foreground mt-0.5">
              À vista {fmtBRL(aVista)} · {juros > 0
                ? <>juros <b style={{ color: 'var(--color-orange-700)' }}>{fmtBRL(juros)}</b> ({Math.round((juros / Number(aVista)) * 1000) / 10}%)</>
                : juros < 0 ? `desconto ${fmtBRL(-juros)}` : 'sem juros'}
            </p>
          )}
          <p className="text-[11px] text-muted-foreground mt-1">
            {parcelas.length <= 4
              ? parcelas.map(p => `${p.numero_parcela}ª ${fmtDia(p.data_vencimento)}`).join(' · ')
              : `1ª ${fmtDia(parcelas[0].data_vencimento)} · última ${fmtDia(parcelas[parcelas.length - 1].data_vencimento)}`}
            {parcelas.length > 1 && parcelas[0].valor !== parcelas[parcelas.length - 1].valor ? ' · *centavos na 1ª' : ''}
          </p>
        </div>
      )}
    </div>
  );
}
