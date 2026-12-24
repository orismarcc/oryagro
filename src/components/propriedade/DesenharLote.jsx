/**
 * DesenharLote — marca no mapa o terreno de um lote já cadastrado. O editor só
 * devolve o desenho; quem grava é aqui, porque a área medida pode ser diferente da
 * cadastrada e ela entra nas contas de adubo e custo: nunca troca sem perguntar.
 */
import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CULTURAS } from '../../data/culturas';
import { useToast } from '../../context/ToastContext';
import { updateLoteGeo } from '../../hooks/useSupabaseSync';
import { areaDiferente } from '../../lib/mapaSitio';
import TalhaoMapEditor from '../TalhaoMapEditor';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';
import IconeCultura from '../IconeCultura';

const fmtHa = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ha`;

/** `lotes` = os que faltam desenhar. Com um só, abre direto no mapa. */
export default function DesenharLote({ lotes, centro, onFechar, onSalvo }) {
  const toast = useToast();
  const [lote, setLote] = useState(lotes.length === 1 ? lotes[0] : null);
  const [feito, setFeito] = useState(null); // desenho pronto, esperando gravar
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);
  const recebeu = useRef(false); // o editor chama onClose logo depois de entregar o desenho

  const gravar = async (dados, usarAreaDoMapa) => {
    const { area_ha: medida, ...geo } = dados;
    const semArea = !(parseFloat(lote.area_ha) > 0);
    setSalvando(true);
    setErro(false);
    try {
      const r = await updateLoteGeo(lote.id, usarAreaDoMapa || semArea ? { ...geo, area_ha: medida } : geo);
      if (r?._queued) toast.warning('Sem sinal: guardei no aparelho e envio quando a internet voltar.');
      else toast.success('Desenho salvo.');
      onSalvo(lote.id, r);
    } catch {
      setErro(true);
      setSalvando(false);
    }
  };

  const receber = (dados) => {
    recebeu.current = true;
    setFeito(dados);
    if (!areaDiferente(lote, dados.area_ha)) gravar(dados, false);
  };

  if (lote && !feito) {
    return (
      <TalhaoMapEditor talhao={{ nome: lote.nome, geojson: lote.geojson, latitude: lote.latitude, longitude: lote.longitude }}
        centro={centro} captureOnly avisar={false} onSaved={receber} onClose={() => { if (!recebeu.current) onFechar(); }} />
    );
  }

  const perguntar = feito && areaDiferente(lote, feito.area_ha);
  // Fechar sem escolher não joga o desenho fora: grava com a área que já valia.
  const fechar = () => { if (salvando) return; if (perguntar && !erro) gravar(feito, false); else onFechar(); };

  return (
    <JanelaBaixo aberta={!feito || !!perguntar || erro} onFechar={fechar}
      titulo={!feito ? 'Qual lote desenhar?' : perguntar ? 'Qual é a área certa?' : 'Não consegui salvar'}>
      {!feito ? lotes.map(l => (
        <Pressable key={l.id} tamanho="grande" onClick={() => setLote(l)}
          className="w-full flex items-center gap-3 px-1 text-left text-[15px] font-semibold text-foreground">
          <span className="text-[20px]" aria-hidden="true"><IconeCultura id={l.cultura_id} /></span> {l.nome}
        </Pressable>
      )) : (
        <div className="pt-1 pb-2">
          {perguntar && (
            <p className="text-[14px] text-muted-foreground leading-relaxed">
              No cadastro, <strong className="text-foreground">{lote.nome}</strong> tem {fmtHa(lote.area_ha)}. O desenho mediu {fmtHa(feito.area_ha)}.
              A área entra nas contas de adubo e de custo. O desenho fica salvo nos dois casos.
            </p>
          )}
          {erro && <p className="text-[13.5px] font-semibold mt-2" style={{ color: 'var(--color-red-700)' }}>Não consegui salvar o desenho. Toque para tentar de novo.</p>}
          <div className="flex flex-col gap-2.5 mt-4">
            <Pressable tamanho="grande" onClick={() => gravar(feito, false)} disabled={salvando}
              className="card tecla-cartao text-[15px] font-bold text-foreground flex items-center justify-center gap-2">
              {salvando && <Loader2 size={17} className="animate-spin" />} {perguntar ? `Continuar com ${fmtHa(lote.area_ha)}` : 'Tentar de novo'}
            </Pressable>
            {perguntar && (
              <Pressable tamanho="grande" onClick={() => gravar(feito, true)} disabled={salvando}
                className="card tecla-cartao text-[15px] font-bold text-foreground">Usar {fmtHa(feito.area_ha)} do desenho</Pressable>
            )}
          </div>
        </div>
      )}
    </JanelaBaixo>
  );
}
