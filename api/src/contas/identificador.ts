/**
 * O funcionário entra com CPF, matrícula ou e-mail (F-02; e-mail aprovado em 2026-11-29).
 * - Com @, o texto é e-mail e só e-mail (a matrícula não pode ter @), sem diferenciar maiúsculas.
 * - Sem @: se o texto, sem pontuação, tiver 11 dígitos, também vale como CPF; a matrícula é
 *   comparada como foi digitada, sem espaços nas pontas.
 */
export type Identificador =
  | { email: string; cpf: null; matricula: null }
  | { email: null; cpf: string | null; matricula: string };

export function normalizarIdentificador(texto: string): Identificador | null {
  if (texto.includes('@')) {
    const email = normalizarEmail(texto);
    return email ? { email, cpf: null, matricula: null } : null;
  }
  const matricula = texto.trim();
  if (!matricula || matricula.length > 40) return null;
  const digitos = matricula.replace(/[.\-\s]/g, '');
  return { email: null, cpf: /^\d{11}$/.test(digitos) ? digitos : null, matricula };
}

/** RH entra com e-mail (R-01), guardado sempre em minúsculas. */
export function normalizarEmail(texto: string): string | null {
  const email = texto.trim().toLowerCase();
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}
