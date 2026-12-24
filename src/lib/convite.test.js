import { describe, expect, it } from 'vitest';
import { codigoDoEndereco, emailProvisorio, emailVisivel, juntar, motivoConvite } from './convite';

describe('convite', () => {
  const c = 'a1'.repeat(32);
  it('só aceita um código inteiro', () => {
    expect(codigoDoEndereco(`?convite=${c}`)).toBe(c);
    expect(codigoDoEndereco(`?code=x&convite=${c}`)).toBe(c);
    expect(codigoDoEndereco('?convite=<script>')).toBe(null);
    expect(codigoDoEndereco('')).toBe(null);
  });
  it('junta os nomes dos lotes', () => {
    expect([juntar([]), juntar(['A']), juntar(['A', 'B']), juntar(['A', 'B', 'C'])]).toEqual(['', 'A', 'A e B', 'A, B e C']);
  });
  it('e-mail provisório não aparece para ninguém', () => {
    expect(emailVisivel(emailProvisorio())).toBe('');
    expect(emailVisivel('ori@x.com')).toBe('ori@x.com');
  });
  it('sem resposta do banco não culpa o convite', () => expect(motivoConvite(undefined)).toMatch(/sinal/));
});
