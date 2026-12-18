import {
  Controller, Get, Header, HttpException, HttpStatus, Inject, Param, StreamableFile, UseGuards,
} from '@nestjs/common';
import type { Category } from '../../../shared/discovery.js';
import type { AdminListing, AdminQueueItem } from '../../../shared/moderation.js';
import { DirectoryDataError, loadDirectory } from '../directory.data.js';
import type { DirectoryOptions } from '../directory.service.js';
import { AdminGuard } from './admin.guard.js';
import { Registry, type StoredListing } from './registry.js';

function notFound(): never {
  throw new HttpException({ error: 'not_found' }, HttpStatus.NOT_FOUND);
}

@Controller('api/admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly registry: Registry,
    @Inject('DIRECTORY_OPTIONS') private readonly options: DirectoryOptions,
  ) {}

  @Get('review')
  async queue(): Promise<{ items: AdminQueueItem[] }> {
    const cityNames = await this.cityNames();
    return { items: this.registry.pending().map((row) => this.queueItem(row, cityNames)) };
  }

  @Get('listings/:id')
  async detail(@Param('id') id: string): Promise<AdminListing> {
    const row = this.registry.get(id) ?? notFound();
    return {
      ...this.queueItem(row, await this.cityNames()),
      city: row.city, neighborhood: row.neighborhood, phone: row.phone, submitterPhone: row.submitterPhone,
      opens: row.opens, closes: row.closes, fridayOffsetMinutes: row.fridayOffsetMinutes, status: row.status,
      rejectionReason: row.rejectionReason, updatedAt: row.updatedAt,
      imageUrl: row.hasImage ? `/api/admin/listings/${row.id}/image` : null,
    };
  }

  @Get('listings/:id/image')
  @Header('X-Content-Type-Options', 'nosniff')
  image(@Param('id') id: string): StreamableFile {
    const { type, bytes } = this.registry.image(id) ?? notFound();
    return new StreamableFile(bytes, { type });
  }

  private queueItem(row: StoredListing, cityNames: Map<string, string>): AdminQueueItem {
    return {
      id: row.id, name: row.name, category: row.category as Category,
      cityName: cityNames.get(row.city) ?? row.city, createdAt: row.createdAt, hasImage: row.hasImage,
    };
  }

  /** Read once per request, never per row. */
  private async cityNames(): Promise<Map<string, string>> {
    try {
      const { cities } = await loadDirectory(this.options.directoryFile);
      return new Map(cities.map(({ id, name }) => [id, name]));
    } catch (error) {
      if (!(error instanceof DirectoryDataError)) throw error;
      throw new HttpException({ error: 'directory_unavailable' }, HttpStatus.SERVICE_UNAVAILABLE, { cause: error });
    }
  }
}
