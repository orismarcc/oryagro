/** ReceberSecao — "Quanto vou receber?": o que já vendeu, o que falta receber e a previsão das colheitas. */
import React from 'react';
import { HandCoins } from 'lucide-react';
import LinhaInicio from '../inicio/LinhaInicio';
import { fmtBRL } from '../finance/helpers';
import ProjecoesPainel from './ProjecoesPainel';

export default function ReceberSecao({ vendido, aReceber, onAbrirVendas }) {
  return (
    <div className="page-body pt-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      {vendido > 0 ? (
        <LinhaInicio className="card mb-5" Icon={HandCoins} titulo={`Já vendi ${fmtBRL(vendido)}`}
          sub={aReceber === null ? 'Não consegui ver o que falta receber' : aReceber > 0 ? `${fmtBRL(aReceber)} ainda a receber · ver compradores` : 'Compradores e vendas'} onClick={onAbrirVendas} />
      ) : (
        <div className="card flex items-center gap-3 px-3.5 py-3 mb-5">
          <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-accent-50 text-accent-700"><HandCoins size={19} aria-hidden="true" /></span>
          <div className="flex-1 min-w-0">
            <p className="text-[14.5px] font-bold text-foreground">Ainda não vendeu nada</p>
            <p className="text-[12px] text-muted-foreground leading-snug mt-0.5">Quando vender, anote no lote, em Dinheiro. Abaixo, a previsão das colheitas.</p>
          </div>
        </div>
      )}
      <ProjecoesPainel />
    </div>
  );
}
