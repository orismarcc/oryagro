import React, { useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useVoltar } from '../hooks/useVoltar';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Cloud, CheckCircle2, AlertTriangle, BookOpen, ChevronRight, ChevronDown, Loader2, MoreHorizontal, Pencil,
} from 'lucide-react';
import { useAnotar } from '../context/AnotarContext';
import { resumoCaminho } from '../lib/caminhoLote';
import Pressable from './movimento/Pressable';
import TelaTransicao from './movimento/TelaTransicao';
import CaminhoPlanta from './lote/CaminhoPlanta';
import PainelLote from './lote/PainelLote';
import MenuLote from './lote/MenuLote';
import RecomendacaoDrawer from './lote/RecomendacaoDrawer';
import EditarLoteDrawer from './lote/EditarLoteDrawer';
import TabRegistros from './lote/TabRegistros';
import CurvaProducaoChart from './CurvaProducaoChart';
import { useCurvasProducao } from '../hooks/useCurvasProducao';
import { useWeather } from '../hooks/useWeather';
import { resolveLifecycle } from '../lib/lifecycle';
import {
  loadVendas,
  updateLoteStatus,
  arquivarCicloLote,
  iniciarProximaSafra,
  loadMaoObraRegistros,
} from '../hooks/useGestao';
import { ehPerene } from '../lib/safra';
import { loadDespesasByLote } from '../hooks/useDespesas';
import { registrarPlantio, deleteLoteCompleto } from '../hooks/useSupabaseSync';
import { textoEspacamento } from '../hooks/useSimulador';
import { can, FARM_ACTIONS } from '../lib/permissions';
import { formatDatePtBR, fmtNumber, today } from './lote/shared';
import TabProducao from './lote/TabProducao';
import IrrigacaoPanel from './IrrigacaoPanel';
import TalhaoMapPreview from './TalhaoMapPreview';
import CroquiGenerator from './CroquiGenerator';
import { geojsonToPoints } from '../lib/geo';
import IrrigacaoKitForm from './IrrigacaoKitForm';
import TabDespesas from './lote/TabDespesas';
import TabReceitas from './lote/TabReceitas';
import MembrosLoteCard from './rateio/MembrosLoteCard';
import IconeCultura from './IconeCultura';

// ─── WeatherWidget ──────────────────────────────────────────────────────────

