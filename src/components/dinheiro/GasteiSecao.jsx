/**
 * GasteiSecao — "Quanto gastei?": o total com a barra, a conta de cada lote
 * (falta vender X para se pagar), parcelas que ainda vão vencer, para onde foi
 * o dinheiro (tipo e mês a mês) e, depois da 1ª venda, o que cada cultura deixou.
 */
import React from 'react';
import { Home } from 'lucide-react';
import ListaEscalonada, { ListaItem } from '../movimento/ListaEscalonada';
import NumeroAnimado from '../movimento/NumeroAnimado';
import ContasPagarCard from '../rateio/ContasPagarCard';
import { fmtBRL, getCultura } from '../finance/helpers';
import { contaPorCultura } from '../../lib/contaLote';
import DespesasCategoriasCard from './despesas/DespesasCategoriasCard';
import BarraConta from './BarraConta';
import ContaLote from './ContaLote';
import IconeCultura from '../IconeCultura';

const Titulo = ({ children }) => <h2 className="text-[15px] font-bold text-foreground px-1 mt-5 mb-2">{children}</h2>;

function PorCultura({ contas, comPeriodo }) {
  const linhas = contaPorCultura(contas);
  if (!linhas.length) return null;
  return (
    <>
      <Titulo>O que cada cultura deixou</Titulo>
      <div className="card px-4 py-1 divide-y divide-neutral-200">
        {linhas.map((l) => {
          const c = getCultura(l.culturaId);
          const canteiro = c?.tipo === 'canteiro';
          const unit = l.resultado <= 0 ? null : canteiro && l.porPlanta != null ? `${fmtBRL(l.porPlanta)} por planta`
            : l.porHa != null ? `${fmtBRL(l.porHa)} por hectare` : null;
          return (
            <div key={l.culturaId} className="flex items-center gap-3 py-3">
              <span className="text-[20px]" aria-hidden="true"><IconeCultura id={c?.id} /></span>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold text-foreground">{c?.nome || 'Cultura'}</p>
                <p className="text-[12px] text-muted-foreground">
                  vendeu {fmtBRL(l.vendido)}<br />gastou {fmtBRL(l.gasto)}{unit && <><br />{unit}</>}
                </p>
              </div>
              <p className="text-right text-[14px] font-bold tabular-nums"
                style={{ color: l.resultado >= 0 ? 'var(--color-accent-700)' : 'var(--color-orange-700)' }}>
                {l.resultado >= 0 ? 'sobrou' : 'falta'} {fmtBRL(Math.abs(l.resultado))}
              </p>
            </div>
          );
        })}
      </div>
      {comPeriodo && <p className="px-1 mt-1.5 text-[12px] text-muted-foreground">Só o período escolhido no filtro.</p>}
    </>
  );
}

export default function GasteiSecao({ filtro, botaoFiltro, geral, contas, despesas, semLote, nomeLote, lotePorId, rotuloPeriodo, versao, onAbrirLote }) {
  const foraDosTipos = contas.reduce((s, c) => s + c.insumos + c.maoObra, 0);
  return (
    <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      {botaoFiltro}

      <div className="card px-4 pt-3.5 pb-3.5 mt-3">
        <p className="text-[13px] text-muted-foreground">Gastei · {rotuloPeriodo}</p>
        <NumeroAnimado valor={geral.gasto} formatar={fmtBRL}
          className="block text-[30px] leading-tight font-bold text-foreground tabular-nums mb-2.5" />
        {geral.vendido > 0 && <p className="text-[13px] text-muted-foreground mb-1.5">Vendi <strong className="text-foreground">{fmtBRL(geral.vendido)}</strong></p>}
        <BarraConta conta={geral} alta />
      </div>

      {geral.gasto === 0 && geral.vendido === 0 && (
        <p className="text-[13px] text-muted-foreground text-center py-8">
          Nenhum gasto nem venda aqui. Os gastos entram pelo botão Anotar, em Compra.
        </p>
      )}

      {contas.length > 0 && (
        <>
          <Titulo>Conta de cada lote</Titulo>
          <ListaEscalonada className="flex flex-col gap-2.5">
            {contas.map((c, i) => (
              <ListaItem key={c.lote.id} indice={i}>
                <ContaLote conta={c} modo={filtro.modo} onAbrirLote={onAbrirLote} />
              </ListaItem>
            ))}
          </ListaEscalonada>
        </>
      )}
      {semLote > 0 && (
        <div className="card flex items-center gap-3 px-4 py-3.5 mt-2.5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-blue-50 text-blue-700"><Home size={19} aria-hidden="true" /></span>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold text-foreground">Gastos da propriedade</p>
            <p className="text-[12px] text-muted-foreground">Não são de um lote só</p>
          </div>
          <span className="text-[16px] font-bold text-foreground tabular-nums">{fmtBRL(semLote)}</span>
        </div>
      )}

      {/* as parcelas não seguem o filtro: só aparecem quando a tela mostra tudo */}
      {!(filtro.periodo || filtro.propriedade || filtro.cultura) && (
        <div className="mt-2.5"><ContasPagarCard lotePorId={lotePorId} versao={versao} todas /></div>
      )}

      {despesas.length > 0 && (
        <>
          <div className="mt-5" />
          <DespesasCategoriasCard despesas={despesas} nomeLote={nomeLote} rotuloPeriodo={rotuloPeriodo} />
          {foraDosTipos > 0.004 && (
            <p className="px-1 mt-2 text-[12px] text-muted-foreground leading-snug">
              Fora desta divisão: {fmtBRL(foraDosTipos)} de mão de obra e de produtos usados do estoque sem compra lançada.
            </p>
          )}
        </>
      )}

      <PorCultura contas={contas} comPeriodo={!!filtro.periodo} />
    </div>
  );
}
