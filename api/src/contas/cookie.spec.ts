import { describe, expect, it } from 'vitest';
import { lerCookie } from './cookie.js';

describe('lerCookie', () => {
  it('acha o cookie pelo nome exato entre outros', () => {
    expect(lerCookie('a=1; __Host-sessao=abc_DEF-1; b=2', '__Host-sessao')).toBe('abc_DEF-1');
  });

  it.each([undefined, '', 'outro=1', '__Host-sessaoX=1', '__Host-sessao=', 'sem-igual'])('sem o cookie em %j → null', (cabecalho) => {
    expect(lerCookie(cabecalho, '__Host-sessao')).toBeNull();
  });
});
