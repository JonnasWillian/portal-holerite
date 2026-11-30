import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule, configurarHttp } from './app.module.js';
import { carregarConfig } from './config/config.js';

const config = carregarConfig(process.env);
const app = await NestFactory.create(AppModule.com(config));
configurarHttp(app, config);
await app.listen(config.porta);
