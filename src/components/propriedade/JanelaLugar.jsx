/**
 * JanelaLugar — onde fica a propriedade (GPS ou à mão). É a base da previsão do
 * tempo e da irrigação: todo lote sem terreno desenhado usa este ponto.
 */
import React, { useState } from 'react';
import { Crosshair, Loader2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { updatePropriedadeLocal } from '../../hooks/useSupabaseSync';
import { isValidLatLng } from '../../lib/geo';
import JanelaBaixo from '../movimento/JanelaBaixo';
import Pressable from '../movimento/Pressable';

export default function JanelaLugar({ aberta, propriedade, onFechar, onSalvo }) {
  return (
    <JanelaBaixo aberta={aberta} onFechar={onFechar} titulo="Lugar da propriedade">
      <Campos propriedade={propriedade} onSalvo={onSalvo} />
    </JanelaBaixo>
  );
}

function Campos({ propriedade, onSalvo }) {
  const toast = useToast();
  const [lat, setLat] = useState(propriedade.latitude != null ? String(propriedade.latitude) : '');
  const [lon, setLon] = useState(propriedade.longitude != null ? String(propriedade.longitude) : '');
  const [procurando, setProcurando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const la = parseFloat(lat.replace(',', '.')), lo = parseFloat(lon.replace(',', '.'));

  const usarGps = () => {
    if (!navigator.geolocation) { toast.error('Este aparelho não tem GPS disponível.'); return; }
    setProcurando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProcurando(false);
        setLat(pos.coords.latitude.toFixed(6));
        setLon(pos.coords.longitude.toFixed(6));
        toast.success('Achei o lugar. Agora toque em Salvar.');
      },
      () => { setProcurando(false); toast.error('Não consegui achar o lugar. Veja se a localização está ligada.'); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      await updatePropriedadeLocal(propriedade.id, { latitude: la, longitude: lo });
      toast.success('Lugar salvo.');
      onSalvo({ id: propriedade.id, latitude: la, longitude: lo });
    } catch {
      toast.error('Não consegui salvar. Tente de novo.');
      setSalvando(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 pt-1 pb-2">
      <p className="text-[14px] text-muted-foreground">Serve para a previsão do tempo e a irrigação dos lotes. O mais fácil é estar no sítio e tocar no botão:</p>
      <Pressable tamanho="grande" onClick={usarGps} disabled={procurando}
        className="card tecla-cartao flex items-center justify-center gap-2 text-[15px] font-bold" style={{ color: 'var(--color-accent-700)' }}>
        {procurando ? <Loader2 size={18} className="animate-spin" /> : <Crosshair size={18} aria-hidden="true" />} Estou no sítio agora
      </Pressable>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="text-[13px] font-semibold text-foreground">Latitude
          <input value={lat} onChange={e => setLat(e.target.value)} placeholder="-10.6436" className="w-full mt-1 px-3 py-3 rounded-xl text-[16px] font-normal" />
        </label>
        <label className="text-[13px] font-semibold text-foreground">Longitude
          <input value={lon} onChange={e => setLon(e.target.value)} placeholder="-51.5698" className="w-full mt-1 px-3 py-3 rounded-xl text-[16px] font-normal" />
        </label>
      </div>
      <Pressable tecla tamanho="grande" onClick={salvar} disabled={salvando || !isValidLatLng(la, lo)}
        className="mt-1 rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
        style={{ background: 'var(--color-accent-700)' }}>
        {salvando && <Loader2 size={17} className="animate-spin" />} Salvar lugar
      </Pressable>
    </div>
  );
}
