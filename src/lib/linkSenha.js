/**
 * Link "Esqueci a senha": volta para `/?nova-senha=1&code=…`. O Supabase troca o
 * code pela sessão e só então o tira do endereço; se o code continua lá (ou nem
 * veio), o link venceu ou foi aberto em outro aparelho.
 */
const PARAM = 'nova-senha';
const inicial = typeof window === 'undefined' ? '' : window.location.search; // lido antes de o Supabase mexer no endereço

export function situacaoDoLink(antes, agora) {
  const a = new URLSearchParams(antes);
  if (!a.has(PARAM)) return null;
  return a.has('code') && !new URLSearchParams(agora).has('code') ? 'ok' : 'falhou';
}

export const enderecoNovaSenha = () => `${window.location.origin}/?${PARAM}=1`;

let lido; // o endereço é limpo na 1ª leitura; as próximas repetem a resposta

/** Chamar depois de `getSession()`. Limpa o endereço para um recarregar não repetir. */
export function lerLinkSenha() {
  if (lido !== undefined) return lido;
  lido = situacaoDoLink(inicial, window.location.search);
  if (lido) window.history.replaceState(window.history.state, '', window.location.pathname);
  return lido;
}
