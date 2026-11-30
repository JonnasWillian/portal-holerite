import { useEffect, useState } from 'react';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; subdominio: string }
  | { tipo: 'nao-encontrado' }
  | { tipo: 'erro' };

/** Esqueleto: mostra em qual endereço de empresa a aplicação foi aberta (resolvido pela API). */
export function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  useEffect(() => {
    const controle = new AbortController();
    fetch('/api/contexto', { signal: controle.signal })
      .then(async (resposta) => {
        if (resposta.status === 404) return setEstado({ tipo: 'nao-encontrado' });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const { subdominio } = (await resposta.json()) as { subdominio: string };
        setEstado({ tipo: 'pronto', subdominio });
      })
      .catch((erro: unknown) => {
        if (controle.signal.aborted) return;
        console.error(erro);
        setEstado({ tipo: 'erro' });
      });
    return () => controle.abort();
  }, []);

  return (
    <main>
      <h1>Portal do colaborador</h1>
      {estado.tipo === 'carregando' && <p role="status">Carregando…</p>}
      {estado.tipo === 'pronto' && (
        <p>
          Endereço da empresa: <strong data-testid="subdominio">{estado.subdominio}</strong>
        </p>
      )}
      {estado.tipo === 'nao-encontrado' && <p role="alert">Endereço não encontrado.</p>}
      {estado.tipo === 'erro' && <p role="alert">Não foi possível carregar. Tente novamente mais tarde.</p>}
    </main>
  );
}
