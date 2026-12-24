/**
 * GuiaCultura.jsx — guia técnico da cultura e o guia DESTE lote.
 *
 * Mostra o que o guia recomenda com a dose, o TOTAL no lote e o dia de cada
 * etapa (os mesmos da Recomendação: contados pela idade real da planta). Cada
 * etapa vai ao Anotar com um toque (Agendar / Já fiz) e pode ser alterada só
 * neste lote (dose, dia, pular) — grava em `plantios.guia_ajustes`.
 */
import React, { useEffect, useState } from 'react';
import { ChevronRight, BookOpen, History, RefreshCw, RotateCcw } from 'lucide-react';
import { etapasDoLote } from '../lib/etapasLote';
import { gerarRecomendacao, fmtBR } from '../lib/recomendacao';
import { mudarEtapa, soTrocas, trocarDoseNoTexto, voltarEtapa } from '../lib/guiaLote';
import { hojeLocalISO, loadAtividades, excluirLancamento } from '../hooks/useAtividades';
import { atualizarLote } from '../hooks/useSupabaseSync';
import { updateOfflineSafe } from '../lib/outbox';
import { can, FARM_ACTIONS } from '../lib/permissions';
import { useFarm } from '../context/FarmContext';
import { useToast } from '../context/ToastContext';
import { useAnotar } from '../context/AnotarContext';
import { somaDias, totalNoLote, categoriaDaEtapa } from '../lib/guia';
import LinhaEtapa from './guia/LinhaEtapa';
import AlterarEtapa from './guia/AlterarEtapa';
import LinhaInicio from './inicio/LinhaInicio';
import Recolher from './inicio/Recolher';
import Pressable from './movimento/Pressable';

const TIPO_META = {
  plantio:   { color: 'var(--color-accent-600)', emoji: '🌱', label: 'Plantio' },
  adubo:     { color: 'var(--color-orange-500)', emoji: '🧪', label: 'Adubação' },
  foliar:    { color: 'var(--color-blue-600)', emoji: '🌿', label: 'Foliar' },
  colheita:  { color: 'var(--color-red-600)', emoji: '🌾', label: 'Colheita' },
  manejo:    { color: 'var(--color-violet-600)', emoji: '🔧', label: 'Manejo' },
  especial:  { color: 'var(--color-pink-600)', emoji: '⭐', label: 'Especial' },
  aplicacao: { color: 'var(--color-violet-600)', emoji: '🛡️', label: 'Aplicação' },
};

