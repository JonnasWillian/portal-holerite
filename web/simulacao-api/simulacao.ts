/**
 * Simulação da API (T6), no contrato de api/openapi.yaml, para a interface andar em paralelo com a
 * T3 e a T4. Liga com API_SIMULADA=1 no servidor de desenvolvimento do Vite; sem ela, o Vite
 * encaminha /api para a API real (API_URL). A interface não sabe qual das duas responde.
 * Só desenvolvimento e E2E: nada daqui entra no build.
 */
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { CONTAS, EMPRESAS, ordenarHolerites, pdfFicticio, type ContaSimulada, type EmpresaSimulada } from './dados';

/** Mesmas regras de api/src/empresa-pelo-endereco/subdominio.ts. */
const RESERVADOS = new Set(['www', 'api', 'admin', 'app', 'status']);
const ROTULO_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const COOKIE = '__Host-sessao';
const LIMITE_CORPO = 16 * 1024;

const PROBLEMAS = {
  enderecoNaoEncontrado: { type: 'about:blank', title: 'Endereço não encontrado', status: 404 },
  naoEncontrado: { type: 'about:blank', title: 'Não encontrado', status: 404 },
  empresaSuspensa: { type: 'urn:portal-holerite:problema:empresa-suspensa', title: 'Acesso suspenso.', status: 403 },
  acessoDesativado: { type: 'urn:portal-holerite:problema:acesso-desativado', title: 'Acesso desativado', status: 403 },
  semSessao: { type: 'urn:portal-holerite:problema:sem-sessao', title: 'Sem sessão', status: 401 },
  credenciaisInvalidas: { type: 'urn:portal-holerite:problema:credenciais-invalidas', title: 'Não foi possível entrar', status: 401 },
  requisicaoInvalida: { type: 'about:blank', title: 'Requisição inválida', status: 400 },
} as const;

type Problema = (typeof PROBLEMAS)[keyof typeof PROBLEMAS];

export function subdominioDoHost(host: string | undefined, dominioBase = 'localhost'): string | null {
  if (!host) return null;
  const semPorta = host.trim().toLowerCase().replace(/:\d+$/, '');
  const sufixo = `.${dominioBase}`;
  if (!semPorta.endsWith(sufixo)) return null;
  const rotulo = semPorta.slice(0, -sufixo.length);
  return ROTULO_VALIDO.test(rotulo) && !RESERVADOS.has(rotulo) ? rotulo : null;
}

function problema(res: ServerResponse, corpo: Problema): void {
  res.statusCode = corpo.status;
  res.setHeader('Content-Type', 'application/problem+json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(corpo));
}

function json(res: ServerResponse, status: number, corpo: unknown, tipo = 'application/json'): void {
  res.statusCode = status;
  res.setHeader('Content-Type', tipo);
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(corpo));
}

function lerCookie(req: IncomingMessage, nome: string): string | undefined {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [chave, ...valor] = parte.trim().split('=');
    if (chave === nome) return valor.join('=');
  }
  return undefined;
}

async function lerJson(req: IncomingMessage): Promise<unknown> {
  let tamanho = 0;
  const pedacos: Buffer[] = [];
  for await (const pedaco of req as AsyncIterable<Buffer>) {
    tamanho += pedaco.length;
    if (tamanho > LIMITE_CORPO) throw new Error('corpo grande demais');
    pedacos.push(pedaco);
  }
  return JSON.parse(Buffer.concat(pedacos).toString('utf8'));
}

function identificadorValido(corpo: unknown): corpo is { identificador: string; senha: string } {
  if (typeof corpo !== 'object' || corpo === null) return false;
  const { identificador, senha } = corpo as Record<string, unknown>;
  return (
    typeof identificador === 'string' && identificador.trim().length > 0 && identificador.length <= 254 &&
    typeof senha === 'string' && senha.length > 0 && senha.length <= 256
  );
}

/**
 * CPF com ou sem pontuação, matrícula ou e-mail, sempre dentro da empresa do endereço (CA15).
 * Como a API (api/src/contas/identificador.ts): com @ é só e-mail, sem diferenciar maiúsculas e
 * sem espaços nas pontas; sem @, CPF (11 dígitos sem pontuação) ou matrícula como foi digitada.
 */
function procurarConta(subdominio: string, identificador: string): ContaSimulada | undefined {
  const texto = identificador.trim();
  if (texto.includes('@')) {
    const email = texto.toLowerCase();
    return CONTAS.find((c) => c.subdominio === subdominio && c.email !== null && c.email === email);
  }
  const digitos = texto.replace(/[.\-\s]/g, '');
  return CONTAS.find(
    (c) => c.subdominio === subdominio && ((/^\d{11}$/.test(digitos) && c.cpf === digitos) || c.matricula === texto),
  );
}

