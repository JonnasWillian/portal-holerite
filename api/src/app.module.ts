import { type DynamicModule, type INestApplication, Module } from '@nestjs/common';
import { BancoModule } from './banco/index.js';
import type { Config } from './config/config.js';
import { ConfigModule } from './config/config.module.js';
import { ContextoController } from './empresa-pelo-endereco/contexto.controller.js';
import { exigirSubdominio } from './empresa-pelo-endereco/exigir-subdominio.js';
import { SaudeController } from './saude/saude.controller.js';

@Module({})
export class AppModule {
  static com(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.com(config), BancoModule],
      controllers: [SaudeController, ContextoController],
    };
  }
}

/** Configuração HTTP comum à aplicação real e aos testes de integração. */
export function configurarHttp(app: INestApplication, config: Config): void {
  app.use('/api', exigirSubdominio(config.dominioBase));
  app.enableShutdownHooks();
}
