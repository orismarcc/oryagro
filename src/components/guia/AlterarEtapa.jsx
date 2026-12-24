/** Janela "Alterar" de uma etapa do guia: quanto usar, quando fazer, pular ou voltar ao original. */
import React, { useState } from 'react';
import { Loader2, RotateCcw, Ban } from 'lucide-react';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import { Escolha } from '../planejar/pecas';
import { levaSeguintes, partesDoTexto, podeMudarData, podePular } from '../../lib/guiaLote';
import { fmtBR } from '../../lib/recomendacao';

export default function AlterarEtapa({ etapa, onFechar, ...resto }) {
  return (
    <JanelaBaixo aberta={!!etapa} onFechar={onFechar} titulo="Alterar etapa">
      {etapa && <Campos key={etapa.chave} etapa={etapa} {...resto} />}
    </JanelaBaixo>
  );
}

function Campos({ etapa: e, dataOriginal, temSerie, temSeguintes, nomeLote, total, ocupado, onSalvar, onPular, onVoltar }) {
  const temDose = Boolean(e.dose && e.dose !== '—');
  const partes = partesDoTexto(e.dose);
  const [dose, setDose] = useState(temDose ? (partes ? partes.numero : e.dose) : '');
  const [data, setData] = useState(e.data);
  const [naSerie, setNaSerie] = useState('todas');
  const [junto, setJunto] = useState('uma');
  const doseNova = partes ? `${partes.antes}${dose.trim()}${partes.depois}` : dose.trim();
  const mudouDose = temDose && doseNova !== e.dose;
  const doseOk = !temDose || (partes ? /^\d+(?:[.,]\d+)*$/.test(dose.trim()) && parseFloat(dose.replace(',', '.')) > 0 : dose.trim().length > 0);
  const mudouData = podeMudarData(e) && !!data && data !== e.data;
  const obrigaJunto = levaSeguintes(e);
  const tot = temDose && doseOk ? total(doseNova) : null;
  const doseDoGuia = e.doseGuia ?? e.dose;
  const campo = 'w-full px-3 min-h-12 rounded-xl text-[16px] font-semibold text-foreground';
  const fundo = { background: 'var(--color-background-primary-default)', border: '1px solid var(--color-border-button-default)' };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div>
        <p className="text-[17px] font-bold text-foreground leading-snug">{e.etapa}</p>
        <p className="text-[13px] text-muted-foreground mt-0.5">Vale só para {nomeLote}.</p>
      </div>

      {temDose && (
        <div>
          <label className="block">
            <span className="block text-[14px] font-semibold text-foreground mb-1">Quanto usar</span>
            {partes ? (
              <span className="flex items-center gap-2 rounded-xl px-3 min-h-12" style={fundo}>
                {partes.antes.trim() && <span className="text-[14px] text-muted-foreground">{partes.antes}</span>}
                <input inputMode="decimal" value={dose} onChange={ev => setDose(ev.target.value.replace(/[^\d.,]/g, ''))}
                  className="border-0 bg-transparent p-0 text-[20px] font-bold text-foreground outline-none min-w-0" style={{ width: `${Math.max(3, dose.length + 1)}ch`, fontSize: 20 }} />
                <span className="text-[14px] text-muted-foreground flex-1 min-w-0">{partes.depois.trim()}</span>
              </span>
            ) : <textarea rows={2} value={dose} onChange={ev => setDose(ev.target.value)} className={`${campo} py-2.5 leading-snug`} style={fundo} />}
          </label>
          {tot && <p className="text-[14px] text-foreground mt-1.5">No lote todo: <b>{tot}</b></p>}
          {doseNova !== doseDoGuia && <p className="text-[13px] text-muted-foreground mt-1">No guia: {doseDoGuia}</p>}
          {mudouDose && temSerie && (
            <div className="mt-2.5"><Escolha rotulo="Onde usar a dose nova" valor={naSerie} onMudar={setNaSerie}
              opcoes={[{ id: 'todas', texto: 'Nas próximas também' }, { id: 'uma', texto: 'Só nesta' }]} /></div>
          )}
        </div>
      )}

      {podeMudarData(e) ? (
        <div>
          <label className="block">
            <span className="block text-[14px] font-semibold text-foreground mb-1">{e.tipo === 'colheita' ? 'Quando deve colher' : 'Quando fazer'}</span>
            <input type="date" value={data} onChange={ev => setData(ev.target.value)} className={campo} style={fundo} />
          </label>
          {e.tipo === 'colheita' && <p className="text-[13px] text-muted-foreground mt-1">É uma estimativa: pode colher antes ou depois.</p>}
          {data !== dataOriginal && <p className="text-[13px] text-muted-foreground mt-1">No guia: {fmtBR(dataOriginal)}</p>}
          {mudouData && obrigaJunto && <p className="text-[13px] text-muted-foreground mt-1.5">As etapas do campo andam junto, porque a planta só cresce lá depois do transplante.</p>}
          {mudouData && !obrigaJunto && temSeguintes && (
            <div className="mt-2.5"><Escolha rotulo="O que muda de dia" valor={junto} onMudar={setJunto}
              opcoes={[{ id: 'uma', texto: 'Só esta etapa' }, { id: 'todas', texto: 'As seguintes também' }]} /></div>
          )}
        </div>
      ) : <p className="text-[13px] text-muted-foreground">O dia do plantio se muda em Editar lote.</p>}

      {e.registroId && (mudouData || mudouDose) && <p className="text-[13px] text-muted-foreground">O que já está na Agenda muda junto.</p>}

      <Pressable tecla tamanho="grande" disabled={ocupado || !doseOk || !(mudouDose || mudouData)}
        onClick={() => onSalvar({
          ...(mudouDose ? { dose: doseNova } : {}), ...(mudouData ? { data } : {}),
        }, { naSerie: naSerie === 'todas', junto: obrigaJunto || junto === 'todas' })}
        className="w-full rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
        style={{ background: 'var(--color-accent-700)' }}>
        {ocupado ? <Loader2 size={18} className="animate-spin" /> : 'Salvar'}
      </Pressable>
      <div className="flex flex-wrap justify-center gap-x-6">
        {e.alterada && (
          <Pressable onClick={onVoltar} disabled={ocupado} className="min-h-11 flex items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
            <RotateCcw size={16} aria-hidden="true" /> Voltar ao original
          </Pressable>
        )}
        {podePular(e) && (
          <Pressable onClick={onPular} disabled={ocupado} className="min-h-11 flex items-center gap-1.5 text-[14px] font-bold" style={{ color: 'var(--color-red-700)' }}>
            <Ban size={16} aria-hidden="true" /> {e.registroId ? 'Pular e tirar da Agenda' : 'Pular esta etapa'}
          </Pressable>
        )}
      </div>
    </div>
  );
}
