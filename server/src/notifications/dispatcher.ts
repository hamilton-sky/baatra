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
  private readonly publicOrigin: string;
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly registry: Registry,
    @Inject('DIRECTORY_OPTIONS') private readonly options: DirectoryOptions,
  ) {
    this.channel = new LocalCaptureChannel(registry, options);
    this.publicOrigin = parsePublicUrl(options.publicUrl ?? 'http://127.0.0.1:3000');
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
          const body = messageFor(intent.kind, intent.payload, this.resubmitLink(intent));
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

  // The token follows a #, which browsers never send, so it stays out of server logs and referrers.
  private resubmitLink(intent: OutboxIntent): string | undefined {
    if (intent.kind !== 'rejected') return undefined;
    const token = this.registry.resubmitToken(intent.listingId);
    return token && `${this.publicOrigin}/resubmit#${token}`;
  }
}

/** The origin of a plain http(s) address. Anything more, such as a path or a password, stops the start. */
function parsePublicUrl(text: string): string {
  const url = URL.canParse(text) ? new URL(text) : undefined;
  if (!url || !/^https?:$/.test(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error('BAATRA_PUBLIC_URL is malformed: it must look like https://baatra.example');
  }
  return url.origin;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
