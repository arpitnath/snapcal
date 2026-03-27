import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { WebSocketServer, WebSocket } from 'ws';
import { AnalysisService } from './analysis.service.js';
import type { ServerMessage } from './agent-event-mapper.js';

type ClientMessage =
  | { type: 'analyze'; photo: string; token?: string }
  | { type: 'message'; content: string; token?: string }
  | { type: 'auth'; token: string };

@Injectable()
export class AnalysisGateway implements OnModuleInit {
  private readonly logger = new Logger(AnalysisGateway.name);
  private wss: WebSocketServer;

  constructor(
    private readonly agent: AnalysisService,
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly jwtService: JwtService,
  ) {}

  onModuleInit() {
    const server = this.httpAdapterHost.httpAdapter.getHttpServer();
    this.wss = new WebSocketServer({ server, path: '/ws/analyze' });

    this.wss.on('connection', (ws) => {
      const id = Math.random().toString(36).slice(2, 8);
      let userId: string | null = null;

      this.logger.log(`WS connected: ${id}`);

      const emit = (event: ServerMessage) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(event));
        }
      };

      ws.on('message', async (data) => {
        try {
          const msg: ClientMessage = JSON.parse(data.toString());

          // Authenticate via token in message
          const token = 'token' in msg ? msg.token : undefined;
          if (token && !userId) {
            try {
              const payload = this.jwtService.verify(token);
              userId = payload.sub;
              this.logger.log(`[${id}] authenticated as ${userId}`);
            } catch {
              emit({ type: 'error', message: 'Invalid authentication token' });
              return;
            }
          }

          if (msg.type === 'auth') {
            // Auth-only message, already handled above
            if (userId) {
              emit({ type: 'thinking', status: 'Authenticated' });
            }
            return;
          }

          if (!userId) {
            emit({
              type: 'error',
              message: 'Not authenticated. Send token with your message.',
            });
            return;
          }

          if (msg.type === 'analyze' && msg.photo) {
            this.logger.log(
              `[${id}] analyze request (${Math.round(msg.photo.length / 1024)}KB)`,
            );
            await this.agent.analyzePhotoStreaming(msg.photo, userId, emit);
          } else if (msg.type === 'message' && msg.content) {
            this.logger.log(`[${id}] message: "${msg.content.slice(0, 60)}"`);
            await this.agent.sendMessageStreaming(msg.content, userId, emit);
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
