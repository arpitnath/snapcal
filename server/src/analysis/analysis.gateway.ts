import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import { AnalysisService } from './analysis.service.js';
import type { ServerMessage } from './agent-event-mapper.js';

interface ClientMessage {
  type: 'analyze' | 'message' | 'auth';
  photo?: string;
  content?: string;
  token?: string;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

interface WsSession {
  id: string;
  userId: string | null;
  emit: (event: ServerMessage) => void;
}

@Injectable()
export class AnalysisGateway implements OnModuleInit {
  private readonly logger = new Logger(AnalysisGateway.name);

  constructor(
    private readonly analysisService: AnalysisService,
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly jwtService: JwtService,
  ) {}

  onModuleInit(): void {
    const httpServer =
      this.httpAdapterHost.httpAdapter.getHttpServer() as Server;
    const wss = new WebSocketServer({
      server: httpServer,
      path: '/ws/analyze',
    });

    wss.on('connection', (ws: WebSocket) => {
      const session: WsSession = {
        id: Math.random().toString(36).slice(2, 8),
        userId: null,
        emit: (event) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(event));
          }
        },
      };

      this.logger.log(`WS connected: ${session.id}`);

      ws.on('message', (data: Buffer) => {
        void this.handleMessage(session, data);
      });
      ws.on('close', () => this.logger.log(`[${session.id}] disconnected`));
      ws.on('error', (err: Error) =>
        this.logger.error(`[${session.id}] ws error: ${err.message}`),
      );
    });

    this.logger.log('WebSocket server ready at /ws/analyze');
  }

  private async handleMessage(session: WsSession, raw: Buffer): Promise<void> {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      session.emit({ type: 'error', message: 'Invalid JSON' });
      return;
    }

    if (msg.token && !session.userId) {
      session.userId = this.verifyToken(msg.token);
      if (!session.userId) {
        session.emit({
          type: 'error',
          message: 'Invalid authentication token',
        });
        return;
      }
      this.logger.log(`[${session.id}] authenticated as ${session.userId}`);
    }

    if (msg.type === 'auth') return;

    if (!session.userId) {
      session.emit({
        type: 'error',
        message: 'Not authenticated. Send token with your message.',
      });
      return;
    }

    try {
      await this.routeMessage(session, msg);
    } catch (error) {
      this.logger.error(`[${session.id}] error: ${error}`);
      session.emit({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  private async routeMessage(
    session: WsSession,
    msg: ClientMessage,
  ): Promise<void> {
    switch (msg.type) {
      case 'analyze':
        if (!msg.photo) return;
        this.logger.log(
          `[${session.id}] analyze (${Math.round(msg.photo.length / 1024)}KB)`,
        );
        session.emit({ type: 'thinking', status: 'Analyzing your meal...' });
        await this.analysisService.analyzePhotoStreaming(
          msg.photo,
          session.userId!,
          session.emit,
        );
        break;

      case 'message':
        if (!msg.content) return;
        this.logger.log(
          `[${session.id}] message: "${msg.content.slice(0, 60)}"`,
        );
        session.emit({ type: 'thinking', status: 'Processing...' });
        await this.analysisService.sendMessageStreaming(
          msg.content,
          session.userId!,
          session.emit,
        );
        break;
    }
  }

  private verifyToken(token: string): string | null {
    try {
      const payload = this.jwtService.verify<JwtPayload>(token);
      return payload.sub;
    } catch {
      return null;
    }
  }
}
