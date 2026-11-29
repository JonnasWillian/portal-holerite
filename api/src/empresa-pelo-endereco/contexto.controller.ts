import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { empresaDaRequisicao } from './resolver-empresa.js';

export interface Contexto {
  subdominio: string;
  nome: string;
  /** Sem logo até a T25 (nome e logo por empresa): a interface mostra o nome em texto. */
  logoUrl: string | null;
}

/** Ícones genéricos do produto, servidos pela interface em /icones/. */
const ICONES = [
  { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
];

/** Rotas públicas da empresa do endereço (sem sessão). Contrato do Front-end, T6. */
@Controller()
export class ContextoController {
  /** Cabeçalho e título da janela ("Holerites da {Nome da empresa}", F-02). */
  @Get('contexto')
  obter(@Res({ passthrough: true }) res: Response): Contexto {
    const { subdominio, nome } = empresaDaRequisicao(res);
    return { subdominio, nome, logoUrl: null };
  }

  /** Um build da interface para todas as empresas: o manifest do PWA leva o nome da empresa. */
  @Get('manifest.webmanifest')
  manifest(@Res() res: Response): void {
    const { nome } = empresaDaRequisicao(res);
    const manifest = {
      name: nome,
      short_name: nome.slice(0, 12),
      lang: 'pt-BR',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#F4F5F7',
      theme_color: '#FFFFFF',
      icons: ICONES,
    };
    res.status(200).set({ 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' }).send(JSON.stringify(manifest));
  }
}
