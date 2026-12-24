/**
 * ValePena — "Vale a pena plantar?": escolhe a cultura e o tamanho e a resposta
 * muda na hora, no alto. Preços, ano a ano e meta ficam recolhidos embaixo.
 */
import React, { useState } from 'react';
import { CalendarRange, MapPin, SlidersHorizontal, Target } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { useCurvasProducao } from '../../hooks/useCurvasProducao';
import { fazerConta, lerNumero, mediaNoTempo, mudarAjuste, numeroBR, padroesDaConta, passoArea, reaisCurto, temAjustes } from '../../lib/planejar';
import { fmtBRL } from '../../lib/format';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import NumeroAnimado from '../movimento/NumeroAnimado';
import Pressable from '../movimento/Pressable';
import NovoCultivo from '../propriedade/NovoCultivo';
import TalhaoMapEditor from '../TalhaoMapEditor';
import AjustesConta from './AjustesConta';
import { Escolha, Tamanho } from './pecas';

const inteiro = (v) => fmtBRL(Math.round(v)).replace(/,00$/, '');
const absoluto = (v) => inteiro(Math.abs(v));

export default function ValePena({ culturaId, minhas, ajustes: todos, pagos: todosPagos, guardarAjustes, centro, onEscolher, onCriarLote }) {
  useCurvasProducao(); // a curva calibrada com a colheita real entra no "Ano a ano"
  const [aberto, setAberto] = useState(null); // 'ajustes' | 'anos' | 'meta'
  const [outras, setOutras] = useState(false);
  const [mapa, setMapa] = useState(false);
  const [geo, setGeo] = useState(null);
  const [meta, setMeta] = useState('');

  const cultura = CULTURAS[culturaId];
  const campo = cultura.tipo === 'campo';
  const ajustes = todos[culturaId];
  const pagos = todosPagos[culturaId] || {};
  const r = fazerConta(cultura, ajustes, pagos);
  const media = mediaNoTempo(cultura, r, ajustes);
  const guardar = (novo) => guardarAjustes(culturaId, novo);
  const mudar = (chave, v) => guardar(mudarAjuste(ajustes, chave, v));
  const perene = cultura.tipoCultura === 'perene';
  const sobra = r.lucro >= 0;
  const chave = campo ? 'areaHa' : 'canteiros';
  const tamanho = campo ? r.areaHa : r.canteiros;
  const chips = [...new Set([...minhas, culturaId])].map(id => ({ id, texto: CULTURAS[id].nome, emoji: CULTURAS[id].emoji }));

  const usados = Object.entries(pagos).filter(([k]) => ajustes[k] == null).map(([, p]) => p.nome);
  const unidade = campo && cultura.venda.producaoKgPorHa ? 'kg' : String(cultura.venda.unidade).replace(/\s*\(.*$/, '');
  const qtd = (n) => `${numeroBR(n, 0)} ${unidade === 'kg' ? 'kg' : `${unidade}${n === 1 || /s$/.test(unidade) ? '' : 's'}`}`;

  const alvo = lerNumero(meta, true);
  const vezes = alvo > 0 && media.porMes > 0 ? alvo / media.porMes : null;
  const abrir = (id) => setAberto(a => (a === id ? null : id));

  const criar = () => {
    const p = padroesDaConta(cultura);
    const v = (k) => ajustes[k] || p[k];
    onCriarLote(culturaId, {
      calc: campo
        ? { area: tamanho, linhas: v('espacamentoLinhas'), plantas: v('espacamentoPlantas'), dupla: ajustes.entreLinhasDupla ?? p.entreLinhasDupla ?? '' }
        : { comprimento: v('comprimento'), largura: v('largura'), linhas: v('espacamentoLinhas'), plantas: v('espacamentoPlantas') },
      espEstaca: ajustes.espEstaca ?? '',
      geo: geo && geo.area === tamanho ? geo.dados : null,
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <Escolha rotulo="Cultura" opcoes={[...chips, { id: '_outras', texto: 'Outras' }]} valor={culturaId}
        onMudar={(id) => { if (id === '_outras') setOutras(true); else { onEscolher(id); setGeo(null); } }} />

      <div className="card p-4">
        <h2 className="text-[15px] font-bold text-foreground">Quanto vai plantar?</h2>
        <Tamanho valor={tamanho} unidade={campo ? 'ha' : tamanho === 1 ? 'canteiro' : 'canteiros'}
          sub={`${numeroBR(r.totalPlantas, 0)} plantas`}
          passo={campo ? passoArea : (n, s) => Math.max(1, Math.round(n) + s)}
          onMudar={(v) => mudar(chave, campo ? v : Math.max(1, Math.round(v)))} />
        {campo && (
          <Pressable onClick={() => setMapa(true)} className="min-h-11 mt-1 -mb-2 mx-auto px-3 flex items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
            <MapPin size={16} aria-hidden="true" /> Medir no mapa
          </Pressable>
        )}
      </div>

      <div className="card p-4" aria-live="polite">
        <p className="text-[14px] text-muted-foreground leading-snug">
          {perene ? 'Num ano com a planta produzindo cheio, já tirando o gasto do começo,' : `Num ciclo de ${media.tempo},`} {sobra ? 'sobra' : 'falta'}
        </p>
        <NumeroAnimado valor={Math.abs(r.lucro)} formatar={absoluto} duracao={0.4} className="block text-[32px] font-bold leading-tight tabular-nums"
          style={{ color: sobra ? 'var(--color-accent-700)' : 'var(--color-red-700)' }} />
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div><p className="text-[13px] text-muted-foreground">{perene ? 'Gasta para começar' : 'Gasta'}</p><p className="text-[17px] font-bold text-foreground tabular-nums">{inteiro(r.custoTotal)}</p></div>
          <div><p className="text-[13px] text-muted-foreground">Vende</p><p className="text-[17px] font-bold text-foreground tabular-nums">{inteiro(r.receita)}</p></div>
        </div>
        <div className="mt-3 pt-3 border-t border-border-button-default">
          <p className="text-[13px] text-muted-foreground leading-snug">Na média, {media.perene ? `somando os ${media.anos} anos` : 'replantando sempre'}, {media.porMes >= 0 ? 'sobra' : 'falta'}</p>
          <div className="grid grid-cols-2 gap-3 mt-1">
            {[['por mês', media.porMes], ['por ano', media.porAno]].map(([t, v]) => (
              <p key={t} className="text-[17px] font-bold tabular-nums" style={{ color: v >= 0 ? 'var(--color-accent-700)' : 'var(--color-red-700)' }}>
                {absoluto(v)} <span className="block text-[13px] font-normal text-muted-foreground">{t}</span>
              </p>
            ))}
          </div>
          <p className="text-[12.5px] text-muted-foreground mt-1 leading-snug">{media.quando.replace(/^./, c => c.toUpperCase())}. O dinheiro entra na colheita, não todo mês.</p>
        </div>
        <p className="text-[13.5px] text-muted-foreground mt-3 pt-3 border-t border-border-button-default leading-snug">
          {sobra
            ? <>Para não ter prejuízo, precisa vender <b className="text-foreground">{qtd(r.pontoEquilibrio)}</b> dos {qtd(r.producaoTotal)} esperados.</>
            : 'Do jeito que está, gasta mais do que vende. Veja os preços e os gastos abaixo.'}
        </p>
      </div>

      <p className="text-[13px] text-muted-foreground px-0.5 leading-snug">
        É uma estimativa. {usados.length > 0 && `Usa o preço que você pagou em ${usados.join(' e ')}. `}
        {temAjustes(ajustes) ? 'Usa também os números que você escreveu. ' : ''}O resto é a média de Mato Grosso de 2024/2025.
      </p>

      <div className="card overflow-hidden">
        <LinhaInicio Icon={SlidersHorizontal} titulo="Ajustar preços e gastos" sub={`Venda a ${fmtBRL(ajustes.precoVenda ?? cultura.venda.precoUnitario)} · ${reaisCurto(r.custoTotal)} de gasto`}
          aberto={aberto === 'ajustes'} onClick={() => abrir('ajustes')} />
        <Recolher aberto={aberto === 'ajustes'}>
          <AjustesConta key={culturaId} cultura={cultura} ajustes={ajustes} pagos={pagos} r={r} media={media} mudar={mudar} guardar={guardar} />
        </Recolher>
      </div>

      {r.projecaoMultiAno && (
        <div className="card overflow-hidden">
          <LinhaInicio Icon={CalendarRange} tom="blue" titulo="Ano a ano" aberto={aberto === 'anos'} onClick={() => abrir('anos')}
            sub={r.paybackAno ? `O gasto do começo se paga no ano ${r.paybackAno}` : 'O gasto do começo não se paga'} />
          <Recolher aberto={aberto === 'anos'}>
            <div className="border-t border-border-button-default divide-y divide-border-button-default px-3.5">
              {r.projecaoMultiAno.map(a => (
                <div key={a.ano} className="py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-[14.5px] font-bold text-foreground">Ano {a.ano}{a.ano === r.paybackAno && <span className="font-semibold" style={{ color: 'var(--color-accent-700)' }}> · já se pagou</span>}</p>
                    <p className="text-[12.5px] text-muted-foreground">Produz {Math.round(a.fator * 100)}% · vende {reaisCurto(a.receita)} · gasta {reaisCurto(a.custo)}</p>
                  </div>
                  <p className="text-right text-[15px] font-bold tabular-nums flex-shrink-0" style={{ color: a.lucro >= 0 ? 'var(--color-accent-700)' : 'var(--color-red-700)' }}>
                    {reaisCurto(a.lucro)}<span className="block text-[12px] font-normal text-muted-foreground">somando {reaisCurto(a.acumulado)}</span>
                  </p>
                </div>
              ))}
            </div>
          </Recolher>
        </div>
      )}

      <div className="card overflow-hidden">
        <LinhaInicio Icon={Target} tom="amber" titulo="Quero ganhar um valor certo" sub="Quanto precisa plantar para chegar lá" aberto={aberto === 'meta'} onClick={() => abrir('meta')} />
        <Recolher aberto={aberto === 'meta'}>
          <div className="border-t border-border-button-default p-3.5">
            <label className="block text-[13px] font-semibold text-foreground">Quero que sobre por mês, em média
              <input inputMode="decimal" value={meta} onChange={e => setMeta(e.target.value)} placeholder="5.000" className="w-full mt-1 px-3 min-h-12 rounded-xl text-[16px] font-semibold" />
            </label>
            {alvo > 0 && (
              <p className="text-[14.5px] text-foreground mt-2.5 leading-snug" aria-live="polite">
                {vezes == null ? 'Nesta conta não sobra dinheiro. Ajuste os preços e os gastos primeiro.'
                  : <>Precisa de cerca de <b>{campo ? `${numeroBR(tamanho * vezes, 2)} ha` : `${Math.ceil(tamanho * vezes)} ${Math.ceil(tamanho * vezes) === 1 ? 'canteiro' : 'canteiros'}`}</b>, com {numeroBR(r.totalPlantas * vezes, 0)} plantas.</>}
              </p>
            )}
          </div>
        </Recolher>
      </div>

      <div>
        <Pressable tecla tamanho="grande" onClick={criar} className="w-full rounded-2xl text-[15px] font-bold text-white" style={{ background: 'var(--color-accent-700)' }}>Criar este lote</Pressable>
        <p className="text-[13px] text-muted-foreground text-center mt-2.5">{!campo && tamanho > 1 ? 'O cadastro é de um canteiro por vez.' : 'Abre o cadastro já preenchido. Nada é salvo antes.'}</p>
      </div>

      <NovoCultivo aberta={outras} onFechar={() => setOutras(false)} onEscolher={(id) => { setOutras(false); setGeo(null); onEscolher(id); }} />
      {mapa && (
        <TalhaoMapEditor captureOnly centro={centro} talhao={{ nome: cultura.nome, ...(geo?.dados || {}) }} onClose={() => setMapa(false)}
          onSaved={(g) => {
            const area = Number(g.area_ha ?? g.area_gps_ha);
            if (!(area > 0)) return;
            setGeo({ area, dados: { latitude: g.latitude, longitude: g.longitude, geojson: g.geojson, area_gps_ha: g.area_gps_ha } });
            mudar('areaHa', area);
          }} />
      )}
    </div>
  );
}
