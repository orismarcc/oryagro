import { describe, expect, it } from 'vitest';
import { situacaoDoLink } from './linkSenha';

describe('link de senha', () => {
  it('só vale quando o code foi trocado pela sessão', () => {
    expect(situacaoDoLink('', '')).toBeNull();
    expect(situacaoDoLink('?code=x', '')).toBeNull();
    expect(situacaoDoLink('?nova-senha=1&code=x', '?nova-senha=1')).toBe('ok');
    expect(situacaoDoLink('?nova-senha=1&code=x', '?nova-senha=1&code=x')).toBe('falhou');
    expect(situacaoDoLink('?nova-senha=1&error_code=otp_expired', '?nova-senha=1')).toBe('falhou');
    expect(situacaoDoLink('?nova-senha=1', '?nova-senha=1')).toBe('falhou');
  });
});