function WeatherWidget({ cidade, estado }) {
  const { data, loading, location, alert } = useWeather({ cidade, estado });

  if (loading) {
    return (
      <div
        className="mt-3 h-16 rounded-2xl animate-pulse"
        style={{ background: 'var(--color-neutral-200)' }}
      />
    );
  }
  if (!data) return null;

  return (
    <div className="mt-3">
      {/* Location label */}
      {location && (
        <p className="text-[12px] font-semibold text-neutral-500 mb-1.5 flex items-center gap-1">
          <Cloud size={12} />
          {location}
        </p>
      )}

      {/* Alert badge */}
      {alert && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl mb-2 text-[12px] font-semibold"
          style={{ background: 'var(--color-amber-50)', border: '1px solid var(--color-amber-200)', color: 'var(--color-amber-700)' }}
        >
          <AlertTriangle size={12} />
          <span>{alert.msg}</span>
        </div>
      )}

      {/* 5-day strip */}
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        style={{ scrollbarWidth: 'none' }}
      >
        {data.map((day) => (
          <div
            key={day.date}
            className="flex-shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2"
            style={{
              minWidth: 56,
              background: 'var(--color-card)',
              border: '1px solid var(--color-neutral-200)',
            }}
          >
            <span className="text-[12px] font-semibold text-neutral-500 leading-none">
              {day.dayName}
            </span>
            <span className="text-lg leading-none">{day.emoji}</span>
            <span className="text-[13px] font-bold text-neutral-900 leading-none">
              {day.max}°
            </span>
            <span className="text-[12px] text-neutral-500 leading-none">{day.min}°</span>
            {parseFloat(day.rain) > 0 && (
              <span className="text-[9px] text-blue-700 leading-none">💧</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Finanças: despesas e receitas do lote, lado a lado ─────────────────────

function TabFinancas({ lote, cultura, cor, canDelete }) {
  const [sub, setSub] = useState('despesas');
  return (
    <div>
      <div className="px-4 pt-4">
        <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'var(--color-neutral-200)' }}>
          {[['despesas', '💸 Despesas'], ['receitas', '💰 Receitas']].map(([v, lbl]) => (
            <button key={v} onClick={() => setSub(v)}
              className="flex-1 py-2 rounded-lg text-[12.5px] font-bold transition-all"
              style={sub === v ? { background: '#fff', color: cor, boxShadow: '0 1px 3px rgb(0 0 0 / 0.08)' } : { color: 'var(--color-neutral-500)' }}>
              {lbl}
            </button>
          ))}
        </div>
      </div>
      {sub === 'despesas'
        ? <TabDespesas lote={lote} cor={cor} canDelete={canDelete} />
        : <TabReceitas cultura={cultura} lote={lote} canDelete={canDelete} />}
    </div>
  );
}

function Dado({ lbl, v }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{lbl}</p>
      <p className="font-semibold text-foreground truncate">{v}</p>
    </div>
  );
}

// ─── Main LotePage ──────────────────────────────────────────────────────────

// O lote abre no painel (caminho da planta + quatro botões grandes); cada botão
// abre uma seção com a seta de voltar para o painel.
const SECOES = { registros: 'O que fiz', colheita: 'Colheita', financas: 'Dinheiro', lote: 'O lote' };

export default function LotePage({ lote, cultura, onBack, userRole = null, propriedade = null, onRepetido = null, onAbrirGuia = null, onLoteAtualizado = null }) {
  const canDelete = can(userRole, FARM_ACTIONS.DELETE_ANY);
  const toast = useToast();
  const [tab, setTab] = useState(null); // null = painel; senão, chave de SECOES
  const [menu, setMenu] = useState(false);
  const raiz = useRef(null);
  const { avisarMudanca } = useAnotar();
  const [concluindo, setConcluindo] = useState(false);
  const [showKitForm, setShowKitForm] = useState(false);
  const [showCroqui, setShowCroqui] = useState(false);
  const [maisDetalhes, setMaisDetalhes] = useState(false); // mapa, irrigação e curva
  const [showRec, setShowRec] = useState(false);       // recomendação técnica
  const [showEditar, setShowEditar] = useState(false); // editar dados do lote
  const [registrosKey, setRegistrosKey] = useState(0); // recarrega a lista após agendar
  const podeEditar = can(userRole, FARM_ACTIONS.EDIT_LOT);
  // sistema de irrigação instalado neste lote (cópia local p/ refletir após salvar)
  const [kitIrrigacao, setKitIrrigacao] = useState({
    irrigacao_tipo: lote.irrigacao_tipo,
    irrigacao_taxa_mm_h: lote.irrigacao_taxa_mm_h,
    irrigacao_vazao_emissor_lh: lote.irrigacao_vazao_emissor_lh,
    irrigacao_area_emissor_m2: lote.irrigacao_area_emissor_m2,
    irrigacao_eficiencia: lote.irrigacao_eficiencia,
  });
  const [concluido, setConcluido] = useState(lote.status === 'concluido');
  const [repetindo, setRepetindo] = useState(false);
  // Perene: a safra é um dado do próprio lote; muda ao concluir a safra.
  const perene = ehPerene(lote);
  const [safra, setSafra] = useState({ numero: Number(lote.safra_numero) || 1, inicio: lote.safra_inicio || lote.data_plantio });
  const cor = cultura.cor;

  const lc = resolveLifecycle(lote, cultura);
  const caminho = resumoCaminho(lc, { dataPlantio: lote.data_plantio, hoje: today(), concluido });

  const abrir = (secao) => { setTab(secao); raiz.current?.closest('main')?.scrollTo(0, 0); };
  useVoltar(!!tab, () => abrir(null), { tipo: 'secao' });

  const handleExcluir = async () => {
    const ok = await deleteLoteCompleto(lote.id);
    if (!ok) { toast.error('Não foi possível excluir o lote. Tente de novo.'); return; }
    toast.success('Lote excluído.');
    onBack();
  };

  // Curva de produção
  const { curves: curvasProducao, getProductionFactor } = useCurvasProducao();
  const anoRelativo = lote.data_plantio
    ? Math.floor((Date.now() - new Date(lote.data_plantio + 'T12:00:00').getTime()) / (365.25 * 24 * 3600 * 1000))
    : null;
  // Producao plena estimada: usa dados da cultura (campo = kg/ha * area, canteiro = kg/m²)
  const producaoPlena = (() => {
    const area = cultura.tipo === 'campo'
      ? (parseFloat(lote.area_ha) || cultura.area?.padrao || 1)
      : ((parseFloat(lote.comprimento_m) || cultura.canteiro?.comprimento || 1) *
         (parseFloat(lote.largura_m)     || cultura.canteiro?.largura    || 1));
    if (cultura.venda?.producaoKgPorHa)  return Math.round(cultura.venda.producaoKgPorHa * area);
    if (cultura.venda?.producaoKgPorM2)  return Math.round(cultura.venda.producaoKgPorM2 * area);
    if (cultura.venda?.producaoBase)     return cultura.venda.producaoBase;
    return null;
  })();

  // Meta de produção da safra ATUAL: produção plena ajustada pela curva de maturação.
  // Perenes crescem ano a ano (fator < 1 nos primeiros anos); anuais colhem a plena no ciclo.
  const fatorMaturacao = cultura.tipoCultura === 'perene' && anoRelativo != null
    ? getProductionFactor(cultura.id, anoRelativo)
    : 1;
  const producaoEstimadaPeriodo = producaoPlena != null
    ? Math.round(producaoPlena * fatorMaturacao)
    : null;

  const handleConcluir = async () => {
    const pergunta = perene
      ? `Concluir a Safra ${safra.numero}? Os números dela vão para o histórico e o lote continua com a Safra ${safra.numero + 1}.`
      : 'Marcar este lote como concluído? Isso arquivará o ciclo no histórico.';
    if (!window.confirm(pergunta)) return;
    setConcluindo(true);
    try {
      // Load all data needed for the archive summary in parallel
      const [vendas, despesas, maoObraRegistros] = await Promise.all([
        loadVendas(lote.id),
        loadDespesasByLote(lote.id),
        loadMaoObraRegistros(lote.id),
      ]);
      if (vendas.length === 0) {
        const ok = window.confirm(
          perene
            ? 'Este lote não possui receitas registradas. Deseja concluir a safra mesmo assim?'
            : 'Este lote não possui receitas registradas. Deseja concluir mesmo assim?'
        );
        if (!ok) return; // finally will reset setConcluindo
      }
      // A4-12: arquivarCicloLote retorna null em falha; não marcar como concluído
      // se o histórico não foi salvo no Supabase.
      const loteSafra = { ...lote, safra_numero: safra.numero, safra_inicio: safra.inicio };
      const arquivado = await arquivarCicloLote(loteSafra, vendas, despesas, maoObraRegistros);
      if (!arquivado) {
        toast.error('Não foi possível arquivar o ciclo no histórico. O lote NÃO foi marcado como concluído. Tente novamente.');
        return; // finally resets setConcluindo
      }
      if (perene) {
        // Perene não termina: a próxima safra começa no mesmo lote.
        const atual = await iniciarProximaSafra(loteSafra);
        if (!atual) {
          toast.error('A safra foi arquivada, mas não foi possível iniciar a próxima. Tente novamente.');
          return;
        }
        setSafra({ numero: Number(atual.safra_numero) || safra.numero + 1, inicio: atual.safra_inicio });
        toast.success(`Safra ${safra.numero} arquivada. Agora é a Safra ${safra.numero + 1}.`);
        return;
      }
      // updateLoteStatus inside try so any throw is caught.
      // Verifica o retorno: se a atualização falhar no banco, NÃO marca como
      // concluído na UI (evita estado inconsistente UI×DB).
      const atualizado = await updateLoteStatus(lote.id, 'concluido');
      if (!atualizado) {
        toast.error('O ciclo foi arquivado, mas não foi possível marcar o lote como concluído. Tente novamente.');
        return;
      }
      setConcluido(true);
    } catch {
      toast.error('Erro ao concluir lote. O ciclo pode não ter sido arquivado. Tente novamente.');
    } finally {
      // Always reset spinner, whether success, early return, or error
      setConcluindo(false);
    }
  };

  // 📋 Repetir plantio: cria um novo lote copiando os dados do atual + as etapas
  // customizadas do cronograma. Útil para culturas anuais de ciclo curto (alface,
  // coentro) que são replantadas a cada 30–40 dias.
  const handleRepetir = async () => {
    if (!window.confirm(`Criar um novo plantio de ${cultura.nome} copiando área e espaçamento deste lote?`)) return;
    setRepetindo(true);
    try {
      // 1. Cria o novo plantio com data de hoje, copiando os atributos físicos.
      const baseNome = lote.nome.replace(/\s*\(\d+\)\s*$/, '').trim();
      const novo = await registrarPlantio({
        cultura_id:          lote.cultura_id,
        propriedade_id:      lote.propriedade_id ?? null,
        nome:                `${baseNome} (novo)`,
        data_plantio:        today(),
        status:              'ativo',
        area_ha:             lote.area_ha ?? null,
        comprimento_m:       lote.comprimento_m ?? null,
        largura_m:           lote.largura_m ?? null,
        total_plantas:       lote.total_plantas ?? null,
        espacamento_linhas:  lote.espacamento_linhas ?? null,
        espacamento_plantas: lote.espacamento_plantas ?? null,
        espacamento_fileira_dupla: lote.espacamento_fileira_dupla ?? null,
        metodo_propagacao:   lote.metodo_propagacao ?? null,
      });
      if (!novo) { toast.error('Não foi possível criar o novo plantio.'); return; }

      // O cronograma do lote novo começa vazio: tudo é anotado pelo produtor.
      toast.success('Novo plantio criado!');
      if (onRepetido) onRepetido(novo);
      else onBack?.();
    } catch {
      toast.error('Erro ao repetir o plantio. Tente novamente.');
    } finally {
      setRepetindo(false);
    }
  };

  return (
    <div ref={raiz} className="min-h-screen bg-background">

      {/* ── Topo: caminho da planta no painel, compacto dentro de uma seção ── */}
      <div className="gradient-hero relative overflow-clip">
        <div className="relative z-10 px-5 max-w-2xl mx-auto" style={{ paddingTop: 'var(--hero-pad-top-no-btns)' }}>
          <div className="flex items-center gap-2 pb-3">
            <Pressable onClick={tab ? () => abrir(null) : onBack} aria-label={tab ? `Voltar para ${lote.nome}` : 'Voltar'}
              className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
              <ArrowLeft size={21} aria-hidden="true" />
            </Pressable>
            <div className="flex-1 min-w-0">
              <h1 className="text-white text-[19px] font-bold leading-tight truncate">{tab ? SECOES[tab] : lote.nome}</h1>
              <p className="text-white/65 text-[12.5px] truncate">
                {tab ? <><IconeCultura id={cultura.id} /> {lote.nome}</> : [
                  cultura.nome,
                  perene ? `Safra ${safra.numero}` : null,
                  lote.total_plantas > 0 ? `${fmtNumber(lote.total_plantas)} plantas` : null,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            {!tab && concluido && (
              <span className="flex items-center gap-1 text-[12px] font-bold px-3 py-1.5 rounded-full"
                style={{ background: 'var(--color-accent-50)', color: 'var(--color-accent-700)' }}>
                <CheckCircle2 size={13} aria-hidden="true" /> Concluído
              </span>
            )}
            {!tab && (podeEditar || canDelete) && (
              <Pressable onClick={() => setMenu(true)} aria-label="Opções do lote" disabled={concluindo || repetindo}
                className="-mr-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
                {concluindo || repetindo ? <Loader2 size={20} className="animate-spin" /> : <MoreHorizontal size={22} aria-hidden="true" />}
              </Pressable>
            )}
          </div>

          {!tab && caminho && (
            <div className="pb-4">
              <CaminhoPlanta caminho={caminho} cor={cor} culturaId={cultura.id} />
              <div className="flex items-start justify-between gap-4 mt-2">
                <div className="min-w-0">
                  <p className="text-white text-[15.5px] font-bold leading-snug">{caminho.fase}</p>
                  <p className="text-white/65 text-[12.5px]">Dia {lc.diasDecorridos}</p>
                </div>
                {caminho.falta && <p className="text-white/65 text-[12.5px] leading-snug text-right flex-shrink-0 max-w-[92px]">{caminho.falta}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Painel ou seção ─────────────────────────────────────────────── */}
      <AnimatePresence mode="wait" initial={false} custom={tab ? 1 : -1}>
        <TelaTransicao key={`${lote.id}-${tab || 'painel'}`} direcao={tab ? 1 : -1}>
          {!tab && (
            <PainelLote lote={lote} concluido={concluido} onAbrir={abrir} onRecomendacao={() => setShowRec(true)}
              clima={<WeatherWidget cidade={propriedade?.cidade} estado={propriedade?.estado} />} />
          )}
          {tab === 'registros' && (
            <TabRegistros key={registrosKey} lote={lote} cultura={cultura} propriedade={propriedade} cor={cor} canDelete={canDelete} />
          )}
          {tab === 'colheita' && (
            <TabProducao
              lote={lote}
              cultura={cultura}
              producaoEstimadaPeriodo={producaoEstimadaPeriodo}
              producaoPlena={producaoPlena}
              anoRelativo={anoRelativo}
              fatorMaturacao={fatorMaturacao}
            />
          )}
          {tab === 'financas' && (
            <TabFinancas lote={lote} cultura={cultura} cor={cor} canDelete={canDelete} />
          )}
          {tab === 'lote' && (
            <div className="px-4 pt-4 flex flex-col gap-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
              {/* Dados do lote */}
              <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="section-label">Dados do lote</p>
                  {podeEditar && (
                    <button onClick={() => setShowEditar(true)}
                      className="-my-2 -mr-2 flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold"
                      style={{ color: cor }}>
                      <Pencil size={14} /> Editar
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
                  <Dado lbl="Cultura" v={<><IconeCultura id={cultura.id} /> {cultura.nome}</>} />
                  <Dado lbl="Plantio" v={formatDatePtBR(lote.data_plantio)} />
                  <Dado lbl="Área" v={lote.area_ha ? `${fmtNumber(Number(lote.area_ha))} ha` : (lote.comprimento_m && lote.largura_m ? `${lote.comprimento_m}×${lote.largura_m} m` : '—')} />
                  <Dado lbl="Plantas" v={lote.total_plantas ? fmtNumber(lote.total_plantas) : '—'} />
                  <Dado lbl="Espaçamento" v={textoEspacamento(lote.espacamento_linhas, lote.espacamento_plantas, lote.espacamento_fileira_dupla)} />
                  <Dado lbl="Propagação" v={(cultura.metodosPropagacao || []).find(m => m.key === lote.metodo_propagacao)?.label || '—'} />
                  {propriedade?.nome && <Dado lbl="Propriedade" v={propriedade.nome} />}
                </div>
              </div>

              {/* Sócios do lote — dividem as despesas */}
              <MembrosLoteCard loteId={lote.id} cor={cor} podeGerir={can(userRole, FARM_ACTIONS.MANAGE_MEMBERS)} />

              {/* Guia técnico da cultura (consulta) */}
              {onAbrirGuia && (
                <button onClick={() => onAbrirGuia(cultura.id)}
                  className="card p-4 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `color-mix(in srgb, ${cor} 8%, transparent)` }}>
                    <BookOpen size={18} style={{ color: cor }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-bold text-foreground">Guia técnico de {cultura.nome}</p>
                    <p className="text-[11.5px] text-muted-foreground">Doses, épocas e manejo recomendados — só para consulta</p>
                  </div>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              )}

              {/* Mais detalhes — mapa, irrigação e curva ficam recolhidos */}
              <button onClick={() => setMaisDetalhes(v => !v)} aria-expanded={maisDetalhes}
                className="card px-4 py-3 flex items-center gap-3 text-left">
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-bold text-foreground">Mais detalhes</p>
                  <p className="text-[11.5px] text-muted-foreground">Mapa da área, irrigação e curva de produção</p>
                </div>
                <ChevronDown size={18} className={`text-muted-foreground transition-transform ${maisDetalhes ? 'rotate-180' : ''}`} />
              </button>

              {maisDetalhes && (<>
              {/* Recorte da área demarcada do lote (se houver) */}
              {geojsonToPoints(lote.geojson).length >= 3 && (
                <TalhaoMapPreview geojson={lote.geojson} areaHa={lote.area_gps_ha} cor={cor}
                  onCroqui={() => setShowCroqui(true)} />
              )}
              {/* Manejo de irrigação — usa a localização do lote (se demarcada) ou da propriedade */}
              <IrrigacaoPanel
                lat={lote.latitude ?? propriedade?.latitude} lon={lote.longitude ?? propriedade?.longitude}
                culturaId={cultura.id} culturaNome={cultura.nome}
                areaHa={parseFloat(lote.area_ha) || null}
                talhao={{ ...lote, ...kitIrrigacao }}
                onConfigurarKit={() => setShowKitForm(true)}
              />
              {/* Curva de produção — maturação da cultura ao longo dos anos */}
              <CurvaProducaoChart
                culturaId={cultura.id}
                culturaNome={cultura.nome}
                culturaCor={cultura.cor}
                curves={curvasProducao}
                anoAtual={anoRelativo}
                producaoPlena={producaoPlena}
                totalPlantas={lote.total_plantas}
              />
              </>)}
            </div>
          )}
        </TelaTransicao>
      </AnimatePresence>

      <MenuLote aberto={menu} onFechar={() => setMenu(false)} nome={lote.nome}
        onEditar={podeEditar ? () => setShowEditar(true) : null}
        onConcluir={!concluido && canDelete ? handleConcluir : null}
        rotuloConcluir={perene ? `Concluir a Safra ${safra.numero}` : 'Concluir lote'}
        // anuais: novo plantio igual; perenes seguem com a próxima safra no mesmo lote
        onRepetir={concluido && canDelete && !perene ? handleRepetir : null}
        onExcluir={canDelete ? handleExcluir : null} />

      {showKitForm && (
        <IrrigacaoKitForm
          talhao={{ ...lote, ...kitIrrigacao }}
          onClose={() => setShowKitForm(false)}
          onSaved={(updated) => setKitIrrigacao({
            irrigacao_tipo: updated.irrigacao_tipo ?? null,
            irrigacao_taxa_mm_h: updated.irrigacao_taxa_mm_h ?? null,
            irrigacao_vazao_emissor_lh: updated.irrigacao_vazao_emissor_lh ?? null,
            irrigacao_area_emissor_m2: updated.irrigacao_area_emissor_m2 ?? null,
            irrigacao_eficiencia: updated.irrigacao_eficiencia ?? null,
          })}
        />
      )}

      <RecomendacaoDrawer lote={lote} cultura={cultura} cor={cor}
        isOpen={showRec} onOpenChange={setShowRec}
        onAgendado={() => { setRegistrosKey(k => k + 1); avisarMudanca(); setShowRec(false); }} />
      <EditarLoteDrawer lote={lote} cultura={cultura}
        isOpen={showEditar} onOpenChange={setShowEditar}
        onSalvo={(l) => onLoteAtualizado?.(l)} />

      {showCroqui && (
        <CroquiGenerator
          pontos={geojsonToPoints(lote.geojson)}
          culturaNome={cultura?.nome || 'Cultura'}
          cor={cor}
          onClose={() => setShowCroqui(false)}
        />
      )}
    </div>
  );
}
