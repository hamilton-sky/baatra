import { Module } from '@nestjs/common';
import { NotificationDispatcher } from './dispatcher.js';

@Module({ providers: [NotificationDispatcher] })
export class NotificationsModule {}
