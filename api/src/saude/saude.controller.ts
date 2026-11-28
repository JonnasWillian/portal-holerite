import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Banco } from '../banco/index.js';

@Controller('health')
export class SaudeController {
  constructor(private readonly banco: Banco) {}

  /** Fora de /api (exceção do prefixo global em app.module.ts): não depende de subdomínio. */
  @Get()
  async verificar(): Promise<{ status: 'ok' }> {
    try {
      await this.banco.verificarConexao();
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
