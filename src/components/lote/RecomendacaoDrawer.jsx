/**
 * RecomendacaoDrawer — Recomendação técnica do lote (o que fazer agora).
 *
 * Lê os registros do lote, roda o motor puro (lib/recomendacao.js) e mostra:
 * situação (atraso do transplante, avisos), o que recuperar/remanejar com a
 * nova data, os próximos 30 dias, o que NÃO repetir, o solo e, em cada etapa,
 * outras opções de produto/modo com dose equivalente. "Agendar selecionados"
 * grava no cronograma do lote (agendado novo ou só troca a data do existente).
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles, CalendarClock, AlertTriangle, ChevronDown, Share2, Sprout, Ban, FlaskConical, CheckCircle2, Route,
} from 'lucide-react';
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from '@/components/base/drawer/drawer';
import { Button } from '@/components/base/buttons/button';
import { Checkbox } from '@/components/base/checkbox/checkbox';
import { gerarRecomendacao, fmtBR, dataDoItem } from '../../lib/recomendacao';
import { loadAtividades, salvarLancamentos, hojeLocalISO } from '../../hooks/useAtividades';
import { updateOfflineSafe } from '../../lib/outbox';
import { useToast } from '../../context/ToastContext';

const curto = (iso) => fmtBR(iso).slice(0, 5);
/** dd/mm, com o ano (dd/mm/aa) quando não é o ano corrente. */
const dataCurta = (iso, hoje) => (iso && hoje && iso.slice(0, 4) !== hoje.slice(0, 4)
  ? `${curto(iso)}/${iso.slice(2, 4)}` : curto(iso));
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeMes = (ym) => `${MESES[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
const temDose = (d) => d && d !== '—';

function chaveItem(i) { return `${i.etapa}|${i.prevista}`; }

export default function RecomendacaoDrawer({ lote, cultura, isOpen, onOpenChange, onAgendado, cor }) {
  return (
    <Drawer isOpen={isOpen} onOpenChange={onOpenChange} placement="end" size="lg" aria-label="Recomendação técnica">
      <Conteudo lote={lote} cultura={cultura} onAgendado={onAgendado} cor={cor} />
    </Drawer>
  );
}

/** Montado só com o painel aberto: cada abertura lê os registros de novo. */
function Conteudo({ lote, cultura, onAgendado, cor }) {
  const toast = useToast();
  const [atividades, setAtividades] = useState(null);
  const [erro, setErro] = useState(false);
  const [sel, setSel] = useState({}); // só o que o usuário mudou; o padrão vem de `padrao()`
  const [salvando, setSalvando] = useState(false);
  const hoje = hojeLocalISO();

  useEffect(() => {
    let vivo = true;
    loadAtividades(lote.id).then(rows => {
      if (!vivo) return;
      if (rows == null) { setErro(true); setAtividades([]); } else setAtividades(rows);
    });
    return () => { vivo = false; };
  }, [lote.id]);

  const rec = useMemo(
    () => (atividades ? gerarRecomendacao({ lote, cultura, atividades, hoje }) : null),
    [atividades, lote, cultura, hoje],
  );

  // Pré-seleção: o que é para recuperar/remanejar já vem marcado
  const padrao = (i) => i.estado === 'recuperar' || i.estado === 'remanejar';
  const marcado = (i) => sel[chaveItem(i)] ?? padrao(i);

  const agendaveis = rec
    ? [...rec.recuperar, ...[...rec.proximas, ...rec.ciclo].filter(i => i.estado === 'proxima' || i.estado === 'futura')]
    : [];
  const escolhidos = agendaveis.filter(marcado);

  const aplicar = async () => {
    if (!escolhidos.length) return;
    setSalvando(true);
    let ok = 0, falhas = 0;
    for (const i of escolhidos) {
      const data = i.novaData || i.prevista;
      const obs = [
        temDose(i.dose) ? `Dose: ${i.dose}` : null,
        i.total ? `Total no lote: ${i.total}` : null,
        i.forma || null,
        i.motivo || null,
        `Recomendação técnica de ${fmtBR(hoje)}`,
      ].filter(Boolean).join(' · ');
      if (i.registroId) {
        const { row, error } = await updateOfflineSafe('cronograma_atividades', i.registroId, {
          data_prevista: data, observacao: obs, updated_at: new Date().toISOString(),
        });
        if (row && !error) ok += 1; else falhas += 1;
      } else {
        const r = await salvarLancamentos({
          lotes: [lote],
          form: { etapa: i.etapa, categoria: i.categoria, produto: temDose(i.produto) ? i.produto : '', observacao: obs, agendado: true },
          datas: [data],
          hojeISO: hoje,
        });
        ok += r.criados; falhas += r.falhas;
      }
    }
    setSalvando(false);
    if (falhas) toast.error(`${ok} agendado(s); ${falhas} não foram salvos. Tente de novo.`);
    else toast.success(`${ok} etapa(s) agendada(s) no cronograma do lote.`);
    onAgendado?.();
    const rows = await loadAtividades(lote.id);
    if (rows) setAtividades(rows);
  };

  const compartilhar = async () => {
    if (!rec) return;
    const linhas = [`Recomendação técnica — ${lote.nome} (${cultura.nome}) — ${fmtBR(hoje)}`];
    if (rec.marco?.feito && rec.marco.atraso) linhas.push(`${rec.marco.etapa}: previsto ${fmtBR(rec.marco.previsto)}, feito ${fmtBR(rec.marco.real)} (${rec.marco.atraso > 0 ? '+' : ''}${rec.marco.atraso} dias).`);
    if (rec.recuperar.length) {
      linhas.push('', 'FAZER / REMANEJAR:');
      rec.recuperar.forEach(i => linhas.push(`• ${curto(i.novaData)} — ${i.etapa}${temDose(i.dose) ? ` — ${i.dose}` : ''}${i.total ? ` (total ${i.total})` : ''}`));
    }
    if (rec.proximas.length) {
      linhas.push('', 'PRÓXIMOS 30 DIAS:');
      rec.proximas.forEach(i => linhas.push(`• ${curto(dataDoItem(i))} — ${i.etapa}${temDose(i.dose) ? ` — ${i.dose}` : ''}${i.indicado ? ` [indicado: ${i.indicado.nome}]` : ''}`));
    }
    if (rec.ciclo.length) {
      linhas.push('', 'RESTO DO CICLO:');
      rec.ciclo.forEach(i => linhas.push(`• ${dataCurta(dataDoItem(i), hoje)} — ${i.etapa}${temDose(i.dose) ? ` — ${i.dose}` : ''}${i.total ? ` (total ${i.total})` : ''}`));
    }
    if (rec.puladas.length) {
      linhas.push('', 'NÃO REPETIR:');
      rec.puladas.forEach(i => linhas.push(`• ${i.etapa} — ${i.motivo}`));
    }
    const texto = linhas.join('\n');
    try {
      if (navigator.share) await navigator.share({ title: `Recomendação — ${lote.nome}`, text: texto });
      else { await navigator.clipboard.writeText(texto); toast.success('Recomendação copiada.'); }
    } catch { /* usuário cancelou */ }
  };

  return (
    <>
      <DrawerHeader title="Recomendação técnica" closeLabel="Fechar"
        description={`${lote.nome} · ${cultura.nome} · ${fmtBR(hoje)}`} />
      <DrawerBody className="pt-3">
        {!rec && !erro && <p className="py-10 text-center text-body-regular text-text-secondary">Analisando o lote…</p>}
        {erro && (
          <p className="mb-3 rounded-xl px-3 py-2 text-[12.5px]" style={{ background: 'var(--color-amber-50)', color: 'var(--color-amber-800)' }}>
            Sem conexão para ler os registros: a recomendação abaixo considera só o que está salvo no aparelho.
          </p>
        )}
        {rec && (
          <div className="flex flex-col gap-5 pb-2">
            <Situacao rec={rec} cor={cor} />

            <Secao icon={CalendarClock} titulo="Fazer agora / remanejar" qtd={rec.recuperar.length}
              vazio="Nada atrasado. O lote está em dia com o guia.">
              {rec.recuperar.map(i => (
                <Item key={chaveItem(i)} i={i} data={i.novaData} cor={cor}
                  marcado={marcado(i)} onMarcar={(v) => setSel(s => ({ ...s, [chaveItem(i)]: v }))} />
              ))}
            </Secao>

            <Secao icon={Sprout} titulo="Próximos 30 dias" qtd={rec.proximas.length}
              vazio="Nenhuma etapa do guia nos próximos 30 dias.">
              {rec.proximas.map(i => (
                <Item key={chaveItem(i)} i={i} cor={cor}
                  data={dataDoItem(i)} hoje={hoje}
                  jaAgendado={i.estado === 'agendada'}
                  marcado={marcado(i)} onMarcar={(v) => setSel(s => ({ ...s, [chaveItem(i)]: v }))} />
              ))}
            </Secao>

            {rec.ciclo.length > 0 && (
              <Secao icon={Route} titulo="Resto do ciclo" qtd={rec.ciclo.length}>
                <p className="-mt-1 text-[12px] leading-snug text-text-secondary">
                  Todo o plano até o fim do guia, já com as datas recontadas pela idade real da planta. Toque no mês para ver as etapas e as outras opções; marque o que quiser deixar agendado.
                </p>
                <Ciclo itens={rec.ciclo} hoje={hoje} cor={cor} marcado={marcado}
                  onMarcar={(i, v) => setSel(s => ({ ...s, [chaveItem(i)]: v }))} />
              </Secao>
            )}

            {rec.puladas.length > 0 && (
              <Secao icon={Ban} titulo="Não repetir" qtd={rec.puladas.length}>
                {rec.puladas.map(i => <Linha key={chaveItem(i)} i={i} />)}
              </Secao>
            )}

            {rec.verificar.length > 0 && (
              <Secao icon={AlertTriangle} titulo="Conferir" qtd={rec.verificar.length}>
                {rec.verificar.map(i => <Linha key={chaveItem(i)} i={i} />)}
              </Secao>
            )}

            {rec.solo && <Solo solo={rec.solo} />}

            <p className="text-[11px] leading-relaxed text-text-secondary">
              Base: guia técnico de {cultura.nome}{rec.solo ? ' + análise de solo do lote' : ''}. As alternativas têm a mesma
              quantidade do nutriente principal; foliares e defensivos seguem o rótulo e o receituário agronômico.
              {rec.feitas.length > 0 && ` ${rec.feitas.length} etapa(s) do guia já constam como feitas.`}
            </p>
          </div>
        )}
      </DrawerBody>
      <DrawerFooter>
        <div className="flex w-full items-center gap-2">
          <Button variant="secondary" leadingIcon={Share2} onClick={compartilhar} disabled={!rec} aria-label="Compartilhar">Enviar</Button>
          <Button variant="primary" className="flex-1" leadingIcon={CalendarClock}
            onClick={aplicar} disabled={!escolhidos.length || salvando}>
            {salvando ? 'Agendando…' : `Agendar (${escolhidos.length})`}
          </Button>
        </div>
      </DrawerFooter>
    </>
  );
}

function Situacao({ rec, cor }) {
  const m = rec.marco;
  return (
    <div className="rounded-2xl p-3.5" style={{ background: `color-mix(in srgb, ${cor} 6%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 18%, transparent)` }}>
      <div className="flex items-start gap-2.5">
        <Sparkles size={16} style={{ color: cor }} className="mt-0.5 flex-shrink-0" />
        <div className="min-w-0 text-[12.5px] leading-snug text-text-primary">
          {rec.diaDoCampo != null && <p className="font-semibold">Dia {rec.diaDoCampo} no campo{rec.metodo ? ` · ${rec.metodo}` : ''}</p>}
          {m?.feito && m.atraso !== 0 && (
            <p className="mt-1">
              {m.etapa}: previsto {fmtBR(m.previsto)}, feito {fmtBR(m.real)} —{' '}
              <strong>{Math.abs(m.atraso)} dias {m.atraso > 0 ? 'depois' : 'antes'}</strong>. As datas do campo foram recontadas
              pela idade real da planta, sem pular fases.
            </p>
          )}
          {m?.feito && m.atraso === 0 && <p className="mt-1">{m.etapa} feito na data prevista.</p>}
          {rec.avisos.map(a => <p key={a} className="mt-1 text-text-secondary">{a}</p>)}
        </div>
      </div>
    </div>
  );
}

function Secao({ icon: Icon, titulo, qtd, vazio, children }) {
  return (
    <section>
      <div className="mb-2 flex items-center gap-1.5">
        <Icon size={15} className="text-text-secondary" />
        <h3 className="text-[13.5px] font-semibold text-text-primary">{titulo}</h3>
        <span className="text-[12px] text-text-secondary">· {qtd}</span>
      </div>
      {qtd === 0 && vazio ? <p className="text-[12.5px] text-text-secondary">{vazio}</p> : <div className="flex flex-col gap-2">{children}</div>}
    </section>
  );
}

function Item({ i, data, cor, marcado, onMarcar, jaAgendado = false, hoje = null }) {
  const [aberto, setAberto] = useState(false);
  const alts = i.alternativas || [];
  return (
    <div className="rounded-2xl border border-border-button-default bg-background-primary-default p-3">
      <div className="flex items-start gap-2.5">
        {jaAgendado
          ? <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--color-accent-600)' }} aria-label="Já agendado" />
          : <Checkbox isSelected={marcado} onChange={onMarcar} aria-label={`Agendar ${i.etapa}`} className="mt-0.5" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-semibold leading-snug text-text-primary">{i.etapa}</p>
            <span className="flex-shrink-0 rounded-lg px-2 py-0.5 text-[11.5px] font-semibold"
              style={{ background: `color-mix(in srgb, ${cor} 10%, transparent)`, color: cor }}>
              {dataCurta(data, hoje)}
            </span>
          </div>
          {temDose(i.produto) && <p className="text-[12px] text-text-secondary">{i.produto}</p>}
          {temDose(i.dose) && (
            <p className="text-[12px] font-medium text-text-primary">
              {i.dose}{i.total ? <span className="text-text-secondary"> · total no lote: {i.total}</span> : null}
            </p>
          )}
          {i.alterada && <p className="mt-0.5 text-[12px] font-semibold" style={{ color: 'var(--color-accent-700)' }}>Mudada por você no guia deste lote.</p>}
          {i.indicado && <Indicado ind={i.indicado} />}
          {i.estado === 'recuperar' && i.atrasoDias > 0 && (
            <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--color-amber-700)' }}>
              Atrasada {i.atrasoDias} dia(s) (era {curto(i.prevista)}).
            </p>
          )}
          {i.motivo && <p className="mt-0.5 text-[11.5px] text-text-secondary">{i.motivo}</p>}
          {jaAgendado && <p className="mt-0.5 text-[11.5px] text-text-secondary">Já agendado.</p>}
          {alts.length > 0 && (
            <button type="button" onClick={() => setAberto(v => !v)} aria-expanded={aberto}
              className="mt-2 flex items-center gap-1 text-[12px] font-semibold" style={{ color: cor }}>
              Outras opções ({alts.length})
              <ChevronDown size={14} className={`transition-transform ${aberto ? 'rotate-180' : ''}`} />
            </button>
          )}
          {aberto && (
            <div className="mt-2 flex flex-col gap-2">
              {alts.map((a, k) => (
                <div key={k} className="rounded-xl bg-background-secondary-default p-2.5">
                  <p className="text-[12px] font-semibold text-text-primary">
                    {a.recomendada && <span className="mr-1 rounded px-1 py-0.5 text-[10px]" style={{ background: 'var(--color-accent-100)', color: 'var(--color-accent-800)' }}>indicada p/ seu solo</span>}
                    {a.titulo}
                  </p>
                  {a.linhas.map(l => <p key={l} className="text-[12px] text-text-primary">{l}</p>)}
                  {a.modo && <p className="mt-0.5 text-[11.5px] text-text-secondary"><strong>Como:</strong> {a.modo}</p>}
                  {a.notas.map(n => <p key={n} className="mt-0.5 text-[11.5px] text-text-secondary">• {n}</p>)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Produto específico indicado (custo-benefício), recolhido no "por quê". */
function Indicado({ ind }) {
  const [porque, setPorque] = useState(false);
  return (
    <div className="mt-1.5 rounded-xl px-2.5 py-2" style={{ background: 'var(--color-accent-50)', border: '1px solid var(--color-accent-100)' }}>
      <p className="text-[12px] font-semibold" style={{ color: 'var(--color-accent-800)' }}>Produto indicado: {ind.nome}</p>
      {ind.preparo.map(l => <p key={l} className="text-[12px] text-text-primary">{l}</p>)}
      <button type="button" onClick={() => setPorque(v => !v)} aria-expanded={porque}
        className="mt-0.5 flex min-h-[28px] items-center gap-1 text-[11.5px] font-semibold" style={{ color: 'var(--color-accent-700)' }}>
        Por que este?
        <ChevronDown size={13} className={`transition-transform ${porque ? 'rotate-180' : ''}`} />
      </button>
      {porque && (
        <>
          <p className="text-[11.5px] leading-snug text-text-secondary">{ind.porque}</p>
          {ind.notas.map(n => <p key={n} className="mt-0.5 text-[11.5px] leading-snug text-text-secondary">• {n}</p>)}
        </>
      )}
    </div>
  );
}

/** Resto do ciclo agrupado por mês (acordeão; o 1º mês já vem aberto). */
function Ciclo({ itens, hoje, cor, marcado, onMarcar }) {
  const meses = useMemo(() => {
    const m = new Map();
    itens.forEach(i => {
      const ym = dataDoItem(i).slice(0, 7);
      if (!m.has(ym)) m.set(ym, []);
      m.get(ym).push(i);
    });
    return [...m.entries()];
  }, [itens]);
  const [abertos, setAbertos] = useState(() => new Set(meses.slice(0, 1).map(([ym]) => ym)));
  const alternar = (ym) => setAbertos(s => {
    const n = new Set(s);
    if (n.has(ym)) n.delete(ym); else n.add(ym);
    return n;
  });
  return (
    <div className="flex flex-col gap-2">
      {meses.map(([ym, lista]) => {
        const aberto = abertos.has(ym);
        const nMarcados = lista.filter(i => i.estado === 'futura' && marcado(i)).length;
        return (
          <div key={ym}>
            <button type="button" onClick={() => alternar(ym)} aria-expanded={aberto}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-background-secondary-default px-3 text-left">
              <span className="text-[13px] font-semibold text-text-primary">{nomeMes(ym)}</span>
              <span className="flex items-center gap-1.5 text-[12px] text-text-secondary">
                {lista.length} etapa(s){nMarcados ? ` · ${nMarcados} marcada(s)` : ''}
                <ChevronDown size={15} className={`transition-transform ${aberto ? 'rotate-180' : ''}`} />
              </span>
            </button>
            {aberto && (
              <div className="mt-2 flex flex-col gap-2">
                {lista.map(i => (
                  <Item key={chaveItem(i)} i={i} cor={cor} hoje={hoje}
                    data={dataDoItem(i)} jaAgendado={i.estado === 'agendada'}
                    marcado={marcado(i)} onMarcar={(v) => onMarcar(i, v)} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Linha({ i }) {
  return (
    <div className="rounded-xl bg-background-secondary-default px-3 py-2">
      <p className="text-[12.5px] font-medium text-text-primary">{i.etapa} <span className="text-text-secondary">· era {curto(i.prevista)}</span></p>
      <p className="text-[11.5px] text-text-secondary">{i.motivo}</p>
    </div>
  );
}

function Solo({ solo }) {
  return (
    <section>
      <div className="mb-2 flex items-center gap-1.5">
        <FlaskConical size={15} className="text-text-secondary" />
        <h3 className="text-[13.5px] font-semibold text-text-primary">Seu solo (análise do lote)</h3>
      </div>
      <div className="rounded-2xl border border-border-button-default bg-background-primary-default p-3 text-[12px] leading-snug text-text-primary">
        <p>Saturação por bases {Math.round(solo.v)}% (meta da cultura {solo.v2}%) · pH ideal {solo.phIdeal}.</p>
        {solo.calagemTHa > 0 && (
          <p className="mt-1">
            <strong>Calagem indicada: {String(solo.calagemTHa).replace('.', ',')} t/ha{solo.calagemTotal ? ` (${solo.calagemTotal} no lote)` : ''}.</strong>{' '}
            Com a cultura já plantada, o calcário vai em superfície nas entrelinhas, sem incorporar.
          </p>
        )}
        {solo.diagnostico.map(d => <p key={d} className="mt-1 text-text-secondary">• {d}</p>)}
      </div>
    </section>
  );
}
