import type { DirectoryOptions } from '../directory.service.js';
import type { Registry } from '../moderation/registry.js';
import type { NotificationChannel } from './channel.js';

/** Stores each message in `captured_notifications`; there is no network code here. */
export class LocalCaptureChannel implements NotificationChannel {
  constructor(
    private readonly registry: Registry,
    private readonly options: DirectoryOptions,
  ) {}

  async send({ id, to, body }: { id: string; to: string; body: string }): Promise<void> {
    if (this.options.notifyOutage?.()) throw new Error('provider unavailable');
    try {
      this.registry.capture(id, to, body, this.options.now?.() ?? new Date());
    } catch (error) {
      // outbox_id is unique: a copy left by a crash before markSent counts as delivered.
      if (!(error instanceof Error && /UNIQUE constraint failed: captured_notifications\.outbox_id/.test(error.message))) {
        throw error;
      }
    }
  }
}
