import { Module } from '@nestjs/common';
import { RegistrationController } from './registration.controller.js';
import { ResubmitGuard } from './resubmit.guard.js';

@Module({ controllers: [RegistrationController], providers: [ResubmitGuard] })
export class RegistrationModule {}
