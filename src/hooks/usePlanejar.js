/**
 * usePlanejar — ajustes de cada cultura (aparelho + banco) e os preços já pagos.
 * Sem sinal, o ajuste fica no aparelho e sobe na próxima vez que o Planejar abrir.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CULTURAS, CULTURAS_LIST } from '../data/culturas';
import { lerAjustes, precosPagos } from '../lib/planejar';
import * as guardar from '../lib/safeStorage';
import { loadEstoque } from './useGestao';
import { loadSimulacoes, salvarSimulacao } from './useSupabaseSync';

const chave = (id) => `sim_${id}`;
const PENDENTES = 'sim_pendentes';
const lerPendentes = () => { const p = guardar.getJSON(PENDENTES, []); return Array.isArray(p) ? p : []; };

const marcar = (id, pendente) => {
  const outros = lerPendentes().filter(x => x !== id);
  guardar.setJSON(PENDENTES, pendente ? [...outros, id] : outros);
};

// Só sai dos pendentes quando o banco confirma E nada mais novo foi escrito no aparelho.
async function gravar(id, valores) {
  const ok = await salvarSimulacao(id, valores);
  if (ok && JSON.stringify(guardar.getJSON(chave(id))) === JSON.stringify(valores)) marcar(id, false);
}

export function usePlanejar() {
  const [ajustes, setAjustes] = useState(() =>
    Object.fromEntries(CULTURAS_LIST.map(c => [c.id, lerAjustes(c, guardar.getJSON(chave(c.id)))])));
  const [insumos, setInsumos] = useState([]);
  const mexidas = useRef(new Set(lerPendentes())); // o que está no aparelho é mais novo que o banco
  const esperando = useRef(new Map());

  useEffect(() => {
    let cancel = false;
    lerPendentes().forEach(id => { if (CULTURAS[id]) gravar(id, lerAjustes(CULTURAS[id], guardar.getJSON(chave(id)))); });
    loadSimulacoes().then(salvas => {
      if (cancel || !salvas) return;
      setAjustes(a => ({ ...a, ...Object.fromEntries(Object.entries(salvas)
        .filter(([id]) => CULTURAS[id] && !mexidas.current.has(id))
        .map(([id, v]) => [id, lerAjustes(CULTURAS[id], v)])) }));
    });
    loadEstoque().then(es => { if (!cancel) setInsumos(es); }).catch(() => { /* sem sinal: usa a média */ });
    return () => { cancel = true; };
  }, []);

  // Saiu da tela com gravação na espera: grava já.
  useEffect(() => {
    const fila = esperando.current;
    return () => fila.forEach(({ timer, enviar }) => { clearTimeout(timer); enviar(); });
  }, []);

  const guardarAjustes = useCallback((id, novo) => {
    mexidas.current.add(id);
    setAjustes(a => ({ ...a, [id]: novo }));
    guardar.setJSON(chave(id), novo);
    marcar(id, true); // quem sair e voltar antes da gravação não recebe o valor velho do banco
    clearTimeout(esperando.current.get(id)?.timer);
    const enviar = () => { esperando.current.delete(id); gravar(id, novo); };
    esperando.current.set(id, { timer: setTimeout(enviar, 1200), enviar });
  }, []);

  const pagos = useMemo(() => Object.fromEntries(CULTURAS_LIST.map(c => [c.id, precosPagos(insumos, c)])), [insumos]);
  return { ajustes, pagos, guardarAjustes };
}
