import { Global, Module, type DynamicModule, type OnModuleDestroy } from '@nestjs/common';
import { DirectoryService, type DirectoryOptions } from '../directory.service.js';
import { Registry } from './registry.js';

@Global()
@Module({})
export class CoreModule implements OnModuleDestroy {
  constructor(private readonly registry: Registry) {}

  static forRoot(options: DirectoryOptions): DynamicModule {
    const providers = [
      { provide: 'DIRECTORY_OPTIONS', useValue: options },
      {
        provide: Registry,
        useFactory: () => {
          if (options.dbFile === undefined) {
            console.warn('DIRECTORY_DB_FILE is not set: registrations are kept in memory and lost on exit');
          }
          return Registry.open(options.dbFile ?? ':memory:');
        },
      },
      { provide: DirectoryService, useFactory: (registry: Registry) => new DirectoryService(options, registry), inject: [Registry] },
    ];
    return { module: CoreModule, providers, exports: ['DIRECTORY_OPTIONS', Registry, DirectoryService] };
  }

  onModuleDestroy(): void {
    this.registry.close();
  }
}
