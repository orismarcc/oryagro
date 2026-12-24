import { useEffect, useRef } from 'react';
import { voltar, PRIORIDADE } from '../lib/voltar';

/**
 * Liga o botão "voltar" do celular a esta tela, seção ou janela.
 *   useVoltar(aberta, fechar);                                  // janela
 *   useVoltar(!!secao, () => abrir(null), { tipo: 'secao' });   // seção dentro da tela
 * `niveis`: quantos toques em voltar faltam até ela fechar (0 = desligado).
 */
export function useVoltar(ativo, fn, { tipo = 'janela', niveis = 1 } = {}) {
  const n = ativo ? niveis : 0;
  const ligado = n > 0;
  const camada = useRef(null);
  const atual = useRef(fn);

  useEffect(() => { atual.current = fn; });
  useEffect(() => {
    const historico = voltar(); // mesmo desligado: recolhe passos que sobraram de um recarregar
    if (!ligado) return undefined;
    const c = historico.entrar({ fn: () => atual.current?.(), prioridade: PRIORIDADE[tipo] });
    camada.current = c;
    return () => { camada.current = null; c.sair(); };
  }, [ligado, tipo]);
  useEffect(() => { if (n > 0) camada.current?.mudar({ niveis: n }); }, [n]);
}
