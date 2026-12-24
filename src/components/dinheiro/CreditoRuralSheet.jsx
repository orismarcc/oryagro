/**
 * CreditoRuralSheet — formulário do "Relatório para Crédito Rural" (PDF para
 * PRONAF, BB, Sicredi…). Carrega lotes e ciclos concluídos ao abrir.
 */
import React, { useEffect, useState } from 'react';
import { useVoltar } from '../../hooks/useVoltar';
import { motion, AnimatePresence } from 'framer-motion';
import { FileDown, X, Loader2 } from 'lucide-react';
import { gerarPdfCreditoAgricola } from '../../lib/pdfCreditoAgricola';
import { loadTodosLotes } from '../../hooks/useSupabaseSync';
import { loadCiclosHistorico } from '../../hooks/useGestao';
import { logDbError } from '../../lib/logger';
import { useToast } from '../../context/ToastContext';

const UFS = ['MT', 'PA', 'GO', 'MS', 'TO', 'AM', 'RO', 'AC', 'AP', 'RR', 'MA', 'PI', 'CE', 'RN', 'PB', 'PE', 'AL', 'SE', 'BA', 'MG', 'ES', 'RJ', 'SP', 'PR', 'SC', 'RS', 'DF'];
const CAMPOS = [
  { key: 'nome', label: 'Nome completo', placeholder: 'João da Silva', required: true },
  { key: 'cpf', label: 'CPF', placeholder: '000.000.000-00', required: true },
  { key: 'telefone', label: 'Telefone', placeholder: '(66) 99999-9999' },
  { key: 'municipio', label: 'Município', placeholder: 'Confresa' },
];

export default function CreditoRuralSheet({ aberto, onFechar, propriedades = [] }) {
  const toast = useToast();
  useVoltar(aberto, onFechar);
  const [form, setForm] = useState({ nome: '', cpf: '', telefone: '', municipio: '', estado: 'MT' });
  const [dados, setDados] = useState(null); // { lotes, ciclos }
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    if (!aberto || dados) return;
    let cancel = false;
    Promise.all([loadTodosLotes(500), loadCiclosHistorico()])
      .then(([lotes, ciclos]) => { if (!cancel) setDados({ lotes: lotes || [], ciclos: ciclos || [] }); })
      .catch(err => { logDbError('CreditoRuralSheet.load', err); if (!cancel) setDados({ lotes: [], ciclos: [] }); });
    return () => { cancel = true; };
  }, [aberto, dados]);

  const gerar = () => {
    setGerando(true);
    try {
      gerarPdfCreditoAgricola({ produtor: form, ciclos: dados.ciclos, lotes: dados.lotes, propriedades });
      onFechar();
    } catch (e) {
      logDbError('gerarCreditoPDF', e);
      toast.error('Não foi possível gerar o PDF.');
    } finally {
      setGerando(false);
    }
  };

  return (
    <AnimatePresence>
      {aberto && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/50" onClick={onFechar} />
          <motion.div
            className="relative bg-background rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[92svh] flex flex-col overflow-hidden shadow-2xl"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 22, stiffness: 280 }}
          >
            <div className="px-6 pt-6 pb-4 border-b border-border flex-shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-bold text-foreground">Relatório para Crédito Rural</h2>
                  <p className="text-[12px] text-muted-foreground mt-0.5">PDF para financeiras (PRONAF, BB, Sicredi etc.)</p>
                </div>
                <button onClick={onFechar} className="p-2 rounded-xl hover:bg-muted" aria-label="Fechar"><X size={16} /></button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-3">
              {!dados ? (
                <div className="flex justify-center py-8"><Loader2 size={22} className="animate-spin text-muted-foreground" /></div>
              ) : (
                <>
                  <p className="text-[12px] text-muted-foreground bg-accent-50 rounded-xl px-3 py-2 border border-accent-200">
                    📋 O PDF incluirá: identificação do produtor, propriedades cadastradas, histórico de {dados.ciclos.length} ciclo(s) concluído(s), análise de capacidade de pagamento e declaração assinável.
                  </p>
                  {CAMPOS.map(({ key, label, placeholder, required }) => (
                    <div key={key}>
                      <label className="text-[12px] font-bold uppercase tracking-wide text-muted-foreground">{label}{required && ' *'}</label>
                      <input type="text" value={form[key]} placeholder={placeholder}
                        onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                        className="w-full mt-1 rounded-xl border border-input px-3 py-2 text-[13px] bg-background outline-none focus:ring-2 focus:ring-ring" />
                    </div>
                  ))}
                  <div>
                    <label className="text-[12px] font-bold uppercase tracking-wide text-muted-foreground">Estado</label>
                    <select value={form.estado} onChange={e => setForm(f => ({ ...f, estado: e.target.value }))}
                      className="w-full mt-1 rounded-xl border border-input px-3 py-2 text-[13px] bg-background outline-none">
                      {UFS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  {dados.ciclos.length === 0 && (
                    <div className="rounded-xl bg-yellow-50 border border-yellow-200 px-3 py-2.5 text-[12px] text-yellow-800">
                      ⚠️ Você ainda não possui ciclos concluídos. O PDF terá menos informações financeiras, mas ainda é válido para apresentação inicial.
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-border flex gap-3 flex-shrink-0" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
              <button onClick={onFechar} className="flex-1 py-2.5 rounded-xl border border-input text-[13px] font-medium text-muted-foreground">
                Cancelar
              </button>
              <button onClick={gerar} disabled={!dados || gerando || !form.nome || !form.cpf}
                className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ background: 'var(--color-accent-700)' }}>
                <FileDown size={14} />
                {gerando ? 'Gerando PDF…' : 'Gerar PDF'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
