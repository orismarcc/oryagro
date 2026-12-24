/**
 * ParcelarSheet — "Parcelar" uma compra já lançada (1 despesa ou todos os
 * itens da mesma nota): total com juros, nº de parcelas, 1º vencimento.
 * O valor da despesa vira o total das parcelas; a parte de cada sócio passa a
 * vencer junto com cada parcela. "Voltar para à vista" desfaz.
 */
import React, { useState } from 'react';
import { useVoltar } from '../../hooks/useVoltar';
import { createPortal } from 'react-dom';
import { X, Loader2, Check, Undo2 } from 'lucide-react';
import { parcelarCompra, desfazerParcelamentoCompra } from '../../hooks/useParcelamento';
import { hojeLocalISO } from '../../hooks/useAtividades';
import { resumoParcelamento, lerParcelamento, proximoMes } from '../../lib/parcelamento';
import { useToast } from '../../context/ToastContext';
import CamposParcelamento from './CamposParcelamento';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ParcelarSheet({ despesas = [], parcelasPorDespesa = {}, temSocios = false, cor = 'var(--color-accent-700)', onClose, onSaved }) {
  const toast = useToast();
  useVoltar(true, onClose);
  const resumo = resumoParcelamento(despesas, parcelasPorDespesa);
  const aVista = Math.round(despesas.reduce((s, d) => s + Number(d.valor_a_vista ?? d.valor ?? 0), 0) * 100) / 100;
  const [form, setForm] = useState(() => ({
    total: String(resumo?.total ?? aVista).replace('.', ','),
    n: String(resumo?.n ?? 12),
    primeiro: resumo?.parcelas?.[0]?.vencimento || proximoMes(hojeLocalISO()),
  }));
  const [salvando, setSalvando] = useState(null);
  const [confirmarVolta, setConfirmarVolta] = useState(false);
  const ok = lerParcelamento({ ...form, total: form.total || String(aVista) }); // vazio = sem juros
  const ids = despesas.map(d => d.id);
  const nome = despesas.length > 1 ? `Compra com ${despesas.length} itens` : (despesas[0]?.produto || despesas[0]?.subcategoria || despesas[0]?.categoria);

  const salvar = async () => {
    if (!ok) return;
    setSalvando('salvar');
    const r = await parcelarCompra({ despesaIds: ids, total: ok.total, n: ok.n, primeiroVencimento: ok.primeiro });
    setSalvando(null);
    if (!r) { toast.error('Não foi possível parcelar. Verifique a conexão.'); return; }
    toast.success(`Parcelado em ${ok.n}x ✓`);
    onSaved?.();
    onClose();
  };

  const voltar = async () => {
    if (!confirmarVolta) { setConfirmarVolta(true); return; }
    setSalvando('voltar');
    const r = await desfazerParcelamentoCompra(ids);
    setSalvando(null);
    if (!r) { toast.error('Não foi possível desfazer. Verifique a conexão.'); return; }
    toast.success('Voltou para à vista.');
    onSaved?.();
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center" style={{ background: 'rgb(0 0 0 / 0.45)' }} onClick={onClose}>
      <div className="bg-background w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          <div className="min-w-0">
            <p className="text-[16px] font-extrabold text-foreground">{resumo ? 'Parcelamento' : 'Parcelar compra'}</p>
            <p className="text-[12px] text-muted-foreground truncate">{nome} · à vista {fmtBRL(aVista)}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-9 h-9 flex items-center justify-center rounded-full text-muted-foreground"><X size={18} /></button>
        </div>

        <div className="px-5">
          <CamposParcelamento value={form} onChange={setForm} aVista={aVista} cor={cor} />

          <p className="text-[11px] text-muted-foreground mt-3 leading-snug">
            O valor da compra passa a ser o total das parcelas (os juros entram no custo).
            {temSocios && ' A parte de cada sócio também fica parcelada: cada pedaço só aparece como pendente quando a parcela vence.'}
            {resumo?.pagas > 0 && ` As ${resumo.pagas} parcela(s) já pagas continuam pagas.`}
          </p>

          <button onClick={salvar} disabled={!ok || !!salvando}
            className="w-full mt-4 py-3.5 rounded-xl text-[14px] font-extrabold text-white flex items-center justify-center gap-2 disabled:opacity-40"
            style={{ background: cor }}>
            {salvando === 'salvar' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {resumo ? 'Salvar parcelamento' : 'Parcelar'}
          </button>

          {resumo && (
            <>
              <button onClick={voltar} disabled={!!salvando}
                className="w-full mt-2 py-2.5 rounded-xl text-[12.5px] font-bold flex items-center justify-center gap-1.5"
                style={{ color: confirmarVolta ? 'var(--color-red-700)' : 'var(--color-neutral-600)' }}>
                {salvando === 'voltar' ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />}
                {confirmarVolta ? `Confirmar: voltar para ${fmtBRL(aVista)} à vista` : 'Voltar para à vista'}
              </button>
              {confirmarVolta && temSocios && (
                <p className="text-[11px] text-center text-muted-foreground">A parte de quem não quitou todas as parcelas volta a ficar pendente inteira.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
