/** RelatoriosSecao — os papéis para imprimir ou enviar: financeiro, crédito rural e planilha do contador. */
import React from 'react';
import { FileText, Landmark, Loader2, Table } from 'lucide-react';
import LinhaInicio from '../inicio/LinhaInicio';

const Girando = (p) => <Loader2 {...p} className="animate-spin" />;

export default function RelatoriosSecao({ gerandoPdf, onRelatorio, onCredito, onPlanilha, botaoFiltro, rotuloPeriodo }) {
  return (
    <div className="page-body pt-4 flex flex-col gap-2.5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 110px)' }}>
      <LinhaInicio className="card" Icon={gerandoPdf ? Girando : FileText} titulo="Relatório financeiro"
        sub="PDF com a conta de cada lote" onClick={gerandoPdf ? undefined : onRelatorio} />
      <LinhaInicio className="card" tom="blue" Icon={Landmark} titulo="Crédito rural"
        sub="PDF para banco ou cooperativa" onClick={onCredito} />
      <LinhaInicio className="card" tom="amber" Icon={Table} titulo="Planilha para o contador"
        sub={`Vendas e gastos · ${rotuloPeriodo}`} onClick={onPlanilha} />
      <p className="px-1 mt-2 text-[12.5px] text-muted-foreground">Escolha o que entra na planilha:</p>
      {botaoFiltro}
    </div>
  );
}
