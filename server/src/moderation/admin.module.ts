import { Module } from '@nestjs/common';
import type { DirectoryOptions } from '../directory.service.js';
import { ADMINS, parseAdmins } from './admin.config.js';
import { AdminController } from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';

@Module({
  controllers: [AdminController],
  providers: [
    // A malformed BAATRA_ADMINS throws here, while providers are built: Nest then exits the process with code 1.
    { provide: ADMINS, useFactory: (options: DirectoryOptions) => parseAdmins(options.admins), inject: ['DIRECTORY_OPTIONS'] },
    AdminGuard,
  ],
})
export class AdminModule {}
