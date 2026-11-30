/**
 * O funcionário entra com CPF ou matrícula (F-02), com ou sem pontos e traço. Se o texto, sem
 * pontuação, tiver 11 dígitos, também vale como CPF; a matrícula é comparada como foi digitada,
 * sem espaços nas pontas.
 */
export interface Identificador {
  cpf: string | null;
  matricula: string;
}

export function normalizarIdentificador(texto: string): Identificador | null {
  const matricula = texto.trim();
  if (!matricula || matricula.length > 40) return null;
  const digitos = matricula.replace(/[.\-\s]/g, '');
  return { cpf: /^\d{11}$/.test(digitos) ? digitos : null, matricula };
}

/** RH entra com e-mail (R-01), guardado sempre em minúsculas. */
export function normalizarEmail(texto: string): string | null {
  const email = texto.trim().toLowerCase();
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}
