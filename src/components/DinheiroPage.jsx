/**
 * DinheiroPage — todo o dinheiro num lugar só. Abre num painel com três
 * perguntas já respondidas (PainelDinheiro); cada uma abre a sua seção:
 *  - Quanto gastei?      conta de cada lote, parcelas, tipos de gasto, mês a mês;
 *  - Quem deve a quem?   saldo entre sócios, acertos e quem pagou o quê;
 *  - Quanto vou receber? vendas, compradores e previsão das colheitas;
 *  - Relatórios          PDFs e planilha do contador.
 * O painel mostra sempre tudo; o filtro vale dentro de "Quanto gastei?" e na planilha.
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { ArrowLeft } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { loadDreRawData } from '../hooks/useFinanceiro';
import { loadMaoObraBatch } from '../hooks/useGestao';
import { loadPendencias } from '../hooks/useRateio';
import { loadTodasParcelasPendentes } from '../hooks/useCompradores';
import { loadTodosLotes } from '../hooks/useSupabaseSync';
import { useCurvasProducao } from '../hooks/useCurvasProducao';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import { useAnotar } from '../context/AnotarContext';
import { useToast } from '../context/ToastContext';
import { logDbError } from '../lib/logger';
import { supabase } from '../lib/supabase';
import { compensarPendencias, totalLiquidoPorPessoa } from '../lib/compensacao';
import { FILTRO_VAZIO, chaveProp, contaGeral, contasDosLotes, filtrarDespesas } from '../lib/contaLote';
import { lerMixSalvo } from '../lib/projecaoMix';
import { exportFinanceiroCsv } from '../lib/exportCsv';
import { gerarRelatorioFinanceiroPDF } from '../lib/relatorioFinanceiroPdf';
import { buildDreMap, getCultura, periodFromDate } from './finance/helpers';
import Pressable from './movimento/Pressable';
import TelaTransicao from './movimento/TelaTransicao';
import PainelDinheiro from './dinheiro/PainelDinheiro';
import GasteiSecao from './dinheiro/GasteiSecao';
import SociosPainel from './dinheiro/SociosPainel';
import ReceberSecao from './dinheiro/ReceberSecao';
import RelatoriosSecao from './dinheiro/RelatoriosSecao';
import FiltroDinheiro from './dinheiro/FiltroDinheiro';
import CreditoRuralSheet from './dinheiro/CreditoRuralSheet';
import { previsaoCurta } from './dinheiro/projecoes/previsao';

const SECOES = { gastei: 'Quanto gastei?', socios: 'Quem deve a quem?', receber: 'Quanto vou receber?', relatorios: 'Relatórios' };
const RODAPE = 'calc(env(safe-area-inset-bottom, 0px) + 110px)';
const somaValor = (rows) => rows.reduce((s, r) => s + (Number(r.valor) || 0), 0);

export default function DinheiroPage({ onBack, propriedades = [], onAbrirVendas, onAbrirLote }) {
  const toast = useToast();
  const { versao } = useAnotar();
  const { curves } = useCurvasProducao(); // também enche o cache usado por getRampFactor
  const [secao, setSecao] = useState(null); // null = painel; senão, chave de SECOES
  const [filtro, setFiltro] = useState(FILTRO_VAZIO);
  const [rawData, setRawData] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [socios, setSocios] = useState(null);
  const [extras, setExtras] = useState(null); // { lotes, aReceber }
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [creditoAberto, setCreditoAberto] = useState(false);
  const raiz = useRef(null);
  const pedido = useRef(0);

  const carregar = useCallback(() => {
    const vez = ++pedido.current; // só a leitura mais nova vale
    const valendo = () => vez === pedido.current;
    loadDreRawData()
      .then(async (data) => {
        if (data.erro) throw new Error('leitura incompleta');
        const maoObraMap = await loadMaoObraBatch((data.plantios || []).map(p => p.id)).catch(() => ({}));
        if (valendo()) { setRawData({ ...data, maoObraMap }); setFalhou(false); }
      })
      .catch(err => { logDbError('DinheiroPage.load', err); if (valendo()) setFalhou(true); });
    loadPendencias({ lancar: true })
      .then(rows => {
        if (!valendo()) return;
        const comp = compensarPendencias(rows);
        setSocios({ ...comp, total: totalLiquidoPorPessoa(comp).reduce((s, p) => s + p.total, 0) });
      })
      .catch(() => { if (valendo()) setSocios(s => s || { erro: true }); });
    Promise.all([loadTodosLotes(500), loadTodasParcelasPendentes().then(somaValor).catch(() => null)])
      .then(([lotes, aReceber]) => { if (valendo()) setExtras({ lotes: lotes || [], aReceber }); }) // null = não deu para ler
      .catch(() => { if (valendo()) setExtras(e => e || { lotes: [], aReceber: null }); });
  }, []);

  useEffect(() => { carregar(); return () => { pedido.current += 1; }; }, [carregar, versao]);
  useRealtimeSync('vendas', carregar);
  useRealtimeSync('despesas', carregar);

  const abrir = (s) => {
    if (!s) carregar(); // acerto ou parcela paga lá dentro muda a resposta do painel
    setSecao(s);
    raiz.current?.closest('main')?.scrollTo(0, 0);
  };
  useVoltar(!!secao, () => abrir(null), { tipo: 'secao' });

  // ── Contas ────────────────────────────────────────────────────────────────
  const plantios = useMemo(() => rawData?.plantios || [], [rawData]);
  const mapas = useMemo(() => (rawData ? { ano: buildDreMap(rawData, 'ano'), safra: buildDreMap(rawData, 'safra') } : null), [rawData]);
  const contaCom = (f) => {
    const contas = contasDosLotes({ plantios, dreMap: mapas[f.modo], filtro: f });
    const despesas = filtrarDespesas({ despesas: rawData.despesas, plantios, filtro: f, periodoDe: periodFromDate });
    const semLote = somaValor(despesas.filter(d => !d.plantio_id));
    return { contas, despesas, semLote, geral: contaGeral(contas, semLote) };
  };
  const tudo = mapas ? contaCom(FILTRO_VAZIO) : null;
  const visto = mapas ? contaCom(filtro) : null;

  const lotePorId = useMemo(() => Object.fromEntries(plantios.map(p => [p.id, p])), [plantios]);
  const nomeLote = (id) => lotePorId[id]?.nome || '';
  const rotuloPeriodo = filtro.periodo ? (filtro.modo === 'safra' ? `Safra ${filtro.periodo}` : filtro.periodo) : 'desde o começo';

  const previsao = useMemo(
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `curves` atualiza o cache lido por dentro
    () => (extras ? previsaoCurta({ lotes: extras.lotes, mixSalvo: lerMixSalvo(), anoHoje: new Date().getFullYear() }) : null), [extras, curves, secao]);

  // ── Filtro (um botão só) ──────────────────────────────────────────────────
  const comDados = mapas ? plantios.filter(p => mapas.ano[String(p.id)]) : [];
  const periodos = mapas
    ? [...new Set([...Object.values(mapas[filtro.modo]).flatMap(Object.keys),
      ...rawData.despesas.filter(d => d.data).map(d => String(periodFromDate(d.data, filtro.modo)))])].sort((a, b) => parseInt(b, 10) - parseInt(a, 10))
    : [];
  const nomeProp = (id) => (id === '__sem__' ? 'Sem propriedade' : propriedades.find(p => String(p.id) === id)?.nome || 'Outra propriedade');
  const botaoFiltro = (
    <FiltroDinheiro filtro={filtro} onMudar={setFiltro} periodos={periodos}
      propriedades={[...new Set(comDados.map(chaveProp))].map(v => ({ v, lbl: nomeProp(v) }))}
      culturas={[...new Set(comDados.map(p => p.cultura_id).filter(Boolean))].map(v => {
        const c = getCultura(v);
        return { v, lbl: c?.nome || String(v) };
      })} />
  );

  // ── Relatórios ────────────────────────────────────────────────────────────
  const relatorioPDF = async () => {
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
  const planilha = () => {
    if (!visto) return;
    const lotes = new Set(visto.contas.map(c => String(c.lote.id)));
    const vendas = rawData.vendas.filter(v => v.data && lotes.has(String(v.plantio_id))
      && (!filtro.periodo || String(periodFromDate(v.data, filtro.modo)) === String(filtro.periodo)));
    if (!vendas.length && !visto.despesas.length) { toast.error('Não há vendas nem gastos neste filtro.'); return; }
    exportFinanceiroCsv({
      vendas, despesas: visto.despesas, nomePlantio: nomeLote,
      produtoPlantio: (id) => getCultura(lotePorId[id]?.cultura_id)?.nome || '',
      sufixo: String(filtro.periodo || 'tudo').replace(/[^0-9a-zA-Z]+/g, '-'),
    });
  };

  const semDados = (
    <div className="page-body pt-10 text-center" style={{ paddingBottom: RODAPE }}>
      <p className="text-[14px] text-muted-foreground mb-3">{falhou ? 'Não consegui carregar. Confira o sinal.' : 'Carregando…'}</p>
      {falhou && <Pressable tamanho="grande" onClick={carregar} className="card px-6 text-[14px] font-bold text-accent-700">Tentar de novo</Pressable>}
    </div>
  );

  return (
    <div ref={raiz} className="min-h-screen bg-background">
      <div className="gradient-hero relative overflow-clip">
        <div className="relative z-10 px-5 max-w-2xl mx-auto flex items-center gap-2 pb-3" style={{ paddingTop: 'var(--hero-pad-top)' }}>
          {(secao || onBack) && (
            <Pressable onClick={secao ? () => abrir(null) : onBack} aria-label={secao ? 'Voltar para Dinheiro' : 'Voltar'}
              className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
              <ArrowLeft size={21} aria-hidden="true" />
            </Pressable>
          )}
          <h1 className="text-white text-[21px] font-bold leading-tight">{secao ? SECOES[secao] : 'Dinheiro'}</h1>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={secao ? 1 : -1}>
        <TelaTransicao key={secao || 'painel'} direcao={secao ? 1 : -1}>
          {!secao && (falhou && !rawData ? semDados : (
            <PainelDinheiro geral={tudo?.geral} socios={socios} onAbrir={abrir}
              receber={extras && tudo ? { vendido: tudo.geral.vendido, aReceber: extras.aReceber, previsao } : null} />
          ))}
          {secao === 'gastei' && (visto ? (
            <GasteiSecao {...visto} filtro={filtro} botaoFiltro={botaoFiltro} nomeLote={nomeLote} lotePorId={lotePorId}
              rotuloPeriodo={rotuloPeriodo} versao={versao} onAbrirLote={onAbrirLote} />
          ) : semDados)}
          {secao === 'socios' && (
            <div className="page-body pt-4" style={{ paddingBottom: RODAPE }}><SociosPainel onAbrirLote={onAbrirLote} /></div>
          )}
          {secao === 'receber' && (
            <ReceberSecao vendido={tudo?.geral.vendido || 0} aReceber={extras?.aReceber ?? null} onAbrirVendas={onAbrirVendas} />
          )}
          {secao === 'relatorios' && (
            <RelatoriosSecao gerandoPdf={gerandoPdf} onRelatorio={relatorioPDF} onCredito={() => setCreditoAberto(true)}
              onPlanilha={planilha} botaoFiltro={botaoFiltro} rotuloPeriodo={rotuloPeriodo} />
          )}
        </TelaTransicao>
      </AnimatePresence>

      <CreditoRuralSheet aberto={creditoAberto} onFechar={() => setCreditoAberto(false)} propriedades={propriedades} />
    </div>
  );
}