export default function GuiaCultura({ cultura, lotes = [], loteInicial = null, onLoteAtualizado = null }) {
  const { anotar, versao, avisarMudanca } = useAnotar();
  const { getUserRole } = useFarm();
  const toast = useToast();
  const lotesAtivos = lotes.filter(l => !l.status || l.status === 'ativo');
  const [loteId, setLoteId] = useState(lotesAtivos.find(l => l.id === loteInicial)?.id ?? lotesAtivos[0]?.id ?? null);
  const [metodoKey, setMetodoKey] = useState(cultura.metodosPropagacao?.[0]?.key ?? null);
  const [aberta, setAberta] = useState(null);
  const [lidos, setLidos] = useState({ id: null, linhas: null });
  const [tentativa, setTentativa] = useState(0);
  const [alterando, setAlterando] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [verPassado, setVerPassado] = useState(false);

  const lote = lotesAtivos.find(l => l.id === loteId) || null;
  const id = lote?.id;
  const cor = cultura.cor;
  const hoje = hojeLocalISO();
  const registros = lidos.id === id ? lidos.linhas : undefined; // undefined = carregando; null = não carregou

  useEffect(() => {
    if (!id) return undefined;
    let cancel = false;
    const guardar = (linhas) => { if (!cancel) setLidos({ id, linhas }); };
    loadAtividades(id).then(guardar).catch(() => guardar(null));
    return () => { cancel = true; };
  }, [id, versao, tentativa]);

  const plantas = lote?.total_plantas || 0;
  const areaHa = cultura.tipo === 'campo' ? (parseFloat(lote?.area_ha) || 0) : 0;
  const total = (dose) => totalNoLote(dose, { plantas, areaHa });

  const guia = etapasDoLote(cultura, lote, metodoKey);
  // Dia, feito e agendado de cada etapa vêm da Recomendação: as duas telas dizem a mesma coisa.
  const rec = lote && registros ? gerarRecomendacao({ lote, cultura, atividades: registros, hoje }) : null;
  const naRec = new Map((rec?.itens || []).map(i => [i.chave, i]));
  const lista = guia.lista.map(e => {
    const i = naRec.get(e.chave);
    const prevista = i?.prevista ?? (lote?.data_plantio ? somaDias(lote.data_plantio, e.dia) : null);
    const marcada = i && (i.estado === 'feita' || i.registroId) ? i.registroData : null;
    return { ...e, prevista, estado: i?.estado, registroId: i?.registroId || null, data: marcada || prevista };
  });

  const podeAlterar = Boolean(lote && registros && lote.data_plantio && can(getUserRole(lote.propriedade_id), FARM_ACTIONS.EDIT_LOT));
  const mudadas = lista.filter(e => e.alterada).length;
  const depois = (e) => lista.filter(x => x.chave !== e.chave && x.estado !== 'feita' && x.prevista > e.prevista);
  const nomeSerie = (e) => e.etapa.match(/^(.*?)\s*\(n[ºo°]\s*\d+\)\s*$/i)?.[1];
  const daSerie = (e) => (nomeSerie(e) ? depois(e).filter(x => nomeSerie(x) === nomeSerie(e) && x.dose === e.dose) : []);

  /** Grava os ajustes do lote e acerta o que já estava na Agenda. */
  const gravar = async (ajustes, agenda = [], texto = 'Guia deste lote atualizado.') => {
    setOcupado(true);
    try {
      const salvo = await atualizarLote(lote.id, { guia_ajustes: Object.keys(ajustes).length ? ajustes : null });
      onLoteAtualizado?.(salvo);
      let falhas = 0;
      for (const a of agenda) {
        const ok = a.excluir ? await excluirLancamento({ id: a.id })
          : !(await updateOfflineSafe('cronograma_atividades', a.id, { ...a.patch, updated_at: new Date().toISOString() })).error;
        if (!ok) falhas += 1;
      }
      if (agenda.length) avisarMudanca();
      if (falhas) toast.error('O guia mudou, mas a Agenda não. Confira os dias marcados na Agenda.');
      else toast.success(texto);
      setAlterando(null);
    } catch {
      toast.error('Não consegui salvar a mudança. Tente de novo.');
    } finally { setOcupado(false); }
  };

  const salvar = (e, novo, { naSerie, junto }) => {
    const serie = novo.dose !== undefined && naSerie ? daSerie(e) : [];
    const seguintes = novo.data && junto ? depois(e) : [];
    const dias = novo.data ? Math.round((new Date(`${novo.data}T12:00:00`) - new Date(`${e.data}T12:00:00`)) / 86_400_000) : 0;
    const agenda = lista.filter(x => x.registroId && x.estado !== 'feita').map(x => {
      const patch = {};
      if (x.chave === e.chave && novo.data) patch.data_prevista = novo.data;
      else if (seguintes.includes(x)) patch.data_prevista = somaDias(x.data, dias);
      if (novo.dose !== undefined && (x.chave === e.chave || serie.includes(x))) {
        const obs = registros.find(r => r.id === x.registroId)?.observacao;
        const nova = trocarDoseNoTexto(obs, { de: x.dose, para: novo.dose, totalDe: total(x.dose), totalPara: total(novo.dose) });
        if (obs && nova !== obs) patch.observacao = nova;
      }
      return { id: x.registroId, patch };
    }).filter(a => Object.keys(a.patch).length);
    return gravar(mudarEtapa({ ajustes: lote.guia_ajustes, etapa: e, novo, dataPlantio: lote.data_plantio, seguintes, serie }), agenda);
  };
  const pular = (e) => gravar(mudarEtapa({ ajustes: lote.guia_ajustes, etapa: e, novo: { pular: true } }),
    e.registroId ? [{ id: e.registroId, excluir: true }] : [], 'Etapa pulada neste lote.');
  const refazer = (e) => gravar(mudarEtapa({ ajustes: lote.guia_ajustes, etapa: e, novo: { pular: false } }), [], 'A etapa voltou para o guia.');

  /** Sem a mudança: o que estava na Agenda volta para o dia e a dose do guia. */
  const voltar = (etapas, ajustes) => {
    const agenda = etapas.filter(x => x.registroId && x.estado !== 'feita').map(x => {
      const patch = {};
      if (x.dia !== x.diaGuia) patch.data_prevista = somaDias(x.data, x.diaGuia - x.dia);
      const obs = registros.find(r => r.id === x.registroId)?.observacao;
      const nova = trocarDoseNoTexto(obs, { de: x.dose, para: x.doseGuia, totalDe: total(x.dose), totalPara: total(x.doseGuia) });
      if (obs && nova !== obs) patch.observacao = nova;
      return { id: x.registroId, patch };
    }).filter(a => Object.keys(a.patch).length);
    return gravar(ajustes, agenda, 'Voltou a ser como no guia.');
  };
  const voltarTudo = () => {
    if (window.confirm(`Desfazer as ${mudadas} mudanças do guia em ${lote.nome}? Doses e dias voltam ao original.`)) voltar(lista.filter(e => e.alterada), soTrocas(lote.guia_ajustes));
  };

  const levarAoAnotar = (e) => {
    const tot = total(e.dose);
    anotar({
      loteId: lote.id, agendado: e.data > hoje, data: e.data,
      preenchido: {
        etapa: e.etapa, categoria: categoriaDaEtapa(e),
        produto: e.produto && e.produto !== '—' ? e.produto : '',
        observacao: [e.dose && e.dose !== '—' ? `Dose: ${e.dose}` : null, tot ? `Total no lote: ${tot}` : null, e.forma]
          .filter(Boolean).join(' · '),
      },
    });
  };

  // No lote: o que falta fazer primeiro; o que já foi (ou perdeu a hora) fica recolhido.
  const passou = (e) => ['feita', 'fase_passada', 'verificar', 'pulada'].includes(e.estado) || (e.pulada && e.data < hoje);
  const grupos = (rec ? [
    { titulo: 'Já passou', recolhe: true, itens: lista.filter(passou) },
    { titulo: 'Daqui para frente', itens: lista.filter(e => !passou(e)) },
  ] : [
    { titulo: 'Preparo e viveiro', itens: lista.filter(e => e.fase === 'viveiro') },
    { titulo: 'Campo', itens: lista.filter(e => e.fase === 'campo') },
  ]).filter(g => g.itens.length);

  return (
    <div className="px-4 pt-4 max-w-2xl mx-auto" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl mb-4" style={{ background: `color-mix(in srgb, ${cor} 7%, var(--color-card))`, border: `1px solid color-mix(in srgb, ${cor} 18%, transparent)` }}>
        <BookOpen size={17} style={{ color: 'var(--color-accent-700)' }} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-[13px] text-foreground leading-snug">
          {podeAlterar ? <>O guia é um ponto de partida. Toque numa etapa para marcar como feita, agendar ou <strong>alterar a dose e o dia só neste lote</strong>.</>
            : <>O guia é um ponto de partida: nada aqui é registrado sozinho.{lote ? ' Toque numa etapa para levá-la ao lote.' : ''}</>}
        </p>
      </div>

      {/* Lote (ajusta doses e datas) ou método de propagação */}
      {lotesAtivos.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3" style={{ scrollbarWidth: 'none' }}>
          {lotesAtivos.map(l => (
            <Chip key={l.id} on={l.id === loteId} onClick={() => setLoteId(l.id)}>{l.nome}</Chip>
          ))}
          <Chip on={!loteId} onClick={() => setLoteId(null)}>Guia original</Chip>
        </div>
      )}
      {!lote && (cultura.metodosPropagacao || []).length > 1 && (
        <div className="flex gap-1.5 flex-wrap mb-3">
          {cultura.metodosPropagacao.map(m => (
            <Chip key={m.key} on={m.key === metodoKey} onClick={() => setMetodoKey(m.key)}>{m.label}</Chip>
          ))}
        </div>
      )}
      {lote && (
        <p className="text-[13px] text-muted-foreground mb-3">
          Contas para {[areaHa ? `${String(areaHa).replace('.', ',')} ha` : null, plantas ? `${plantas.toLocaleString('pt-BR')} plantas` : null].filter(Boolean).join(' · ') || 'o lote'}
          {lote.data_plantio ? `, a partir de ${fmtBR(lote.data_plantio)}` : ''}.
        </p>
      )}
      {lote && registros === null && (
        <div className="card p-3.5 mb-4">
          <p className="text-[13.5px] text-foreground">Não consegui ver o que já foi feito neste lote. Os dias abaixo são os do guia, e para alterar é preciso carregar.</p>
          <Pressable onClick={() => setTentativa(t => t + 1)} className="min-h-11 flex items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}><RefreshCw size={16} aria-hidden="true" /> Tentar de novo</Pressable>
        </div>
      )}
      {podeAlterar && mudadas > 0 && (
        <div className="card px-3.5 py-1.5 mb-4 flex items-center justify-between gap-3">
          <p className="text-[13.5px] font-semibold text-foreground">{mudadas === 1 ? '1 etapa mudada' : `${mudadas} etapas mudadas`} neste lote</p>
          <Pressable onClick={voltarTudo} disabled={ocupado} className="min-h-11 flex items-center gap-1.5 text-[13.5px] font-bold flex-shrink-0" style={{ color: 'var(--color-accent-700)' }}><RotateCcw size={15} aria-hidden="true" /> Voltar tudo</Pressable>
        </div>
      )}

      {guia.plano && <PlanoAduboCard plano={guia.plano} lote={lote} cor={cor} />}

      {grupos.map(g => (
        <div key={g.titulo} className="mb-5">
          {g.recolhe ? null : <p className="section-label mb-2">{g.titulo} · {g.itens.length}</p>}
          <div className="card overflow-hidden">
            {g.recolhe && (
              <LinhaInicio Icon={History} titulo={g.titulo} sub={`${g.itens.length} ${g.itens.length === 1 ? 'etapa' : 'etapas'}, ${g.itens.filter(e => e.estado === 'feita').length} marcadas como feitas`}
                aberto={verPassado} onClick={() => setVerPassado(v => !v)} />
            )}
            <Recolher aberto={!g.recolhe || verPassado}>
            {g.itens.map((e, i) => (
              <LinhaEtapa key={e.chave} etapa={e} meta={TIPO_META[e.tipo] || TIPO_META.manejo} cor="var(--color-accent-700)" hoje={hoje}
                total={total(e.dose)} aberta={aberta === e.chave} ultima={i === g.itens.length - 1}
                onAbrir={() => setAberta(a => (a === e.chave ? null : e.chave))}
                onAnotar={lote && e.data && !e.pulada && e.estado !== 'feita' ? () => levarAoAnotar(e) : null}
                onAlterar={podeAlterar && !e.pulada && e.estado !== 'feita' ? () => setAlterando(e) : null}
                onRefazer={podeAlterar && e.pulada && !ocupado ? () => refazer(e) : null} />
            ))}
            </Recolher>
          </div>
        </div>
      ))}

      <AlterarEtapa etapa={alterando} nomeLote={lote?.nome} ocupado={ocupado} onFechar={() => setAlterando(null)}
        total={total}
        dataOriginal={alterando ? somaDias(alterando.prevista, (alterando.diaGuia ?? alterando.dia) - alterando.dia) : null}
        temSerie={!!alterando && daSerie(alterando).length > 0} temSeguintes={!!alterando && depois(alterando).length > 0}
        onSalvar={(novo, onde) => salvar(alterando, novo, onde)} onPular={() => pular(alterando)}
        onVoltar={() => voltar([alterando], voltarEtapa(lote.guia_ajustes, alterando.chave))} />
    </div>
  );
}

