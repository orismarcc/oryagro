/**
 * DinheiroPage — todo o dinheiro num lugar só (substitui Financeiro + Análise):
 *  - Resumo: DRE por lote (receitas, despesas, margem) + atalho para vendas;
 *  - Projeções: produção em kg e receita em R$ projetadas, colheitas, histórico;
 *  - Sócios: quem deve a quem e quanto cada sócio colocou em cada lote.
 * Relatório financeiro e Crédito rural (PDF) ficam no topo.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, FileText, Loader2, Landmark, BarChart2, TrendingUp, Users, ChevronRight, HandCoins } from 'lucide-react';
import { loadDreRawData } from '../hooks/useFinanceiro';
import { loadMaoObraBatch } from '../hooks/useGestao';
import { logDbError } from '../lib/logger';
import { supabase } from '../lib/supabase';
import { gerarRelatorioFinanceiroPDF } from '../lib/relatorioFinanceiroPdf';
import { useToast } from '../context/ToastContext';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import TabDRE from './finance/TabDRE';
import ProjecoesPainel from './dinheiro/ProjecoesPainel';
import SociosPainel from './dinheiro/SociosPainel';
import CreditoRuralSheet from './dinheiro/CreditoRuralSheet';

const BRAND = 'var(--color-accent-700)';
const ABAS = [
  { v: 'resumo',    lbl: 'Resumo',    Icon: BarChart2 },
  { v: 'projecoes', lbl: 'Projeções', Icon: TrendingUp },
  { v: 'socios',    lbl: 'Sócios',    Icon: Users },
];

export default function DinheiroPage({ onBack, propriedades = [], abaInicial = 'resumo', onAbrirVendas, onAbrirLote }) {
  const toast = useToast();
  const [aba, setAba] = useState(abaInicial);
  const [rawData, setRawData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [creditoAberto, setCreditoAberto] = useState(false);
  const [temVendas, setTemVendas] = useState(false);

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
      logDbError('DinheiroPage.pdf', e);
      toast.error('Não foi possível gerar o relatório.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const fetchData = useCallback(() => {
    loadDreRawData()
      .then(async (data) => {
        const plantioIds = (data.plantios || []).map(p => p.id);
        const maoObraMap = await loadMaoObraBatch(plantioIds).catch(() => ({}));
        setRawData({ ...data, maoObraMap });
        setTemVendas((data.vendas || []).length > 0);
        setLoading(false);
      })
      .catch(err => { logDbError('DinheiroPage.load', err); setLoading(false); });
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Realtime: refaz o resumo quando vendas ou despesas mudam (qualquer aparelho)
  useRealtimeSync('vendas',   fetchData);
  useRealtimeSync('despesas', fetchData);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Topo */}
      <div className="gradient-hero text-white px-5 pb-4" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="flex items-center gap-2">
          {onBack && (
            <button onClick={onBack} className="flex items-center gap-1 text-white/70 hover:text-white transition-colors -ml-1">
              <ChevronLeft size={18} />
              <span className="text-[12px] font-semibold">Voltar</span>
            </button>
          )}
        </div>
        <div className="flex items-end justify-between gap-3 mt-2">
          <h1 className="font-display text-white text-2xl font-extrabold leading-tight">Dinheiro</h1>
          <div className="flex items-center gap-1.5">
            <button onClick={handleRelatorioPDF} disabled={gerandoPdf || loading || !rawData}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-40"
              title="Relatório financeiro consolidado (PDF)">
              {gerandoPdf ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
              Relatório
            </button>
            <button onClick={() => setCreditoAberto(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 transition-colors"
              title="Relatório para crédito rural (PDF)">
              <Landmark size={13} />
              Crédito
            </button>
          </div>
        </div>

        {/* Abas */}
        <div className="flex gap-1 rounded-xl p-1 mt-4" style={{ background: 'rgba(0,0,0,0.16)' }}>
          {ABAS.map(({ v, lbl, Icon }) => (
            <button key={v} onClick={() => setAba(v)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-bold transition-colors"
              style={aba === v ? { background: 'rgba(255,255,255,0.95)', color: BRAND } : { color: 'rgba(255,255,255,0.75)' }}>
              <Icon size={13} /> {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo */}
      <div className="flex-1">
        {aba === 'resumo' && (
          <>
            {temVendas && onAbrirVendas && (
              <div className="page-body pt-4">
                <button onClick={onAbrirVendas} className="card w-full flex items-center gap-3 px-4 py-3 text-left">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'var(--color-accent-50)' }}>
                    <HandCoins size={17} style={{ color: BRAND }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-bold text-foreground">Compradores e vendas</p>
                    <p className="text-[11px] text-muted-foreground">Vendas e parcelas a receber</p>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              </div>
            )}
            <TabDRE rawData={rawData} loading={loading} propriedades={propriedades} />
          </>
        )}
        {aba === 'projecoes' && (
          <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
            <ProjecoesPainel />
          </div>
        )}
        {aba === 'socios' && (
          <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
            <SociosPainel onAbrirLote={onAbrirLote} />
          </div>
        )}
      </div>

      <CreditoRuralSheet aberto={creditoAberto} onFechar={() => setCreditoAberto(false)} propriedades={propriedades} />
    </div>
  );
}
