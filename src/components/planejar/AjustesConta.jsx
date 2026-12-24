/**
 * AjustesConta — preços e gastos da conta, em grupos que abrem um de cada vez.
 * Tudo por hectare (ou por canteiro); o total de cada grupo aparece na linha dele.
 */
import React, { useState } from 'react';
import { Clock, Fence, HandCoins, Ruler, Sprout, Users } from 'lucide-react';
import { limparAjustes, numeroBR, padroesDaConta, reaisCurto, tempoPadrao, temAjustes } from '../../lib/planejar';
import LinhaInicio from '../inicio/LinhaInicio';
import Recolher from '../inicio/Recolher';
import Pressable from '../movimento/Pressable';
import { CampoNumero } from './pecas';

const soUnidade = (u) => String(u || '').replace(/\s*\/.*$/, '');

export default function AjustesConta({ cultura, ajustes, pagos, r, media, mudar, guardar }) {
  const [grupo, setGrupo] = useState('venda');
  const [confirmar, setConfirmar] = useState(false);
  const campo = cultura.tipo === 'campo';
  const ins = cultura.insumos;
  const padrao = padroesDaConta(cultura);
  const area = campo ? r.areaHa : r.canteiros;
  const porArea = area > 0 ? r.escala / area : 1; // o padrão acompanha quantas plantas cabem
  const por = campo ? 'por hectare' : 'por canteiro';
  const custo = (...nomes) => r.composicaoCustos.filter(c => nomes.includes(c.name)).reduce((s, c) => s + c.value, 0);
  const total = (...nomes) => { const v = custo(...nomes); return v > 0 ? `${reaisCurto(v)} no total` : 'Sem gasto'; };

  const num = (chave, rotulo, extra = {}) => (
    <CampoNumero key={chave} rotulo={rotulo} valor={ajustes[chave]} padrao={padrao[chave]} onMudar={(v) => mudar(chave, v)} {...extra} />
  );
  const preco = (chave, rotulo, un) => {
    const pago = ajustes[chave] == null ? pagos[chave] : null;
    return num(chave, rotulo, { prefixo: 'R$', sufixo: un, padrao: pagos[chave]?.valor ?? padrao[chave], nota: pago ? 'O que você pagou' : undefined });
  };
  const produto = (chave, chavePreco, nome) => {
    const usual = (padrao[chave] || 0) * porArea;
    const { min, max } = ins[chave] || {};
    const v = ajustes[chave];
    const fora = v > 0 && max > 0 && (v < min * porArea || v > max * porArea);
    const un = soUnidade(ins[chave]?.unidade);
    return (
      <div key={chave}>
        <p className="text-[14px] font-bold text-foreground mb-1.5">{nome}</p>
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {num(chave, `Quanto, ${por}`, { sufixo: un, padrao: usual,
            alerta: fora ? `O comum é de ${numeroBR(min * porArea, 0)} a ${numeroBR(max * porArea, 0)} ${un}` : undefined })}
          {preco(chavePreco, 'Preço', 'o kg')}
        </div>
      </div>
    );
  };

  const v = cultura.venda;
  const tempo = tempoPadrao(cultura);
  const grupos = [
    { id: 'venda', Icon: HandCoins, titulo: 'Venda e colheita', sub: `${reaisCurto(r.receita)} de venda`, corpo: (
      <div className="grid grid-cols-2 gap-2.5 items-start">
        {num('precoVenda', 'Preço de venda', { prefixo: 'R$', sufixo: `o ${soUnidade(v.unidade).replace(/\s*\(.*$/, '')}` })}
        {r.producaoModelo === 'planta' && num('producaoKgPorPlanta', 'Cada planta dá', { sufixo: 'kg', padrao: r.kgPorPlantaPadrao })}
        {campo && r.producaoModelo !== 'planta' && v.producaoKgPorHa && num('producaoKgPorHa', 'Cada hectare dá', { sufixo: 'kg', padrao: v.producaoKgPorHa })}
        {v.producaoBase != null && num('producaoBase', 'Cada canteiro dá', { padrao: v.producaoBase * porArea })}
        {num('sobrevivencia', 'De cada 100, vende', { nota: 'O resto se perde' })}
      </div>
    ) },
    { id: 'tempo', Icon: Clock, tom: 'blue', titulo: 'Tempo e produção', sub: media.quando.replace(/^./, c => c.toUpperCase()), corpo: tempo.perene ? (
      <>
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {num('vidaAnos', 'Fica na terra por', { sufixo: 'anos', padrao: tempo.anos, nota: 'Até 12 anos' })}
        </div>
        <p className="text-[13px] text-muted-foreground mt-3 mb-2 leading-snug">Quanto a planta produz em cada ano. 100% é a produção cheia.</p>
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {r.projecaoMultiAno.slice(0, 6).map(a => num(`prod${a.ano}`, `Ano ${a.ano}`, { sufixo: '%', padrao: Math.round(a.fator * 100) }))}
        </div>
      </>
    ) : (
      <div className="grid grid-cols-2 gap-2.5 items-start">
        {num('cicloTempo', 'Do plantio ao fim', { sufixo: tempo.un, padrao: tempo.n, nota: 'Até a última colheita' })}
        {num('pausaDias', 'Preparo da terra', { sufixo: 'dias', padrao: tempo.pausa, nota: 'Até plantar de novo' })}
      </div>
    ) },
    { id: 'espaco', Icon: Ruler, tom: 'blue', titulo: 'Espaço entre as plantas', sub: `${numeroBR(r.totalPlantas, 0)} plantas`, corpo: (
      <div className="grid grid-cols-2 gap-2.5 items-start">
        {!campo && num('comprimento', 'Comprimento', { sufixo: 'm' })}
        {!campo && num('largura', 'Largura', { sufixo: 'm' })}
        {num('espacamentoLinhas', r.fileiraDupla ? 'Entre as ruas' : 'Entre as linhas', { sufixo: 'm' })}
        {num('espacamentoPlantas', 'Entre as plantas', { sufixo: 'm' })}
        {cultura.fileiraDupla && num('entreLinhasDupla', 'Entre as linhas da dupla', { sufixo: 'm', nota: '0 = fileira simples' })}
      </div>
    ) },
    { id: 'adubo', Icon: Sprout, titulo: 'Mudas, adubo e calcário', sub: total('Calcário', 'Esterco', 'NPK', 'Ureia', 'Nitrato de cálcio', 'Sementes/Mudas', 'Mulching'), corpo: (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {preco('precoSementes', /muda/i.test(ins.sementes.unidade) ? 'Preço da muda' : /maniva/i.test(ins.sementes.unidade) ? 'Preço da maniva' : 'Preço da semente', 'cada')}
          {!campo && ins.mulching?.multiplicador > 0 && preco('precoMulching', 'Plástico do canteiro', 'o m²')}
        </div>
        {produto('calcareo', 'precoCalcareo', 'Calcário')}
        {produto('esterco', 'precoEsterco', 'Esterco')}
        {produto('npk', 'precoNPK', `NPK ${ins.npk.formula}`)}
        {produto('ureia', 'precoUreia', 'Ureia')}
        {ins.nitratoCalcio && produto('nitratoCalcio', 'precoNitratoCa', 'Nitrato de cálcio')}
      </div>
    ) },
    cultura.espaldeira && { id: 'estacas', Icon: Fence, tom: 'amber', titulo: 'Estacas e arame', sub: total('Estacas', 'Arame'), corpo: (
      <>
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {num('comprimentoLinha', 'Tamanho da linha', { sufixo: 'm', padrao: Math.round(r.comprimentoLinha || 0) })}
          {num('espEstaca', 'Entre as estacas', { sufixo: 'm', padrao: cultura.espaldeira.espacamentoMourao || 5 })}
          {num('valorEstaca', 'Preço da estaca', { prefixo: 'R$', padrao: ins.mouroes?.precoUnitario || 18 })}
          {ins.arame && num('arameKg', 'Arame, por hectare', { sufixo: 'kg', padrao: ins.arame.padrao * porArea })}
          {ins.arame && num('precoArame', 'Preço do arame', { prefixo: 'R$', sufixo: 'o kg', padrao: ins.arame.precoUnitario || 12 })}
        </div>
        <p className="text-[13px] text-muted-foreground mt-2.5">{numeroBR(r.numLinhas, 0)} linhas e {numeroBR(r.estacas, 0)} estacas.</p>
      </>
    ) },
    { id: 'gastos', Icon: Users, tom: 'purple', titulo: 'Mão de obra e outros', sub: total('Mão de Obra', 'Embalagem', 'Transporte', 'Defensivos', 'Energia'), corpo: (
      <>
        {num('maoObraMes', 'Mão de obra, por mês', { prefixo: 'R$', nota: `${reaisCurto(custo('Mão de Obra'))} ${tempo.perene ? 'por ano' : 'no ciclo'}, igual para qualquer tamanho de área` })}
        <p className="text-[13px] text-muted-foreground mt-4 mb-2">Os outros são {por}.</p>
        <div className="grid grid-cols-2 gap-2.5 items-start">
          {num('custoTransporte', 'Frete', { prefixo: 'R$' })}
          {num('custoEmbalagem', 'Embalagem', { prefixo: 'R$' })}
          {num('custoDefensivos', 'Remédio para praga', { prefixo: 'R$' })}
          {num('custoEnergia', 'Energia e água', { prefixo: 'R$' })}
        </div>
      </>
    ) },
  ].filter(Boolean);

  return (
    <div className="border-t border-border-button-default">
      <p className="text-[13px] text-muted-foreground px-3.5 pt-3 pb-1 leading-snug">O que está em cinza a conta já usa. Escreva só o que for diferente para você.</p>
      <div className="divide-y divide-border-button-default">
        {grupos.map(g => (
          <div key={g.id}>
            <LinhaInicio Icon={g.Icon} tom={g.tom} titulo={g.titulo} sub={g.sub} aberto={grupo === g.id} onClick={() => setGrupo(x => (x === g.id ? null : g.id))} />
            <Recolher aberto={grupo === g.id}><div className="px-3.5 pb-4 pt-0.5">{g.corpo}</div></Recolher>
          </div>
        ))}
      </div>
      {temAjustes(ajustes) && (
        <div className="border-t border-border-button-default px-3.5 py-2">
          {confirmar ? (
            <div className="py-1.5">
              <p className="text-[14px] text-foreground mb-2">Apagar os números que você escreveu nesta cultura? Não tem volta.</p>
              <div className="flex gap-2.5">
                <Pressable tamanho="grande" onClick={() => setConfirmar(false)} className="card tecla-cartao flex-1 text-[14.5px] font-bold text-foreground">Manter</Pressable>
                <Pressable tamanho="grande" onClick={() => { setConfirmar(false); guardar(limparAjustes(ajustes)); }}
                  className="flex-1 rounded-2xl text-[14.5px] font-bold text-white" style={{ background: 'var(--color-red-700)' }}>Apagar</Pressable>
              </div>
            </div>
          ) : (
            <Pressable onClick={() => setConfirmar(true)} className="min-h-11 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}>Voltar tudo ao padrão</Pressable>
          )}
        </div>
      )}
    </div>
  );
}