function Chip({ on, onClick, children }) {
  return (
    <Pressable onClick={onClick} aria-pressed={on}
      className="flex-shrink-0 px-3.5 min-h-11 rounded-full text-[13.5px] font-bold whitespace-nowrap"
      style={on ? { background: 'var(--color-accent-700)', border: '1.5px solid var(--color-accent-700)', color: '#fff' } : { background: 'var(--color-card)', border: '1.5px solid var(--color-border-button-default)', color: 'var(--color-text-primary)' }}>
      {children}
    </Pressable>
  );
}

/** Resumo do plano de adubação calculado pela análise de solo do lote. */
function PlanoAduboCard({ plano, lote, cor }) {
  const [aberto, setAberto] = useState(true);
  const idx = plano.interpretacao?.indices || {};
  const fmt = (n, d = 1) => (n == null || !isFinite(n) ? '—' : n.toFixed(d).replace('.', ','));
  const a = lote.analise_solo || {};

  return (
    <div className="mb-4 rounded-2xl overflow-hidden" style={{ border: `1.5px solid color-mix(in srgb, ${cor} 20%, transparent)` }}>
      <button onClick={() => setAberto(v => !v)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left"
        style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)` }}>
        <span className="text-[16px] leading-none">🧪</span>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-bold text-foreground leading-tight">Plano de adubação — sua análise de solo</p>
          <p className="text-[10px] text-muted-foreground leading-tight">
            {lote.tipo_solo ? `${lote.tipo_solo} · ` : ''}A adubação deste guia foi montada por esta análise
          </p>
        </div>
        <ChevronRight size={16} className="text-muted-foreground transition-transform"
          style={{ transform: aberto ? 'rotate(90deg)' : 'none' }} />
      </button>

      {aberto && (
        <div className="p-3 space-y-3">
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['CTC', fmt(idx.ctc, 2)],
              ['V%', fmt(idx.v) + '%'],
              ['Sat. Al', fmt(idx.m) + '%'],
              ['Calagem', plano.precisaCalagem ? `${fmt(plano.calagem.adotada)} t/ha` : '—'],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl py-1.5" style={{ background: `color-mix(in srgb, ${cor} 5%, transparent)` }}>
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider leading-none">{l}</p>
                <p className="text-[12px] font-bold text-foreground leading-tight mt-0.5">{v}</p>
              </div>
            ))}
          </div>

          {plano.diagnostico?.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Diagnóstico</p>
              {plano.diagnostico.map((d, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-foreground/80 leading-snug">
                  <span style={{ color: cor }}>•</span><span>{d}</span>
                </div>
              ))}
            </div>
          )}

          {plano.resumo?.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Resumo de insumos</p>
              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--color-neutral-200)' }}>
                {plano.resumo.map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                    style={{ background: i % 2 ? 'transparent' : 'var(--color-neutral-100)' }}>
                    <span className="font-semibold text-foreground truncate">{r.produto}</span>
                    <span className="text-muted-foreground flex-shrink-0">{r.total}</span>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: `color-mix(in srgb, ${cor} 8%, transparent)`, color: cor }}>{r.momento}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <details className="text-[10px] text-muted-foreground">
            <summary className="cursor-pointer font-semibold">Ver valores da análise</summary>
            <div className="grid grid-cols-3 gap-x-3 gap-y-0.5 mt-1.5">
              {[
                ['pH', a.ph], ['P', a.p], ['K', a.k], ['Ca', a.ca], ['Mg', a.mg],
                ['Al', a.al], ['H+Al', a.hAl], ['MO', a.mo], ['Zn', a.zn], ['Argila%', a.argila],
              ].filter(([, v]) => v != null).map(([l, v]) => (
                <span key={l}>{l}: <strong className="text-foreground">{String(v).replace('.', ',')}</strong></span>
              ))}
            </div>
          </details>

          <p className="text-[10px] leading-snug" style={{ color: cor }}>
            ⚠️ Sequência crítica: <strong>calagem → (30+ dias) → fosfatagem/cova → plantio</strong>. Nunca calcário e superfosfato no mesmo dia.
          </p>
        </div>
      )}
    </div>
  );
}
