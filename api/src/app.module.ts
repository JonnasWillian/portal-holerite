import { type DynamicModule, type INestApplication, Module, RequestMethod } from '@nestjs/common';
import type { Express } from 'express';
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

/** Única rota fora de /api: não depende de subdomínio (monitoramento e proxy). */
export const ROTAS_FORA_DE_API = [{ path: 'health', method: RequestMethod.GET }];

/** Configuração HTTP comum à aplicação real e aos testes de integração. */
export function configurarHttp(app: INestApplication, config: Config): void {
  // Todo controller nasce sob /api, onde o subdomínio é exigido; não depende de cada controller.
  app.setGlobalPrefix('api', { exclude: ROTAS_FORA_DE_API });
  app.use('/api', exigirSubdominio(config.dominioBase));
  (app.getHttpAdapter().getInstance() as Express).disable('x-powered-by');
  app.enableShutdownHooks();
}
