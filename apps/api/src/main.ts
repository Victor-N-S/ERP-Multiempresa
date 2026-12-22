import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { createLoginRateLimit } from './auth/rate-limit';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  app.use('/api/v1/auth/login', createLoginRateLimit());
  app.use((req: Request & { correlationId?: string }, res: Response, next: NextFunction) => {
    const header = req.headers['x-correlation-id'];
    const id = typeof header === 'string' ? header : randomUUID();
    req.correlationId = id;
    res.setHeader('x-correlation-id', id);
    next();
  });
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','), credentials: true });
  const config = new DocumentBuilder().setTitle('ERP Alan API').setDescription('API do ERP para floricultura e paisagismo').setVersion('1.0').addCookieAuth(process.env.SESSION_COOKIE_NAME ?? 'alan_session').build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  await app.listen(Number(process.env.API_PORT ?? 3001));
}

void bootstrap();
