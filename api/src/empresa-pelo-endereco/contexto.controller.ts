import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { empresaDaRequisicao } from './resolver-empresa.js';

@Controller('contexto')
export class ContextoController {
  /**
   * Diz à interface em qual empresa ela está: o subdomínio e o nome ("Holerites da {Nome da
   * empresa}", F-02). Contrato em api/openapi.yaml.
   */
  @Get()
  obter(@Res({ passthrough: true }) res: Response): { subdominio: string; nome: string } {
    const { subdominio, nome } = empresaDaRequisicao(res);
    return { subdominio, nome };
  }
}
