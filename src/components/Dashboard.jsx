/**
 * Dashboard.jsx — Início: a central do dia.
 *
 * "Uma tarefa por vez" (Campo vivo, etapa 2 — dez/2026):
 *  1. A próxima tarefa em destaque: Feito (com Desfazer), Pular, Ver todas;
 *  2. Anotar / Agendar;
 *  3. Linhas curtas do que pede atenção: acertos entre sócios, contas a pagar,
 *     estoque abaixo do mínimo e parcelas a receber;
 *  4. Propriedades (toque abre os lotes) e lotes sem propriedade;
 *  5. Últimos registros, recolhidos.
 * Não há previsões do sistema: só o que o produtor anotou ou agendou.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, CalendarClock, Package, ChevronRight, History, Wallet, PencilLine } from 'lucide-react';
import { CULTURAS } from '../data/culturas';
import { loadTodosLotes, loadPropriedades } from '../hooks/useSupabaseSync';
import { loadEstoque } from '../hooks/useGestao';
import {
  loadAtividadesPorLotes, getCategoria, STATUS, dataDoLancamento, hojeLocalISO, concluirLancamento, reabrirLancamento,
} from '../hooks/useAtividades';
import { resolveLifecycle, getFaseColor } from '../lib/lifecycle';
import { supabase } from '../lib/supabase';
import { useAnotar } from '../context/AnotarContext';
import { useToast } from '../context/ToastContext';
import Pressable from './movimento/Pressable';
import ListaEscalonada, { ListaItem } from './movimento/ListaEscalonada';
import TarefaDestaque from './inicio/TarefaDestaque';
import LinhaInicio from './inicio/LinhaInicio';
import Recolher from './inicio/Recolher';
import Logo from './Logo';
import PendenciasCard from './rateio/PendenciasCard';
import ContasPagarCard from './rateio/ContasPagarCard';
import PropriedadeResumoCard from './PropriedadeResumoCard';

const BRAND = 'var(--color-accent-700)';

/** 'YYYY-MM-DD' → 'DD/MM' sem passar por UTC (evita perder um dia). */
function fmtDiaMes(iso) {
  if (!iso) return '—';
  const [, m, d] = String(iso).split('-');
  return d && m ? `${d}/${m}` : String(iso);
}
function somaDias(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQ = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export default function Dashboard({ onAddLote, onSelectLote, onSelectPropriedade, onGoEstoque, onGoAgenda, onGoCompradores, userName }) {
  const toast = useToast();
  const { anotar, versao, avisarMudanca } = useAnotar();

  const [lotes, setLotes]         = useState([]);
  const [todosLotes, setTodosLotes] = useState([]); // inclui concluídos (contagem no cartão da propriedade)
  const [props, setProps]         = useState([]);
  const [estoque, setEstoque]     = useState([]);
  const [atividades, setAtividades] = useState([]);
  const [parcelas, setParcelas]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [concluindo, setConcluindo] = useState(null);
  const [ultimaFeita, setUltimaFeita] = useState(null); // tarefa como era antes do "Feito" (para Desfazer)
  const [verRecentes, setVerRecentes] = useState(false);

  const hoje = hojeLocalISO();
  const limiteSemana = somaDias(hoje, 7);

  const carregar = useCallback(async () => {
    try {
      const [ls, ps, est] = await Promise.all([loadTodosLotes(100), loadPropriedades(), loadEstoque(null)]);
      const ativos = (ls || []).filter(l => !l.status || l.status === 'ativo');
      setLotes(ativos);
      setTodosLotes(ls || []);
      setProps(ps || []);
      setEstoque(est || []);
      const rows = await loadAtividadesPorLotes(ativos.map(l => l.id));
      if (rows) setAtividades(rows);  // falha de leitura: mantém o que já está na tela
    } catch (err) {
      console.error('[Inicio] carregar:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar, versao]);

  // Parcelas a receber vencidas ou nos próximos 7 dias
  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from('venda_parcelas')
          .select('id, valor, data_vencimento')
          .eq('user_id', user.id)
          .eq('status', 'pendente')
          .lte('data_vencimento', limiteSemana)
          .order('data_vencimento', { ascending: true });
        if (!cancel) setParcelas(data || []);
      } catch { /* offline: sem o aviso */ }
    })();
    return () => { cancel = true; };
  }, [limiteSemana, versao]);

  const lotePorId = useMemo(() => Object.fromEntries(lotes.map(l => [l.id, l])), [lotes]);
  const idsProps = new Set(props.map(p => p.id));
  const semPropriedade = lotes.filter(l => !l.propriedade_id || !idsProps.has(l.propriedade_id));

  // Para fazer: agendados até 7 dias à frente (inclui atrasados)
  const paraFazer = useMemo(() => atividades
    .filter(a => a.status === STATUS.AGENDADO && a.data_prevista && a.data_prevista <= limiteSemana && lotePorId[a.plantio_id])
    .sort((a, b) => a.data_prevista.localeCompare(b.data_prevista)), [atividades, limiteSemana, lotePorId]);

  const recentes = useMemo(() => atividades
    .filter(a => a.status === STATUS.REALIZADO && lotePorId[a.plantio_id])
    .sort((a, b) => (dataDoLancamento(b) || '').localeCompare(dataDoLancamento(a) || '')
      || String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, 6), [atividades, lotePorId]);

  const ultimoPorLote = useMemo(() => {
    const m = {};
    atividades.forEach(a => {
      if (a.status !== STATUS.REALIZADO) return;
      const d = dataDoLancamento(a) || '';
      if (!m[a.plantio_id] || d > (dataDoLancamento(m[a.plantio_id]) || '')) m[a.plantio_id] = a;
    });
    return m;
  }, [atividades]);

  const estoqueBaixo = estoque.filter(i => Number(i.quantidade_minima) > 0 && Number(i.quantidade) <= Number(i.quantidade_minima));
  const totalReceber = parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0);

  const trocar = (row) => setAtividades(as => as.map(x => (x.id === row.id ? { ...x, ...row } : x)));

  const concluir = async (a) => {
    setConcluindo(a.id);
    try {
      const r = await concluirLancamento(a, hoje);
      if (!r) { toast.error('Não foi possível marcar como feito.'); return; }
      trocar({ ...a, ...r });     // a próxima tarefa entra na hora, sem esperar a releitura
      setUltimaFeita(a);
      avisarMudanca();
    } finally {
      setConcluindo(null);
    }
  };

  const desfazer = async () => {
    const a = ultimaFeita;
    setConcluindo(a.id);
    try {
      const r = await reabrirLancamento(a); // `a` ainda tem a data prevista original
      if (!r) { toast.error('Não foi possível desfazer.'); return; }
      trocar({ ...a, ...r });
      setUltimaFeita(null);
      avisarMudanca();
    } finally {
      setConcluindo(null);
    }
  };

  const hora = new Date().getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const dataHojeRaw = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
  const dataCurta = new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', '');
  const dataHoje = dataHojeRaw.charAt(0).toUpperCase() + dataHojeRaw.slice(1);
  const n = paraFazer.length;
  const titulo = loading || !lotes.length ? `${saudacao}${userName ? `, ${userName}` : ''}`
    : n === 0 ? 'Tudo em dia' : n === 1 ? '1 tarefa esperando' : `${n} tarefas esperando`;

  return (
    <div className="min-h-screen bg-background">
      {/* ── Cabeçalho ── */}
      <div className="gradient-hero relative overflow-hidden">
        <div className="relative z-10 px-5 pb-16" style={{ paddingTop: 'var(--hero-pad-top)' }}>
          <div className="flex items-center gap-3">
            <Logo size={38} className="flex-shrink-0" style={{ borderRadius: 10 }} />
            <div className="min-w-0">
              <p className="text-white/60 text-[12.5px] font-medium truncate">
                {loading || !lotes.length ? dataHoje : `${saudacao}${userName ? `, ${userName}` : ''} · ${dataCurta}`}
              </p>
              <h1 className="text-white text-[20px] font-bold leading-tight">{titulo}</h1>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-12 relative z-10 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>

        {loading ? (
          <div className="card h-[212px] mb-3 animate-pulse" role="status" aria-label="Carregando" />
        ) : lotes.length === 0 ? (
          <div className="card p-6 mb-3 text-center">
            <p className="text-[30px] mb-1">🌱</p>
            <p className="text-[16px] font-bold text-foreground">Comece cadastrando um lote</p>
            <p className="text-[13px] text-muted-foreground mt-1 mb-4">Cada plantio é um lote. Depois é só anotar o que fizer nele.</p>
            <Pressable tecla tamanho="grande" onClick={onAddLote} className="px-6 rounded-2xl text-[14px] font-bold text-white" style={{ background: BRAND }}>
              <Plus size={16} className="inline mr-1" /> Novo lote
            </Pressable>
          </div>
        ) : (
          <TarefaDestaque tarefas={paraFazer} lotePorId={lotePorId} hoje={hoje} concluindo={concluindo}
            onFeito={concluir} onEditar={(a) => anotar({ editar: a })} onAgenda={onGoAgenda}
            onAgendar={() => anotar({ agendado: true })} ultimaFeita={ultimaFeita} onDesfazer={desfazer} />
        )}

        {/* ── Anotar / Agendar ── */}
        <div className="grid grid-cols-2 gap-2.5 mb-6">
          <Pressable tamanho="grande" onClick={() => anotar()}
            className="card flex items-center justify-center gap-2 text-[14px] font-bold" style={{ color: BRAND }}>
            <PencilLine size={18} /> Anotar o que fiz
          </Pressable>
          <Pressable tamanho="grande" onClick={() => anotar({ agendado: true })}
            className="card flex items-center justify-center gap-2 text-[14px] font-bold" style={{ color: BRAND }}>
            <CalendarClock size={18} /> Agendar
          </Pressable>
        </div>

        {/* ── O que pede atenção (cada linha some quando não há nada) ── */}
        <PendenciasCard lotePorId={lotePorId} versao={versao} />
        <ContasPagarCard lotePorId={lotePorId} versao={versao} />

        {!loading && (
          <ListaEscalonada>
            {estoqueBaixo.length > 0 && (
              <ListaItem indice={0} className="mb-2.5">
                <LinhaInicio Icon={Package} tom="amber" className="card" onClick={onGoEstoque}
                  titulo={estoqueBaixo.length === 1 ? '1 produto acabando' : `${estoqueBaixo.length} produtos acabando`}
                  sub={estoqueBaixo.slice(0, 3).map(i => `${i.nome} (${fmtQ(i.quantidade)} ${i.unidade})`).join(' · ')} />
              </ListaItem>
            )}
            {parcelas.length > 0 && (
              <ListaItem indice={1} className="mb-2.5">
                <LinhaInicio Icon={Wallet} tom="blue" className="card" onClick={onGoCompradores}
                  titulo={`${fmtBRL(totalReceber)} a receber`}
                  sub={`${parcelas.length} ${parcelas.length === 1 ? 'parcela' : 'parcelas'}, vencidas ou nos próximos 7 dias`} />
              </ListaItem>
            )}

            {/* ── Propriedades (toque abre a propriedade com os lotes dela) ── */}
            {props.length > 0 && (
              <ListaItem indice={2} className="mt-5 mb-5">
                <TituloSecao acao="Novo lote" onAcao={onAddLote}>{props.length === 1 ? 'Sua propriedade' : 'Suas propriedades'}</TituloSecao>
                <div className="grid gap-2.5">
                  {props.map(p => (
                    <PropriedadeResumoCard key={p.id} propriedade={p}
                      lotes={todosLotes.filter(l => l.propriedade_id === p.id)}
                      onClick={() => onSelectPropriedade?.(p)} />
                  ))}
                </div>
              </ListaItem>
            )}

            {/* Lotes que não estão em nenhuma propriedade continuam aqui */}
            {semPropriedade.length > 0 && (
              <ListaItem indice={3} className="mb-5">
                <TituloSecao acao={props.length ? null : 'Novo lote'} onAcao={onAddLote}>{props.length ? 'Lotes sem propriedade' : 'Seus lotes'}</TituloSecao>
                <div className="card overflow-hidden">
                  {semPropriedade.map((l, i) => (
                    <LoteLinha key={l.id} lote={l} ultimo={ultimoPorLote[l.id]} ultima={i === semPropriedade.length - 1}
                      prop={null} onClick={() => onSelectLote(l)} />
                  ))}
                </div>
              </ListaItem>
            )}

            {/* ── Últimos registros ── */}
            {recentes.length > 0 && (
              <ListaItem indice={4} className="card overflow-hidden">
                <LinhaInicio Icon={History} titulo="Últimos registros" sub={`${fmtDiaMes(dataDoLancamento(recentes[0]))} · ${recentes[0].etapa}`}
                  aberto={verRecentes} onClick={() => setVerRecentes(v => !v)} />
                <Recolher aberto={verRecentes}>
                  {recentes.map(a => {
                    const l = lotePorId[a.plantio_id];
                    return (
                      <button key={a.id} onClick={() => anotar({ editar: a })}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left border-t border-border-button-default">
                        <span className="text-[17px] flex-shrink-0">{getCategoria(a.categoria).emoji}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-semibold text-foreground truncate">{a.etapa}</p>
                          <p className="text-[11.5px] text-muted-foreground truncate">
                            {CULTURAS[l.cultura_id]?.emoji} {l.nome}
                            {a.quantidade != null ? ` · ${fmtQ(a.quantidade)} ${a.unidade || ''}` : ''}
                          </p>
                        </div>
                        <span className="text-[11.5px] font-bold text-muted-foreground flex-shrink-0">{fmtDiaMes(dataDoLancamento(a))}</span>
                      </button>
                    );
                  })}
                </Recolher>
              </ListaItem>
            )}
          </ListaEscalonada>
        )}
      </div>
    </div>
  );
}

