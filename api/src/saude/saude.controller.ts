import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Banco } from '../banco/index.js';

@Controller('health')
export class SaudeController {
  constructor(private readonly banco: Banco) {}

  /** Fora de /api: não depende de subdomínio (usado pelo monitoramento e pelo proxy). */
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
