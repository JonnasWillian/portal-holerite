import { Module } from '@nestjs/common';
import { BancoModule } from '../banco/index.js';
import { ContasModule } from '../contas/contas.module.js';
import { ARQUIVOS_DE_DOCUMENTO, ArquivosNoPostgres } from './arquivos-de-documento.js';
import { Holerites } from './holerites.js';
import { HoleritesController } from './holerites.controller.js';

@Module({
  imports: [BancoModule, ContasModule],
  controllers: [HoleritesController],
  providers: [Holerites, { provide: ARQUIVOS_DE_DOCUMENTO, useClass: ArquivosNoPostgres }],
  exports: [ARQUIVOS_DE_DOCUMENTO],
})
export class DocumentosModule {}
