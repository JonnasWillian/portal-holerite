import { Module } from '@nestjs/common';
import { Banco } from './banco.js';

@Module({
  providers: [Banco],
  exports: [Banco],
})
export class BancoModule {}
