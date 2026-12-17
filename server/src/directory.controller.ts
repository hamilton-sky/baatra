import { Controller, Get, Header, HttpException, HttpStatus } from '@nestjs/common';
import type { CitiesResponse, DirectoryError } from '../../shared/discovery.js';
import { DirectoryDataError, loadDirectory } from './directory.data.js';

@Controller('api')
export class DirectoryController {
  @Get('cities')
  @Header('Cache-Control', 'no-store')
  async cities(): Promise<CitiesResponse> {
    try {
      const { cities } = await loadDirectory();
      return { cities: cities.map(({ id, name }) => ({ id, name })) };
    } catch (error) {
      if (!(error instanceof DirectoryDataError)) throw error;
      const body: DirectoryError = { error: 'directory_unavailable' };
      throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE, { cause: error });
    }
  }
}
