import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, BarChart2, FileText, Loader2 } from 'lucide-react';
import { loadDreRawData } from '../hooks/useFinanceiro';
import { loadMaoObraBatch } from '../hooks/useGestao';
import { logDbError } from '../lib/logger';
import { supabase } from '../lib/supabase';
import { gerarRelatorioFinanceiroPDF } from '../lib/relatorioFinanceiroPdf';
import { useToast } from '../context/ToastContext';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import TabDRE from './finance/TabDRE';

/* ─── Componente principal ────────────────────────────────────── */

export default function FinanceiroPage({ onBack, propriedades = [] }) {
  const toast = useToast();
  const [rawData, setRawData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const handleRelatorioPDF = async () => {
    if (!rawData) return;
    setGerandoPdf(true);
    try {
      let produtor = '';
      try {
        const { data: { user } } = await supabase.auth.getUser();
        produtor = user?.user_metadata?.nome || user?.email || '';
      } catch { /* offline */ }
      gerarRelatorioFinanceiroPDF({ rawData, propriedades, produtor });
    } catch (e) {
      logDbError('FinanceiroPage.pdf', e);
      toast.error('Não foi possível gerar o relatório.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const fetchData = useCallback(() => {
    setLoading(true);
    loadDreRawData()
      .then(async (data) => {
        const plantioIds = (data.plantios || []).map(p => p.id);
        const maoObraMap = await loadMaoObraBatch(plantioIds).catch(() => ({}));
        setRawData({ ...data, maoObraMap });
        setLoading(false);
      })
      .catch(err => { logDbError('FinanceiroPage.load', err); setLoading(false); });
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Realtime: re-fetch DRE whenever vendas or despesas change (any device/user)
  useRealtimeSync('vendas',   fetchData);
  useRealtimeSync('despesas', fetchData);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="gradient-hero text-white px-5 pb-4 flex flex-col gap-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        {/* Linha superior — pr-24 reserva espaço para os botões flutuantes (≡ e 🔔) */}
        <div className="flex items-center gap-3 pr-24">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors"
            >
              <ChevronLeft size={18} />
              <span className="text-[12px] font-semibold">Voltar</span>
            </button>
          )}
          <div className="flex items-center gap-2 flex-1">
            <BarChart2 size={18} className="opacity-80" />
            <h1 className="text-[16px] font-bold leading-tight">Financeiro</h1>
            <button
              onClick={handleRelatorioPDF}
              disabled={gerandoPdf || loading || !rawData}
              className="ml-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-40"
              title="Relatório financeiro consolidado (PDF)"
            >
              {gerandoPdf ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
              Relatório
            </button>
          </div>
        </div>
      </div>

      {/* Conteúdo: DRE por lote (Comparativo e Ranking saíram — com poucos lotes não diziam nada) */}
      <div className="flex-1 overflow-y-auto">
        <TabDRE rawData={rawData} loading={loading} propriedades={propriedades} />
      </div>
    </div>
  );
}