export function criarSimulacao() {
  const sessoes = new Map<string, { subdominio: string; contaId: string }>();

  const cookieDeSessao = (valor: string, maxAge?: number) =>
    `${COOKIE}=${valor}; Path=/; Secure; HttpOnly; SameSite=Lax${maxAge === undefined ? '' : `; Max-Age=${maxAge}`}`;

  /** Conta da sessão, só se o cookie for desta empresa; senão, "sem sessão". */
  function contaDaSessao(req: IncomingMessage, empresa: EmpresaSimulada): ContaSimulada | undefined {
    const token = lerCookie(req, COOKIE);
    const sessao = token ? sessoes.get(token) : undefined;
    if (!sessao || sessao.subdominio !== empresa.subdominio) return undefined;
    return CONTAS.find((c) => c.id === sessao.contaId);
  }

  /** Exige sessão válida e conta ativa; responde o erro e devolve undefined quando não há. */
  function exigirConta(req: IncomingMessage, res: ServerResponse, empresa: EmpresaSimulada): ContaSimulada | undefined {
    const conta = contaDaSessao(req, empresa);
    if (!conta) {
      problema(res, PROBLEMAS.semSessao);
      return undefined;
    }
    if (conta.desativada) {
      const token = lerCookie(req, COOKIE);
      if (token) sessoes.delete(token);
      res.setHeader('Set-Cookie', cookieDeSessao('', 0));
      problema(res, PROBLEMAS.acessoDesativado);
      return undefined;
    }
    return conta;
  }

  async function tratar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'https://simulacao.invalid');
    const caminho = url.pathname;
    const metodo = req.method ?? 'GET';

    // Sem proxy, o Vite serve HTTPS em HTTP/2, em que o Host chega como ":authority".
    const host = req.headers.host ?? (req.headers[':authority'] as string | undefined);
    const subdominio = subdominioDoHost(host);
    const empresa = subdominio ? EMPRESAS.find((e) => e.subdominio === subdominio) : undefined;
    if (!empresa) return problema(res, PROBLEMAS.enderecoNaoEncontrado);
    if (empresa.situacao === 'suspensa') return problema(res, PROBLEMAS.empresaSuspensa);

    if (caminho === '/api/contexto' && metodo === 'GET') {
      return json(res, 200, { subdominio: empresa.subdominio, nome: empresa.nome, logoUrl: empresa.logoUrl });
    }

    if (caminho === '/api/manifest.webmanifest' && metodo === 'GET') {
      res.setHeader('Cache-Control', 'no-cache');
      return json(
        res,
        200,
        {
          name: empresa.nome,
          short_name: empresa.nome.slice(0, 12),
          lang: 'pt-BR',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#F4F5F7',
          theme_color: '#FFFFFF',
          icons: [
            { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          ],
        },
        'application/manifest+json',
      );
    }

    if (caminho === '/api/sessao') {
      if (metodo === 'GET') {
        const conta = exigirConta(req, res, empresa);
        if (conta) json(res, 200, { perfil: 'funcionario' });
        return;
      }
      if (metodo === 'DELETE') {
        const token = lerCookie(req, COOKIE);
        if (token) sessoes.delete(token);
        res.setHeader('Set-Cookie', cookieDeSessao('', 0));
        res.statusCode = 204;
        return void res.end();
      }
      if (metodo === 'POST') {
        let corpo: unknown;
        try {
          corpo = await lerJson(req);
        } catch {
          return problema(res, PROBLEMAS.requisicaoInvalida);
        }
        if (!identificadorValido(corpo)) return problema(res, PROBLEMAS.requisicaoInvalida);
        const conta = procurarConta(empresa.subdominio, corpo.identificador);
        if (!conta || conta.senha !== corpo.senha) return problema(res, PROBLEMAS.credenciaisInvalidas);
        if (conta.desativada) return problema(res, PROBLEMAS.acessoDesativado);
        const anterior = lerCookie(req, COOKIE);
        if (anterior) sessoes.delete(anterior);
        const token = randomBytes(32).toString('base64url');
        sessoes.set(token, { subdominio: empresa.subdominio, contaId: conta.id });
        res.setHeader('Set-Cookie', cookieDeSessao(token));
        return json(res, 200, { perfil: 'funcionario' });
      }
    }

    if (caminho === '/api/holerites' && metodo === 'GET') {
      const conta = exigirConta(req, res, empresa);
      if (conta) json(res, 200, { itens: ordenarHolerites(conta.holerites) });
      return;
    }

    const pdf = /^\/api\/holerites\/([^/]+)\/pdf$/.exec(caminho);
    if (pdf && metodo === 'GET') {
      const conta = exigirConta(req, res, empresa);
      if (!conta) return;
      // De outro funcionário, de outra empresa ou inexistente: a mesma resposta (CA4, CA14).
      const holerite = conta.holerites.find((h) => h.id === decodeURIComponent(pdf[1]));
      if (!holerite) return problema(res, PROBLEMAS.naoEncontrado);
      const arquivo = pdfFicticio(empresa.nome, holerite);
      const nome = `holerite-${holerite.competencia}-${holerite.tipo}.pdf`;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(arquivo.length));
      res.setHeader('Content-Disposition', `${url.searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename="${nome}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return void res.end(arquivo);
    }

    return problema(res, PROBLEMAS.naoEncontrado);
  }

  /** Middleware no formato do Connect (servidor do Vite): só responde o que está sob /api. */
  return function middleware(req: IncomingMessage, res: ServerResponse, proximo: () => void): void {
    const caminho = (req.url ?? '').split('?')[0];
    if (caminho !== '/api' && !caminho.startsWith('/api/')) return proximo();
    tratar(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { type: 'about:blank', title: 'Erro inesperado', status: 500 }, 'application/problem+json');
    });
  };
}

/** Plugin do Vite: liga a simulação no `vite` (dev) e no `vite preview`. */
export function simulacaoDaApi(): Plugin {
  return {
    name: 'portal-holerite-simulacao-da-api',
    configureServer(servidor) {
      servidor.middlewares.use(criarSimulacao());
    },
    configurePreviewServer(servidor) {
      servidor.middlewares.use(criarSimulacao());
    },
  };
}