// ── Peças ────────────────────────────────────────────────────────────────────

function TituloSecao({ children, acao, onAcao }) {
  return (
    <div className="flex items-center justify-between px-1">
      <h2 className="text-[15px] font-bold text-foreground py-2">{children}</h2>
      {acao && (
        <button type="button" onClick={onAcao} className="h-11 px-2 -mr-2 flex items-center gap-1 text-[13px] font-bold" style={{ color: BRAND }}>
          <Plus size={15} aria-hidden="true" /> {acao}
        </button>
      )}
    </div>
  );
}

function LoteLinha({ lote, ultimo, ultima, prop, onClick }) {
  const c = CULTURAS[lote.cultura_id];
  if (!c) return null;
  let lc = null;
  try { lc = resolveLifecycle(lote, c); } catch { /* data inválida */ }
  const fase = lc?.faseAtual;
  const faseCor = fase ? getFaseColor(lc.faseIndex) : null;
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-black/[0.02]"
      style={{ borderBottom: ultima ? 'none' : '1px solid var(--color-neutral-200)', borderLeft: `3px solid ${c.cor}` }}>
      <span className="text-[22px] flex-shrink-0">{c.emoji}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[13.5px] font-bold text-foreground truncate">{lote.nome}</p>
        <p className="text-[11px] text-muted-foreground truncate">
          {lc && !lc.dataInvalida ? `Dia ${lc.diasDecorridos}` : ''}
          {fase ? <span style={{ color: faseCor?.text || faseCor }}> · {typeof fase === 'string' ? fase : fase.nome || ''}</span> : null}
          {lc?.prontoParaColheita ? ' · 🌾 em colheita' : ''}
          {prop ? ` · ${prop}` : ''}
        </p>
        <p className="text-[10.5px] text-muted-foreground/90 truncate mt-0.5">
          {ultimo ? `Último: ${ultimo.etapa} · ${fmtDiaMes(dataDoLancamento(ultimo))}` : 'Nenhum registro ainda'}
        </p>
      </div>
      <ChevronRight size={16} className="text-muted-foreground flex-shrink-0" />
    </button>
  );
}
