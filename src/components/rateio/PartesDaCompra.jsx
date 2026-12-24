/**
 * PartesDaCompra — quanto cada sócio paga numa compra (1 despesa parcelada ou
 * todos os itens de uma nota), já somando os pedaços. "Quitar" quita só o que
 * já venceu; o resto aparece como "a vencer" (compra parcelada).
 */
import React, { useState } from 'react';
import { Check, Clock, Loader2, CalendarClock } from 'lucide-react';
import { rateioDaNota } from '../../lib/notaCompra';
import { quitarRateio } from '../../hooks/useRateio';
import { hojeLocalISO } from '../../hooks/useAtividades';
import { useFarm } from '../../context/FarmContext';
import { useToast } from '../../context/ToastContext';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PartesDaCompra({ itens = [], rateios = {}, onMudou }) {
  const toast = useToast();
  const { isGlobalAdmin: podeAcertar } = useFarm();
  const [quitando, setQuitando] = useState(null);
  const partes = rateioDaNota(itens, rateios, hojeLocalISO());
  if (!partes.length) return null;
  const falta = partes.reduce((s, p) => s + p.pendente, 0);

  const quitar = async (p) => {
    setQuitando(p.membroId);
    let ok = true;
    for (const id of p.idsPendentes) ok = (await quitarRateio(id, true)) && ok;
    setQuitando(null);
    if (!ok) toast.error('Não foi possível quitar tudo. Tente de novo.');
    else toast.success(`Quitado: ${p.nome} ✓`);
    onMudou?.();
  };

  return (
    <div className="flex flex-col gap-1 mt-2.5">
      {partes.map(p => {
        const quite = p.pendente <= 0 && p.aVencer <= 0;
        const soFuturo = p.pendente <= 0 && p.aVencer > 0;
        return (
          <div key={p.membroId}>
            <div className="flex items-center gap-2 text-[12px]">
              <span className="flex-1 min-w-0 truncate">{p.nome}</span>
              <span className="font-bold tabular-nums">{fmtBRL(p.valor)}</span>
              <button onClick={() => p.pendente > 0 && quitar(p)} disabled={!podeAcertar || p.pendente <= 0 || quitando === p.membroId}
                className="min-w-[84px] flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold"
                style={quite
                  ? { background: 'var(--color-accent-100)', color: 'var(--color-accent-700)' }
                  : soFuturo
                    ? { background: 'var(--color-neutral-100)', color: 'var(--color-neutral-600)' }
                    : { background: 'var(--color-orange-500)', color: '#fff' }}>
                {quitando === p.membroId ? <Loader2 size={11} className="animate-spin" />
                  : quite ? <Check size={11} /> : soFuturo ? <CalendarClock size={11} /> : <Clock size={11} />}
                {quite ? 'Pago' : soFuturo ? 'Em dia' : `${podeAcertar ? 'Quitar' : 'Pendente'} ${fmtBRL(p.pendente)}`}
              </button>
            </div>
            {p.parcelas > 0 && (
              <p className="text-[10.5px] text-muted-foreground -mt-0.5">
                {p.pagas}/{p.parcelas} parcelas quitadas{p.aVencer > 0 ? ` · ${fmtBRL(p.aVencer)} a vencer` : ''}
              </p>
            )}
          </div>
        );
      })}
      {falta > 0 && (
        <p className="text-[10.5px] font-semibold mt-0.5" style={{ color: 'var(--color-orange-700)' }}>
          ⚠ Falta quitar {fmtBRL(falta)}
        </p>
      )}
    </div>
  );
}
