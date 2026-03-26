import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer, WebSocket } from 'ws';
import { AgentService, type ServerMessage } from './agent.service';

type ClientMessage =
  | { type: 'analyze'; photo: string }
  | { type: 'message'; content: string };

@Injectable()
export class AnalysisGateway implements OnModuleInit {
  private readonly logger = new Logger(AnalysisGateway.name);
  private wss: WebSocketServer;

  constructor(
    private readonly agent: AgentService,
    private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  onModuleInit() {
    const server = this.httpAdapterHost.httpAdapter.getHttpServer();
    this.wss = new WebSocketServer({ server, path: '/ws/analyze' });

    this.wss.on('connection', (ws) => {
      const id = Math.random().toString(36).slice(2, 8);
      this.logger.log(`WS connected: ${id}`);

      const emit = (event: ServerMessage) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(event));
        }
      };

      ws.on('message', async (data) => {
        try {
          const msg: ClientMessage = JSON.parse(data.toString());

          if (msg.type === 'analyze' && msg.photo) {
            this.logger.log(`[${id}] analyze request (${Math.round(msg.photo.length / 1024)}KB)`);
            await this.agent.analyzePhotoStreaming(msg.photo, emit);
          } else if (msg.type === 'message' && msg.content) {
            this.logger.log(`[${id}] message: "${msg.content.slice(0, 60)}"`);
            await this.agent.sendMessageStreaming(msg.content, emit);
          }
        } catch (error) {
          this.logger.error(`[${id}] error: ${error}`);
          emit({
            type: 'error',
            message: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      });

      ws.on('close', () => this.logger.log(`[${id}] disconnected`));
      ws.on('error', (err) => this.logger.error(`[${id}] ws error: ${err}`));
    });

    this.logger.log('WebSocket server ready at /ws/analyze');
  }
}
