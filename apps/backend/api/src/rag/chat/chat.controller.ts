import { Body, Controller, Post, Res } from '@nestjs/common';
import { Response } from 'express';
import { ChatHistoryMessage } from '../types';
import { ChatService } from './chat.service';
import { ChatRequestDto } from './dto';

@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /**
   * Streams a RAG answer as Server-Sent Events. POST (not GET) because the
   * request carries the message + history, so the frontend reads the stream via
   * fetch rather than the native EventSource.
   */
  @Post('stream')
  async stream(@Body() body: ChatRequestDto, @Res() res: Response): Promise<void> {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const message = (body?.message ?? '').trim();
    const history: ChatHistoryMessage[] = Array.isArray(body?.history)
      ? body.history
      : [];

    const send = (data: unknown) => res.write(`data: ${JSON.stringify(data)}\n\n`);

    if (!message) {
      send({ type: 'error', message: 'Message is required.' });
      res.end();
      return;
    }

    // Stop the pipeline early if the client disconnects.
    let closed = false;
    res.on('close', () => (closed = true));

    for await (const event of this.chat.run(message, history)) {
      if (closed) break;
      send(event);
    }

    res.end();
  }
}
