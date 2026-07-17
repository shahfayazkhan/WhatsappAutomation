import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS
  app.enableCors();

  // Global validation pipe for validation DTO decorators
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Prefix REST API endpoints with /api
  app.setGlobalPrefix('api');

  // Swagger Documentation Setup
  const config = new DocumentBuilder()
    .setTitle('WhatsApp Automation API')
    .setDescription(
      'Complete WhatsApp automation REST API and WebSockets provider. Manage multiple device logins (Baileys), chatbot keyword matching, and timed message queues.',
    )
    .setVersion('1.0')
    .addTag('WhatsApp', 'Manage WhatsApp sockets and session state')
    .addTag('Chatbot', 'Configure automatic keyword reply actions')
    .addTag('Scheduler', 'Queue text and media message dispatches')
    .addTag('Webhooks', 'Forward transaction updates to active webhooks')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`\n🚀 WA-Auto backend service launched successfully!`);
  console.log(`💻 Web Dashboard Interface: http://localhost:${port}`);
  console.log(`📑 Interactive API docs (Swagger): http://localhost:${port}/api/docs\n`);
}
bootstrap();

