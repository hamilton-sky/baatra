import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { DirectoryOptions } from '../directory.service.js';
import { Registry, type OutboxIntent } from '../moderation/registry.js';
import type { NotificationChannel } from './channel.js';
import { LocalCaptureChannel } from './local-capture.js';
import { messageFor } from './messages.js';

const BATCH = 50;
const MAX_ATTEMPTS = 10;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 15 * 60_000;

@Injectable()
export class NotificationDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly channel: NotificationChannel;
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly registry: Registry,
    @Inject('DIRECTORY_OPTIONS') private readonly options: DirectoryOptions,
  ) {
    this.channel = new LocalCaptureChannel(registry, options);
  }

  onModuleInit(): void {
    const interval = this.options.dispatchIntervalMs ?? 1000;
    if (interval <= 0) return;
    this.timer = setInterval(() => {
      this.runDue().catch((error: unknown) => {
        console.warn(`local-capture dispatcher pass failed: ${errorText(error)}`);
      });
    }, interval);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Delivers every due intent once; reads the clock only when something is undelivered. */
  async runDue(): Promise<void> {
    if (this.running || !this.registry.hasUndelivered()) return;
    this.running = true;
    try {
      const now = this.options.now?.() ?? new Date();
      for (const intent of this.registry.due(now, BATCH)) {
        try {
          const body = messageFor(intent.kind, intent.payload, await this.resubmitLink(intent));
          await this.channel.send({ id: intent.id, to: intent.recipient, body });
          this.registry.markSent(intent.id, now);
        } catch (error) {
          const attempt = intent.attempts + 1;
          const giveUp = attempt >= MAX_ATTEMPTS;
          const message = errorText(error);
          const delay = Math.min(BASE_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);
          this.registry.markFailed(intent.id, message, now, new Date(now.getTime() + delay), giveUp);
          console.warn(
            `local-capture delivery failed id=${intent.id} kind=${intent.kind} attempt=${attempt} outcome=${giveUp ? 'failed' : 'retry'}: ${message}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Put together only now, so the stored intent holds no code. The code comes after the `#`, which browsers don't send. */
  private async resubmitLink(intent: OutboxIntent): Promise<string | undefined> {
    const code = intent.kind === 'rejected' ? this.registry.resubmitCode(intent.listingId) : undefined;
    if (!code) return undefined;
    const { publicUrl } = this.options;
    const address = typeof publicUrl === 'function' ? await publicUrl() : publicUrl;
    // A message without its link would leave the owner stuck, so this attempt fails and is tried again.
    if (!address) throw new Error('the public address is unknown');
    return `${address}/resubmit#${code}`;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
