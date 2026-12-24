/**
 * AcertosCard — histórico dos acertos entre sócios (compensação) em
 * Dinheiro → Quem deve a quem?. "Desfazer" devolve as partes a pendente (RPC
 * `desfazer_acerto`). Some quando não há acerto.
 */
import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Loader2, Undo2 } from 'lucide-react';
import { loadAcertos, desfazerAcerto } from '../../hooks/useRateio';
import { useFarm } from '../../context/FarmContext';
import { useToast } from '../../context/ToastContext';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso) => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${y}` : '—'; };

export default function AcertosCard({ versao, onMudou }) {
  const toast = useToast();
  const { isGlobalAdmin: podeAcertar } = useFarm(); // o banco confere de novo (gatilho rateio_so_admin)
  const [acertos, setAcertos] = useState([]);
  const [desfazendo, setDesfazendo] = useState(null);
  const [confirmar, setConfirmar] = useState(null);

  useEffect(() => {
    let cancel = false;
    loadAcertos(15).then(a => { if (!cancel) setAcertos(a); }).catch(() => { /* offline */ });
    return () => { cancel = true; };
  }, [versao]);

  if (!acertos.length) return null;

  const desfazer = async (a) => {
    if (confirmar !== a.id) { setConfirmar(a.id); return; }
    setConfirmar(null);
    setDesfazendo(a.id);
    const ok = await desfazerAcerto(a.id);
    setDesfazendo(null);
    if (!ok) { toast.error('Não foi possível desfazer.'); return; }
    setAcertos(as => as.filter(x => x.id !== a.id));
    toast.success('Acerto desfeito — as pendências voltaram.');
    onMudou?.();
  };

  return (
    <div className="card p-4 mb-5">
      <div className="flex items-center gap-2 mb-2">
        <ArrowRightLeft size={16} style={{ color: 'var(--color-accent-700)' }} />
        <p className="text-[13px] font-extrabold text-foreground">Acertos entre sócios</p>
      </div>
      <div className="flex flex-col divide-y" style={{ borderColor: 'var(--color-neutral-100)' }}>
        {acertos.map(a => (
          <div key={a.id} className="flex items-center gap-2 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-[12.5px] font-bold leading-snug">
                {Number(a.valor) > 0
                  ? `${a.devedor_nome} pagou ${fmtBRL(a.valor)} a ${a.credor_nome}`
                  : `${a.devedor_nome} e ${a.credor_nome} — dívidas anuladas`}
              </p>
              <p className="text-[12px] text-muted-foreground leading-snug mt-0.5">
                {fmtData(a.data)} · {a.partes} {a.partes === 1 ? 'parte quitada' : 'partes quitadas'}
                {Number(a.descontado) > 0 ? ` · ${fmtBRL(a.descontado)} descontado` : ''}
              </p>
            </div>
            {podeAcertar && <button onClick={() => desfazer(a)} disabled={desfazendo === a.id}
              className="min-h-11 flex items-center gap-1 px-2.5 rounded-xl text-[12px] font-bold"
              style={{ color: confirmar === a.id ? 'var(--color-red-700)' : 'var(--color-neutral-600)', border: '1px solid var(--color-neutral-200)' }}>
              {desfazendo === a.id ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />}
              {confirmar === a.id ? 'Confirmar' : 'Desfazer'}
            </button>}
          </div>
        ))}
      </div>
    </div>
  );
}
