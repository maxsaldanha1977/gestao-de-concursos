import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './module';
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser('json', { limit: '10mb' });
  app.setGlobalPrefix('api/v1');
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:4200';
  app.getHttpAdapter().getInstance().get('/', (_request: unknown, response: { status: (code: number) => { type: (contentType: string) => { send: (body: string) => void } } }) => {
    response.status(200).type('html').send(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Gestão de Concursos API</title><body><h1>API Gestão de Concursos</h1><p>Interface: <a href="${webOrigin}">${webOrigin}</a></p><p>API: <a href="/api/v1">/api/v1</a></p></body></html>`);
  });
  app.enableCors({ origin: webOrigin });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
