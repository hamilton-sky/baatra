import { Module, type DynamicModule } from '@nestjs/common';
import { DirectoryController } from './directory.controller.js';
import { DirectoryService, type DirectoryOptions } from './directory.service.js';

@Module({ controllers: [DirectoryController] })
export class AppModule {
  static configure(options: DirectoryOptions): DynamicModule {
    return {
      module: AppModule,
      providers: [{ provide: DirectoryService, useFactory: () => new DirectoryService(options) }],
    };
  }
}
