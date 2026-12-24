/**
 * PropriedadePage — o sítio: mapa com os terrenos dos lotes, os lotes com o
 * caminho até a colheita e, embaixo, Pessoas · Compras divididas · Lugar.
 * Pessoas e Compras abrem como seção (seta volta para cá), não como janela.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVoltar } from '../hooks/useVoltar';
import { ArrowLeft, MapPin, MoreHorizontal, PencilRuler, Plus, ReceiptText, Sprout, Users } from 'lucide-react';
import { deletePropriedade, loadLotesByPropriedade } from '../hooks/useSupabaseSync';
import { resumoAgendados, loadAtividadesPorLotes } from '../hooks/useAtividades';
import { useAnotar } from '../context/AnotarContext';
import { useFarm } from '../context/FarmContext';
import { useToast } from '../context/ToastContext';
import { centroid, geojsonToPoints, isValidLatLng } from '../lib/geo';
import { desenharSitio, temDesenho } from '../lib/mapaSitio';
import { can, FARM_ACTIONS } from '../lib/permissions';
import LinhaInicio from './inicio/LinhaInicio';
import Pressable from './movimento/Pressable';
import CartaoLote from './propriedade/CartaoLote';
import DesenharLote from './propriedade/DesenharLote';
import FormPropriedade from './propriedade/FormPropriedade';
import JanelaLugar from './propriedade/JanelaLugar';
import MapaSitio from './propriedade/MapaSitio';
import MenuPropriedade from './propriedade/MenuPropriedade';
import NovoCultivo from './propriedade/NovoCultivo';
import PessoasSecao from './propriedade/PessoasSecao';
import ComprasPropriedadeCard from './rateio/ComprasPropriedadeCard';

const SECOES = { pessoas: 'Pessoas', compras: 'Compras divididas' };
const vivo = (l) => l.status !== 'concluido';

export default function PropriedadePage({ propriedade, userRole, onBack, onSelectLote, onAddLote, onMudou, onCriada, onExcluida }) {
  const toast = useToast();
  const { refreshMemberships } = useFarm();
  const { versao } = useAnotar();
  const [lotes, setLotes] = useState(null);
  const [atividades, setAtividades] = useState({}); // null = não carregou: não dá para dizer "em dia"
  const [secao, setSecao] = useState(null);
  const [janela, setJanela] = useState(null); // 'menu' | 'editar' | 'nova' | 'lugar' | 'cultivo' | 'desenhar'
  const topo = useRef(null);
  useVoltar(!!secao, () => setSecao(null), { tipo: 'secao' });

  // Lotes e tarefas chegam juntos: a ordem dos cartões depende do que está atrasado.
  useEffect(() => {
    let cancel = false;
    (async () => {
      const ls = await loadLotesByPropriedade(propriedade.id);
      const linhas = await loadAtividadesPorLotes(ls.map(l => l.id));
      if (cancel) return;
      const g = linhas && {};
      linhas?.forEach(r => { (g[r.plantio_id] = g[r.plantio_id] || []).push(r); });
      setAtividades(g);
      setLotes(ls);
    })();
    return () => { cancel = true; };
  }, [propriedade.id, versao]);

  useEffect(() => { topo.current?.closest('main')?.scrollTo?.(0, 0); }, [secao]);

  const ordenados = useMemo(() => {
    const peso = (l) => (!vivo(l) ? 2 : resumoAgendados(atividades?.[l.id]).atrasadas > 0 ? 0 : 1);
    return [...(lotes || [])].sort((a, b) => peso(a) - peso(b));
  }, [lotes, atividades]);
  const ativos = useMemo(() => ordenados.filter(vivo), [ordenados]);
  const desenho = useMemo(() => desenharSitio(ativos), [ativos]);
  const semDesenho = ativos.filter(l => !temDesenho(l));

  const temLugar = propriedade.latitude != null && propriedade.longitude != null
    && isValidLatLng(Number(propriedade.latitude), Number(propriedade.longitude));
  // O mapa de desenhar abre perto dos vizinhos já desenhados; sem eles, no lugar do sítio.
  const centro = centroid(ativos.flatMap(l => geojsonToPoints(l.geojson)))
    ?? (temLugar ? { lat: Number(propriedade.latitude), lng: Number(propriedade.longitude) } : null);

  const area = Math.round(ativos.reduce((s, l) => s + (parseFloat(l.area_ha) || 0), 0) * 100) / 100;
  const resumo = lotes && [
    `${ativos.length} ${ativos.length === 1 ? 'lote' : 'lotes'}`,
    area > 0 && `${area.toLocaleString('pt-BR')} ha`,
    propriedade.descricao,
  ].filter(Boolean).join(' · ');

  const podeCriarLote = can(userRole, FARM_ACTIONS.CREATE_LOT);
  const podeEditar = can(userRole, FARM_ACTIONS.EDIT_FARM);
  const podeExcluir = can(userRole, FARM_ACTIONS.DELETE_ANY);
  const podeDesenhar = can(userRole, FARM_ACTIONS.EDIT_LOT);
  const fechar = () => setJanela(null);

  const excluir = async () => {
    if (!podeExcluir) return;
    if (!(await deletePropriedade(propriedade.id))) { toast.error('Não consegui excluir a propriedade. Tente de novo.'); return; }
    await refreshMemberships();
    onExcluida();
  };

  return (
    <div ref={topo} className="min-h-screen bg-background">
      <div className="gradient-hero px-4 pb-3" style={{ paddingTop: 'var(--hero-pad-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-1.5">
          <Pressable onClick={() => (secao ? setSecao(null) : onBack())} aria-label="Voltar"
            className="-ml-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
            <ArrowLeft size={21} aria-hidden="true" />
          </Pressable>
          <div className="flex-1 min-w-0">
            <h1 className="text-white text-[20px] font-bold leading-tight truncate">{secao ? SECOES[secao] : propriedade.nome}</h1>
            <p className="text-white/65 text-[13px] truncate">{(secao ? propriedade.nome : resumo) || '\u00a0'}</p>
          </div>
          {!secao && (
            <Pressable onClick={() => setJanela('menu')} aria-label="Opções da propriedade"
              className="-mr-2 w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full text-white">
              <MoreHorizontal size={22} aria-hidden="true" />
            </Pressable>
          )}
        </div>
      </div>

      <div className="px-4 pt-4 max-w-2xl mx-auto flex flex-col gap-5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
        {secao === 'pessoas' && <PessoasSecao propriedade={propriedade} lotes={lotes || []} />}
        {secao === 'compras' && <ComprasPropriedadeCard propriedade={propriedade} lotes={lotes || []} podeLancar={podeExcluir} />}

        {!secao && (<>
          {!lotes ? <div className="h-52 rounded-2xl bg-muted animate-pulse" /> : (desenho || semDesenho.length > 0) && (
            <div>
              {desenho && <MapaSitio desenho={desenho} onAbrir={onSelectLote} />}
              {podeDesenhar && semDesenho.length > 0 && (desenho ? (
                <div className="flex items-center gap-2 pl-0.5 -mb-3">
                  <p className="flex-1 min-w-0 text-[13px] text-muted-foreground">
                    {semDesenho.length === 1 ? `${semDesenho[0].nome} ainda sem desenho.` : `${semDesenho.length} lotes ainda sem desenho.`}
                  </p>
                  <Pressable onClick={() => setJanela('desenhar')} className="min-h-11 px-2 -mr-2 text-[14px] font-bold flex-shrink-0" style={{ color: 'var(--color-accent-700)' }}>Desenhar</Pressable>
                </div>
              ) : (
                <LinhaInicio Icon={PencilRuler} titulo="Desenhar o mapa do sítio" sub="Marque o terreno de cada lote no mapa" onClick={() => setJanela('desenhar')} className="card" />
              ))}
            </div>
          )}

          <section>
            <div className="flex items-center justify-between mb-1 px-0.5">
              <h2 className="text-[15px] font-bold text-foreground">Seus lotes</h2>
              {podeCriarLote && <Pressable onClick={() => setJanela('cultivo')} className="min-h-11 px-2 -mr-2 flex items-center gap-1 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
                <Plus size={17} aria-hidden="true" /> Novo lote
              </Pressable>}
            </div>
            {!lotes ? <div className="space-y-3">{[1, 2].map(i => <div key={i} className="h-28 rounded-2xl bg-muted animate-pulse" />)}</div>
              : ordenados.length === 0 ? podeCriarLote && (
                <Pressable onClick={() => setJanela('cultivo')} className="card tecla-cartao w-full p-6 flex flex-col items-center gap-2 text-center">
                  <Sprout size={30} aria-hidden="true" style={{ color: 'var(--color-accent-700)' }} />
                  <span className="text-[16px] font-bold text-foreground">Cadastrar o primeiro lote</span>
                  <span className="text-[13px] text-muted-foreground">Cada plantio é um lote. Comece escolhendo o que vai plantar.</span>
                </Pressable>
              ) : (
                <div className="flex flex-col gap-3">
                  {ordenados.map((l, i) => <CartaoLote key={l.id} lote={l} indice={i} atividades={atividades && (atividades[l.id] || [])} onSelect={onSelectLote} />)}
                </div>
              )}
          </section>

          <section>
            <h2 className="text-[15px] font-bold text-foreground mb-2 px-0.5">Da propriedade</h2>
            <div className="card overflow-hidden divide-y divide-border-button-default">
              {can(userRole, FARM_ACTIONS.MANAGE_MEMBERS) && (
                <LinhaInicio Icon={Users} titulo="Pessoas" sub="Quem participa de cada lote" onClick={() => setSecao('pessoas')} />
              )}
              <LinhaInicio Icon={ReceiptText} tom="blue" titulo="Compras divididas" sub="Gastos repartidos entre os lotes" onClick={() => setSecao('compras')} />
              <LinhaInicio Icon={MapPin} tom="amber" titulo="Lugar" onClick={() => setJanela('lugar')}
                sub={temLugar ? 'Usado na previsão do tempo' : 'Falta marcar, para ter previsão do tempo'} />
            </div>
          </section>
        </>)}
      </div>

      <MenuPropriedade aberto={janela === 'menu'} onFechar={fechar} nome={propriedade.nome} nLotes={lotes?.length || 0}
        onEditar={podeEditar ? () => setJanela('editar') : null} onNova={() => setJanela('nova')} onExcluir={podeExcluir ? excluir : null} />
      <FormPropriedade aberta={janela === 'editar'} propriedade={propriedade} onFechar={fechar}
        onSalvo={(p) => { fechar(); onMudou(p); toast.success('Salvo.'); }} />
      <FormPropriedade aberta={janela === 'nova'} onFechar={fechar}
        onSalvo={async (p) => { fechar(); await refreshMemberships(); onCriada(p); }} />
      <JanelaLugar aberta={janela === 'lugar'} propriedade={propriedade} onFechar={fechar} onSalvo={(l) => { fechar(); onMudou(l); }} />
      <NovoCultivo aberta={janela === 'cultivo'} onFechar={fechar} onEscolher={(id) => { fechar(); onAddLote(id); }} />
      {janela === 'desenhar' && (
        <DesenharLote lotes={semDesenho} centro={centro} onFechar={fechar}
          onSalvo={(id, geo) => { setLotes(ls => ls.map(l => (l.id === id ? { ...l, ...geo } : l))); fechar(); onMudou(); }} />
      )}
    </div>
  );
}
