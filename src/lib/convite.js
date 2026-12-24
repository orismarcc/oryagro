/**
 * Convite com nome: `/?convite=<código>`. O código fica guardado no aparelho até a
 * pessoa entrar, porque criar a conta passa pelo e-mail de confirmação e volta.
 * Quem abre o link vira a pessoa convidada (ver aceitar_convite no banco).
 */
import * as guardar from './safeStorage';

const PARAM = 'convite';
const GUARDADO = 'ory_convite';

export const codigoDoEndereco = (busca) => {
  const c = new URLSearchParams(busca).get(PARAM) || '';
  return /^[0-9a-f]{64}$/.test(c) ? c : null;
};
export const enderecoConvite = (codigo) => `${window.location.origin}/?${PARAM}=${codigo}`;

/** Voltou do e-mail de confirmação (lido antes de o Supabase tirar o `code`). */
export const voltouDoEmail = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code');

if (typeof window !== 'undefined') {
  const c = codigoDoEndereco(window.location.search);
  if (c) guardar.set(GUARDADO, c);
}
export const conviteGuardado = () => {
  const c = guardar.get(GUARDADO);
  return codigoDoEndereco(`${PARAM}=${c || ''}`);
};
export const esquecerConvite = () => guardar.remove(GUARDADO);

/** Tira o código do endereço sem mexer no resto (o Supabase ainda lê o `code`). */
export function limparEnderecoConvite() {
  const u = new URL(window.location.href);
  if (!u.searchParams.has(PARAM)) return;
  u.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
}

const MOTIVOS = {
  vencido: 'Este convite venceu. Peça outro a quem te mandou.',
  cancelado: 'Este convite foi trocado por outro. Peça o link novo a quem te mandou.',
  usado: 'Este convite já foi usado. Se foi você, é só entrar com seu e-mail e senha.',
  invalido: 'Este convite não vale mais. Peça outro a quem te mandou.',
  proprio: 'Este convite foi você quem criou. Mande o link para a pessoa abrir no celular dela.',
  ja_participa: 'Esta conta já participa de um desses lotes. O convite é para outra pessoa.',
};
export const motivoConvite = (situacao) => MOTIVOS[situacao] || 'Não consegui abrir o convite. Confira o sinal e tente de novo.';

/** "Abacaxi", "Abacaxi e Maracujá", "A, B e C" */
export const juntar = (nomes = []) => (nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`);

export const mensagemConvite = (nome, endereco) =>
  `Oi, ${nome}! Este é o seu convite para o OryAgro. Abra o link, crie sua conta e você já vê os seus lotes e as despesas:\n${endereco}\n\nO link é só seu e vale por 7 dias.`;

// ── Pessoa cadastrada só pelo nome ──
// `.invalid` nunca existe de verdade: ninguém recebe nem cria conta com ele.
const SEM_EMAIL = '@pendente.invalid';
export const emailProvisorio = () => `${crypto.randomUUID()}${SEM_EMAIL}`;
export const emailVisivel = (email) => (String(email || '').endsWith(SEM_EMAIL) ? '' : email || '');
