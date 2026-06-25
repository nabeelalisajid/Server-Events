/**
 * Advanced RAG backend (NestJS).
 * Pipeline: ingest → chunk → embed (dense + sparse) → Qdrant; query → rewrite →
 * hybrid retrieve → rerank → stream cited answer over SSE.
 */
import 'dotenv/config';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app/app.module';
import { loadConfig } from './config/configuration';

async function bootstrap() {
  // Route outbound fetch (e.g. HuggingFace model downloads) through an HTTP(S)
  // proxy when one is configured. EnvHttpProxyAgent honours HTTPS_PROXY /
  // HTTP_PROXY / NO_PROXY, so localhost services (Qdrant) are still reached
  // directly. Completely inert when no proxy env var is set.
  if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) {
    try {
      const { setGlobalDispatcher, EnvHttpProxyAgent } = await import('undici');
      setGlobalDispatcher(new EnvHttpProxyAgent());
      Logger.log('Outbound fetch routed through the configured HTTP proxy.');
    } catch {
      Logger.warn('Proxy env detected but undici proxy agent is unavailable.');
    }
  }

  const app = await NestFactory.create(AppModule);
  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix);

  // Allow the Next.js frontend (different origin) to call the API and stream SSE.
  app.enableCors({ origin: true });

  // History payloads can be sizeable in long conversations.
  const { json } = await import('express');
  app.use(json({ limit: '5mb' }));

  const port = loadConfig().port;
  await app.listen(port);
  Logger.log(`🚀 RAG API running at http://localhost:${port}/${globalPrefix}`);
}

bootstrap();
