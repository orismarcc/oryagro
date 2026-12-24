/**
 * CartaoLote — o lote na tela da propriedade: caminho até a colheita e UM aviso,
 * o mais urgente, vindo dos agendamentos do produtor (não de previsão).
 */
import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Sprout } from 'lucide-react';
import { resumoAgendados, hojeLocalISO } from '../../hooks/useAtividades';
import { CULTURAS } from '../../data/culturas';
import { ehPerene } from '../../lib/safra';
import { resolveLifecycle } from '../../lib/lifecycle';
import { resumoCaminho } from '../../lib/caminhoLote';
import CaminhoPlanta from '../lote/CaminhoPlanta';
import Pressable from '../movimento/Pressable';
import { ListaItem } from '../movimento/ListaEscalonada';
import IconeCultura from '../IconeCultura';

const fmt = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

function avisoDo(lote, atividades, prontoParaColheita) {
  if (lote.status === 'concluido') return { texto: 'Concluído', cor: 'var(--color-neutral-600)', Icon: CheckCircle2 };
  if (!atividades) return null;
  const { atrasadas, hoje } = resumoAgendados(atividades);
  if (atrasadas > 0) return { texto: atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`, cor: 'var(--color-red-700)', Icon: AlertCircle };
  if (hoje) return { texto: 'Tem tarefa hoje', cor: 'var(--color-orange-700)', Icon: Clock };
  if (prontoParaColheita) return { texto: 'Pode colher', cor: 'var(--color-orange-700)', Icon: Sprout };
  return { texto: 'Em dia', cor: 'var(--color-accent-700)', Icon: CheckCircle2 };
}

export default function CartaoLote({ lote, onSelect, indice = 0, atividades = null }) {
  const cultura = CULTURAS[lote.cultura_id];
  if (!cultura) return null;
  const lc = resolveLifecycle(lote, cultura);
  const caminho = resumoCaminho(lc, { dataPlantio: lote.data_plantio, hoje: hojeLocalISO(), concluido: lote.status === 'concluido' });
  const aviso = avisoDo(lote, atividades, lc?.prontoParaColheita);
  const resumo = [
    ehPerene(lote) && Number(lote.safra_numero) > 1 ? `Safra ${lote.safra_numero}` : null,
    lote.total_plantas > 0 ? `${fmt(lote.total_plantas)} plantas` : null,
    lote.area_ha ? `${fmt(lote.area_ha)} ha`
      : lote.comprimento_m && lote.largura_m ? `${lote.comprimento_m}×${lote.largura_m} m` : null,
  ].filter(Boolean).join(' · ');

  return (
    <ListaItem indice={indice} className="flex">
      <Pressable onClick={() => onSelect(lote)} className="card tecla-cartao flex-1 min-w-0 p-3.5 text-left">
        <span className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center text-[22px] flex-shrink-0"
            style={{ background: `color-mix(in srgb, ${cultura.cor} 14%, transparent)` }} aria-hidden="true"><IconeCultura id={cultura.id} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-[16px] font-bold text-foreground leading-snug">{lote.nome}</span>
            {resumo && <span className="block text-[12.5px] text-muted-foreground">{resumo}</span>}
          </span>
          {aviso && (
            <span className="flex items-center gap-1 text-[12.5px] font-bold flex-shrink-0" style={{ color: aviso.cor }}>
              <aviso.Icon size={15} aria-hidden="true" /> {aviso.texto}
            </span>
          )}
        </span>
        {caminho && (
          <span className="block mt-3">
            <CaminhoPlanta mini caminho={caminho} cor={cultura.cor} culturaId={cultura.id} />
            <span className="flex flex-wrap justify-between gap-x-3 mt-1 text-[12.5px]">
              <span className="font-semibold text-foreground">{caminho.fase}</span>
              {caminho.falta && <span className="text-muted-foreground">{caminho.falta}</span>}
            </span>
          </span>
        )}
      </Pressable>
    </ListaItem>
  );
}
