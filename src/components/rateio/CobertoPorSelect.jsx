/**
 * CobertoPorSelect — numa parte PENDENTE: quem pagou no lugar do sócio.
 * Ninguém ainda · um sócio · os outros dividiram igual. Enquanto pendente, o
 * sócio fica devendo esse valor a quem cobriu (até a quitação).
 */
import React from 'react';

const TODOS = '__outros';

export default function CobertoPorSelect({ membroId, cobertoPor = [], socios = [], pagadorNome = null, onChange, className = '' }) {
  const outros = socios.filter(s => s.id !== membroId);
  if (!outros.length) return null;
  const ids = (cobertoPor || []).filter(Boolean);
  const valor = !ids.length ? '' : ids.length === 1 ? ids[0] : TODOS;

  const escolher = (v) => onChange(v === '' ? [] : v === TODOS ? outros.map(s => s.id) : [v]);

  return (
    <select value={valor} onChange={e => escolher(e.target.value)} aria-label="Quem pagou esta parte"
      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold bg-white ${className}`}
      style={{ borderColor: 'var(--color-neutral-300)', color: 'var(--color-neutral-600)' }}>
      <option value="">{pagadorNome ? `Pago por: ${pagadorNome} (pagou a despesa)` : 'Pago por: ninguém ainda'}</option>
      {outros.map(s => <option key={s.id} value={s.id}>Pago por: {s.nome}</option>)}
      {outros.length > 1 && <option value={TODOS}>Pago por: os outros, dividido igual</option>}
    </select>
  );
}
