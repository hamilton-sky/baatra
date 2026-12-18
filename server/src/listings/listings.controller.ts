import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import type { ListingDetail } from '../../../shared/moderation.js';
import { DirectoryService } from '../directory.service.js';

@Controller('api/listings')
export class ListingsController {
  constructor(private readonly directory: DirectoryService) {}

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string): Promise<ListingDetail> {
    return this.directory.detail(id);
  }

  @Get(':id/image')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async image(@Param('id') id: string): Promise<StreamableFile> {
    const { type, bytes } = await this.directory.image(id);
    return new StreamableFile(bytes, { type });
  }
}
