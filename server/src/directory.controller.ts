import { Controller, Get, Header, Req } from '@nestjs/common';
import { DirectoryService } from './directory.service.js';

@Controller('api')
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  @Get('cities')
  @Header('Cache-Control', 'no-store')
  cities() {
    return this.directory.cities();
  }

  @Get('search')
  @Header('Cache-Control', 'no-store')
  search(@Req() request: { originalUrl: string }) {
    return this.directory.search(request.originalUrl);
  }
}
