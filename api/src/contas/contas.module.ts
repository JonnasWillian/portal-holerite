import { Module } from '@nestjs/common';
import { BancoModule } from '../banco/index.js';
import { SessaoController } from './sessao.controller.js';
import { SessaoGuard } from './sessao.guard.js';
import { Sessoes } from './sessoes.js';

@Module({
  imports: [BancoModule],
  controllers: [SessaoController],
  providers: [Sessoes, SessaoGuard],
  exports: [Sessoes, SessaoGuard],
})
export class ContasModule {}
