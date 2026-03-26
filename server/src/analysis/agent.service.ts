import { Injectable, Logger } from '@nestjs/common';
import { execFile } from 'node:child_process';
import * as path from 'node:path';
import * as fs from 'node:fs';

interface AgentResponse {
  payloads: Array<{ text: string; mediaUrl: string | null }>;
  meta: {
    durationMs: number;
    agentMeta: {
      sessionId: string;
      provider: string;
      model: string;
    };
  };
}

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly runtimeDir = path.resolve(__dirname, '..', '..', '..', 'runtime');
  private readonly openclawBin = path.join(this.runtimeDir, 'openclaw.mjs');

  async analyzePhoto(photoBase64: string): Promise<{
    text: string;
    sessionId: string;
  }> {
    // Save photo to temp file so the agent can reference it
    const tmpDir = path.join(this.runtimeDir, 'workspace-calorie-tracker', '.tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    const photoPath = path.join(tmpDir, `meal-${Date.now()}.jpg`);
    fs.writeFileSync(photoPath, Buffer.from(photoBase64, 'base64'));

    const message = `Analyze this meal photo and calculate calories for each item. Use the nutrition_lookup tool for accurate data, then log the meal with log_meal. Photo path: ${photoPath}`;

    const result = await this.callAgent(message);
    return {
      text: result.payloads.map((p) => p.text).join('\n\n'),
      sessionId: result.meta.agentMeta.sessionId,
    };
  }

  async sendMessage(
    message: string,
    sessionId: string,
  ): Promise<{ text: string; sessionId: string }> {
    const result = await this.callAgent(message, sessionId);
    return {
      text: result.payloads.map((p) => p.text).join('\n\n'),
      sessionId: result.meta.agentMeta.sessionId,
    };
  }

  private callAgent(
    message: string,
    sessionId?: string,
  ): Promise<AgentResponse> {
    return new Promise((resolve, reject) => {
      const args = [
        this.openclawBin,
        'agent',
        '--agent',
        'calorie-tracker',
        '-m',
        message,
        '--json',
      ];

      if (sessionId) {
        args.push('--session-id', sessionId);
      }

      this.logger.log(
        `Calling agent${sessionId ? ` (session: ${sessionId.slice(0, 8)}...)` : ''}`,
      );

      execFile('node', args, {
          cwd: this.runtimeDir,
          timeout: 90000,
          maxBuffer: 10 * 1024 * 1024,
          env: { ...process.env, NODE_NO_WARNINGS: '1', NO_COLOR: '1' },
        },
        (error, stdout, stderr) => {
          if (error) {
            this.logger.error(`Agent error: ${error.message}`);
            this.logger.error(`stderr: ${stderr}`);
            reject(new Error(`Agent failed: ${error.message}`));
            return;
          }

          try {
            // OpenClaw writes JSON to stderr, not stdout
            const output = stderr || stdout;
            const clean = output.replace(
              /\x1b\[[0-9;]*m/g,
              '',
            );
            // Find the outermost JSON object containing "payloads"
            const payloadsIdx = clean.indexOf('"payloads"');
            if (payloadsIdx === -1) {
              this.logger.error(
                `No payloads in output (stdout=${stdout.length}b, stderr=${stderr.length}b): ${clean.slice(0, 500)}`,
              );
              reject(new Error('No JSON response from agent'));
              return;
            }
            // Walk backwards to find the opening brace
            let braceIdx = payloadsIdx;
            while (braceIdx > 0 && clean[braceIdx] !== '{') braceIdx--;
            const parsed = JSON.parse(clean.slice(braceIdx));
            this.logger.log(
              `Agent responded in ${parsed.meta?.durationMs}ms`,
            );
            resolve(parsed);
          } catch (parseErr) {
            this.logger.error(`Failed to parse agent response: ${output.slice(0, 500)}`);
            reject(new Error('Failed to parse agent response'));
          }
        },
      );
    });
  }
}
