import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';

@Controller('api/contexto')
export class ContextoController {
  /** Diz à interface em qual endereço de empresa ela está. Contrato em api/openapi.yaml. */
  @Get()
  obter(@Res({ passthrough: true }) res: Response): { subdominio: string } {
    return { subdominio: res.locals.subdominio as string };
  }
}
