import { Module, type DynamicModule } from '@nestjs/common';
import { DirectoryController } from './directory.controller.js';
import type { DirectoryOptions } from './directory.service.js';
import { AdminModule } from './moderation/admin.module.js';
import { CoreModule } from './moderation/core.module.js';
import { RegistrationModule } from './moderation/registration.module.js';
import { PublicListingsModule } from './listings/listings.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

@Module({ controllers: [DirectoryController] })
export class AppModule {
  static configure(options: DirectoryOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(options),
        RegistrationModule,
        AdminModule,
        NotificationsModule,
        PublicListingsModule,
      ],
    };
  }
}
