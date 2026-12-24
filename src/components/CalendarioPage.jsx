/**
 * CalendarioPage — a Agenda. Abre no que falta fazer (AgendaLista: semana no
 * topo, atrasado, hoje, próximos 30 dias, já feito) e "Ver o mês" leva ao
 * calendário inteiro (AgendaMes). Mostra só o que foi anotado ou agendado e as
 * parcelas a pagar (para quem administra) e a receber — nada é previsto aqui.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { AnimatePresence } from 'framer-motion';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { loadTodosLotes } from '../hooks/useSupabaseSync';
import { loadColheitas } from '../hooks/useProducaoRegistros';
import { cacheGet, cacheSet } from '../hooks/useOfflineCache';
import { updateParcela } from '../hooks/useCompradores';
import { loadMinhasContasPagar, pagarParcelas } from '../hooks/useParcelamento';
import {
  STATUS, dataDoLancamento, getCategoria, hojeLocalISO, loadAtividadesPorLotes, remarcarLancamento,
} from '../hooks/useAtividades';
import { useConcluirTarefa } from '../hooks/useConcluirTarefa';
import { useAnotar } from '../context/AnotarContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import {
  MESES_LONGOS, agruparPorDia, deIso, estadoDoLancamento, inicioDoMes, rotuloDiaLongo, separarAgenda,
} from '../lib/calendario';
import { agruparContas, nomeConta, rotuloParcela } from '../lib/contasPagar';
import AgendaLista from './agenda/AgendaLista';
import AgendaMes from './agenda/AgendaMes';
import { JanelaItem, JanelaMudarDia } from './agenda/JanelasAgenda';
import Pressable from './movimento/Pressable';
import TelaTransicao from './movimento/TelaTransicao';

const CACHE_LOTES = 'calendario_lotes';
const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/** Parcelas de vendas ainda não recebidas. */
async function loadAReceber() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from('venda_parcelas')
    .select('*, venda:vendas(plantio_id, comprador:compradores(nome))')
    .eq('user_id', user.id)
    .eq('status', 'pendente')
    .order('data_vencimento', { ascending: true });
  return data || [];
}

function eventoTarefa(r, lote, hoje) {
  const agendado = r.status === STATUS.AGENDADO;
  const cat = getCategoria(r.categoria);
  const data = dataDoLancamento(r);
  const qtd = parseFloat(r.quantidade);
  return {
    id: r.id, kind: 'tarefa', data, raw: r,
    estado: estadoDoLancamento({ agendado, data }, hoje),
    titulo: r.etapa || cat.label, sub: lote.nome, emoji: cat.emoji,
    produto: r.produto || '', observacao: r.observacao || '',
    quantidade: Number.isFinite(qtd) ? `${fmtQ(qtd)} ${r.unidade || ''}`.trim() : '',
  };
}

