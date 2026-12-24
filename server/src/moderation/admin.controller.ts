import {
  Body, Controller, Get, Header, HttpCode, HttpException, HttpStatus, Inject, Param, Post, Req, StreamableFile, UseGuards,
} from '@nestjs/common';
import type { Category } from '../../../shared/discovery.js';
import type { AdminListing, AdminQueueItem, ZeroResultItem } from '../../../shared/moderation.js';
import { DirectoryDataError, loadDirectory } from '../directory.data.js';
import type { DirectoryOptions } from '../directory.service.js';
import { AdminGuard, type AdminRequest } from './admin.guard.js';
import { Registry, type Decision, type StoredListing } from './registry.js';

function notFound(): never {
  throw new HttpException({ error: 'not_found' }, HttpStatus.NOT_FOUND);
}

const MAX_REASON_LENGTH = 500;

/** The guard has already set `adminId`; a missing one means the guard was bypassed. */
function adminOf(request: AdminRequest): string {
  if (!request.adminId) throw new HttpException({ error: 'forbidden' }, HttpStatus.FORBIDDEN);
  return request.adminId;
}

function decided(id: string, decision: Decision, status: 'approved' | 'rejected'): { id: string; status: string } {
  if (decision === 'not_found') notFound();
  if (decision === 'not_pending') throw new HttpException({ error: 'not_pending' }, HttpStatus.CONFLICT);
  return { id, status };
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

  @Get('zero-results')
  async zeroResults(): Promise<{ items: ZeroResultItem[] }> {
    const cityNames = await this.cityNames();
    return {
      items: this.registry.zeroResults().map(({ category, city, count }) => ({
        category: category as Category | null, city, cityName: cityNames.get(city) ?? city, count,
      })),
    };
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

  /** The page sends the `updatedAt` it showed, so a listing that was resubmitted since then answers 409. */
  @Post('listings/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id') id: string, @Req() request: AdminRequest, @Body() body: unknown,
  ): { id: string; status: string } {
    const adminId = adminOf(request);
    const version = (body as { updatedAt?: unknown } | undefined)?.updatedAt;
    return decided(id, this.registry.approve(id, adminId, this.now(), version), 'approved');
  }

  @Post('listings/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id') id: string, @Req() request: AdminRequest, @Body() body: unknown,
  ): { id: string; status: string } {
    const adminId = adminOf(request);
    const raw = (body as { reason?: unknown } | undefined)?.reason;
    const reason = typeof raw === 'string' ? raw.trim() : '';
    if (reason.length < 1 || reason.length > MAX_REASON_LENGTH) {
      throw new HttpException({ error: 'reason_required' }, HttpStatus.BAD_REQUEST);
    }
    return decided(id, this.registry.reject(id, reason, adminId, this.now()), 'rejected');
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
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
