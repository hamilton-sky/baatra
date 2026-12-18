export interface NotificationChannel {
  send(message: { id: string; to: string; body: string }): Promise<void>;
}