export default function CalendarioPage({ podeDinheiro = false }) {
  const { anotar, versao, avisarMudanca } = useAnotar();
  const toast = useToast();
  const hoje = hojeLocalISO();
  const raiz = useRef(null);

  const [lotes, setLotes] = useState(() => cacheGet(CACHE_LOTES));
  const [tarefas, setTarefas] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [aReceber, setAReceber] = useState([]);
  const [aPagar, setAPagar] = useState([]);
  const [colheitas, setColheitas] = useState([]);

  const [verMes, setVerMes] = useState(false);
  const [mes, setMes] = useState(() => inicioDoMes(deIso(hoje)));
  const [dia, setDia] = useState(null);
  const [aberto, setAberto] = useState(null);     // janela de detalhes
  const [mudando, setMudando] = useState(null);   // janela "Mudar o dia"
  const [ocupado, setOcupado] = useState(null);   // parcela ou mudança de dia sendo gravada
  const [ultimaParcela, setUltimaParcela] = useState(null); // { e, texto } para o Desfazer

  const pedido = useRef(0);
  const carregar = useCallback(() => {
    const vez = ++pedido.current; // só a leitura mais nova vale
    loadTodosLotes(100).catch(() => null).then(async (ls) => { // null = sem sinal: usa o que está guardado
      const usar = ls || cacheGet(CACHE_LOTES) || [];
      const rows = usar.length ? await loadAtividadesPorLotes(usar.map(l => l.id)) : [];
      if (vez !== pedido.current) return;
      setLotes(usar);
      if (ls) cacheSet(CACHE_LOTES, ls);
      if (rows) setTarefas(rows); // falha de leitura: mantém o que já está na tela
      setFalhou(!rows || (!ls && !usar.length));
    });
  }, []);
  useEffect(() => { carregar(); return () => { pedido.current += 1; }; }, [carregar, versao]);

  useEffect(() => {
    let cancel = false;
    const por = (fn, set) => fn().then(v => { if (!cancel) set(v || []); }).catch(() => { /* offline: mantém */ });
    por(loadAReceber, setAReceber);
    por(loadColheitas, setColheitas);
    if (podeDinheiro) por(loadMinhasContasPagar, setAPagar);
    return () => { cancel = true; };
  }, [versao, podeDinheiro]);

  // ── Tudo vira "evento" (tarefa · pagar · receber) ─────────────────────────
  const lotePorId = useMemo(() => Object.fromEntries((lotes || []).map(l => [l.id, l])), [lotes]);
  const eventos = useMemo(() => {
    const evs = (tarefas || [])
      .filter(r => r.status !== 'removida' && lotePorId[r.plantio_id] && CULTURAS[lotePorId[r.plantio_id].cultura_id])
      .map(r => eventoTarefa(r, lotePorId[r.plantio_id], hoje));
    aReceber.forEach(p => evs.push({
      id: `receber-${p.id}`, kind: 'receber', estado: 'financeiro', data: p.data_vencimento, raw: p,
      titulo: `Receber de ${p.venda?.comprador?.nome || 'comprador'}`,
      sub: `Parcela ${p.numero_parcela} · ${fmtBRL(p.valor)}`, valorTexto: fmtBRL(p.valor),
    }));
    if (podeDinheiro) agruparContas(aPagar).forEach(g => evs.push({
      id: `pagar-${g.chave}`, kind: 'pagar', estado: 'pagar', data: g.vencimento, raw: g,
      titulo: nomeConta(g), sub: `A pagar: ${rotuloParcela(g).toLowerCase()} · ${fmtBRL(g.valor)}`,
      valorTexto: `${fmtBRL(g.valor)} · ${rotuloParcela(g).toLowerCase()}`, lote: lotePorId[g.despesa.plantio_id]?.nome || '',
    }));
    return evs.filter(e => e.data);
  }, [tarefas, aReceber, aPagar, podeDinheiro, lotePorId, hoje]);
  const porDia = useMemo(() => agruparPorDia(eventos), [eventos]);
  // Falta fazer = só de lote ativo (como no Início); o mês mostra também os concluídos
  const blocos = useMemo(() => separarAgenda(eventos.filter(e => {
    const st = e.kind === 'tarefa' ? lotePorId[e.raw.plantio_id]?.status : null;
    return e.estado === 'feito' || !st || st === 'ativo';
  }), hoje), [eventos, hoje, lotePorId]);

  // ── Ações ─────────────────────────────────────────────────────────────────
  const trocar = (row) => setTarefas(ts => (ts || []).map(t => (t.id === row.id ? { ...t, ...row } : t)));
  const { concluir, desfazer, concluindo, ultimaFeita } = useConcluirTarefa(trocar);

  const gravarParcela = async (e, pago) => {
    setOcupado(e.id);
    try {
      const ok = e.kind === 'pagar'
        ? await pagarParcelas(e.raw.ids, pago)
        : await updateParcela(e.raw.id, { status: pago ? 'pago' : 'pendente', dataPagamento: pago ? hojeLocalISO() : null });
      if (!ok) { toast.error('Não foi possível gravar. Confira o sinal.'); return; }
      if (e.kind === 'pagar') {
        const daqui = (p) => e.raw.ids.includes(p.id);
        setAPagar(ps => (pago ? ps.filter(p => !daqui(p)) : ps));
      } else setAReceber(ps => (pago ? ps.filter(p => p.id !== e.raw.id) : ps));
      setUltimaParcela(pago ? { e, texto: `${e.kind === 'pagar' ? 'Paga' : 'Recebida'}: ${e.titulo}` } : null);
      avisarMudanca();
    } finally {
      setOcupado(null);
    }
  };
  const resolver = async (e) => {
    if (e.kind === 'tarefa') { setUltimaParcela(null); await concluir(e.raw); } else await gravarParcela(e, true);
    setAberto(null);
  };
  const mudarDia = async (e, data) => {
    setOcupado(e.id);
    try {
      const r = await remarcarLancamento(e.raw, data);
      if (!r) { toast.error('Não foi possível mudar o dia.'); return; }
      trocar({ ...e.raw, ...r });
      setMudando(null);
      toast.success(`Mudou para ${rotuloDiaLongo(data).toLowerCase()}`);
      avisarMudanca();
    } finally {
      setOcupado(null);
    }
  };
  const abrirMudarDia = (e) => { setAberto(null); setMudando(e); };
  const editar = (e) => { setAberto(null); anotar({ editar: e.raw }); };
  const marcar = (d) => anotar({ data: d, agendado: d >= hoje });
  const irParaMes = (v) => {
    setVerMes(v);
    setMes(inicioDoMes(deIso(hoje)));
    setDia(null);
    raiz.current?.closest('main')?.scrollTo(0, 0);
  };

  useVoltar(verMes, () => irParaMes(false), { tipo: 'secao' });

  const barra = ultimaParcela
    ? { texto: ultimaParcela.texto, fazer: () => gravarParcela(ultimaParcela.e, false) }
    : ultimaFeita ? { texto: `Feito: ${ultimaFeita.etapa}`, fazer: desfazer } : null;
  const emAndamento = ocupado || concluindo;
  const mesNome = MESES_LONGOS[deIso(hoje).getMonth()].toLowerCase();

  let corpo;
  if (falhou && !tarefas) {
    corpo = (
      <div className="page-body pt-10 text-center">
        <p className="text-[14px] text-muted-foreground mb-3">Não consegui carregar. Confira o sinal.</p>
        <Pressable tamanho="grande" onClick={carregar} className="card px-6 text-[14px] font-bold text-accent-700">Tentar de novo</Pressable>
      </div>
    );
  } else if (!tarefas) {
    corpo = (
      <div className="page-body pt-4 flex flex-col gap-3" role="status" aria-label="Carregando">
        {[78, 150, 70].map(h => <div key={h} className="card animate-pulse" style={{ height: h }} />)}
      </div>
    );
  } else if (!lotes?.length && !eventos.length) {
    corpo = (
      <div className="page-body pt-14 text-center">
        <CalendarDays size={34} className="mx-auto mb-3 text-accent-700" aria-hidden="true" />
        <p className="text-[15px] font-bold text-foreground">Nenhum lote ainda</p>
        <p className="text-[13px] text-muted-foreground mt-1">Crie um lote no Início para marcar tarefas aqui.</p>
      </div>
    );
  } else if (verMes) {
    corpo = (
      <AgendaMes mes={mes} onMudarMes={(m) => { setMes(m); setDia(null); }} dia={dia} onDia={setDia} hoje={hoje} porDia={porDia}
        colheitas={colheitas} lotePorId={lotePorId} onAbrir={setAberto} onMarcar={marcar}
        temDinheiro={[aReceber.length && 'financeiro', podeDinheiro && aPagar.length && 'pagar'].filter(Boolean)} />
    );
  } else {
    corpo = (
      <AgendaLista key={hoje} hoje={hoje} mesNome={mesNome} porDia={porDia} blocos={blocos} ocupado={emAndamento} desfazer={barra}
        onAbrir={setAberto} onResolver={resolver} onMudarDia={abrirMudarDia} onMarcar={marcar} />
    );
  }

  return (
    <div ref={raiz} className="min-h-screen bg-background">
      <div className="gradient-hero">
        <div className="px-5 max-w-2xl mx-auto flex items-center gap-2 pb-3" style={{ paddingTop: 'var(--hero-pad-top)' }}>
          {verMes && (
            <Pressable onClick={() => irParaMes(false)} aria-label="Voltar para a Agenda"
              className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
              <ArrowLeft size={21} aria-hidden="true" />
            </Pressable>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-white text-[21px] font-bold leading-tight">{verMes ? 'O mês' : 'Agenda'}</h1>
            {!verMes && <p className="text-[13px] text-muted-foreground mt-0.5">{rotuloDiaLongo(hoje)}</p>}
          </div>
          {!verMes && (
            <Pressable tamanho="grande" onClick={() => irParaMes(true)}
              className="card tecla-cartao px-3.5 flex items-center gap-1.5 text-[14px] font-bold text-accent-700 flex-shrink-0">
              <CalendarDays size={18} aria-hidden="true" /> Ver o mês
            </Pressable>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={verMes ? 1 : -1}>
        <TelaTransicao key={verMes ? 'mes' : 'lista'} direcao={verMes ? 1 : -1}>{corpo}</TelaTransicao>
      </AnimatePresence>

      <JanelaItem item={aberto} ocupado={!!emAndamento} onFechar={() => setAberto(null)} onResolver={resolver}
        onMudarDia={abrirMudarDia} onEditar={editar} />
      <JanelaMudarDia item={mudando} hoje={hoje} ocupado={!!ocupado} onFechar={() => setMudando(null)} onMudar={mudarDia} />
    </div>
  );
}
