import {
  BadRequestException, Body, Catch, Controller, HttpException, HttpStatus, Inject, PayloadTooLargeException, Post, Req, Res,
  UploadedFile, UseFilters, UseInterceptors, type ArgumentsHost, type ExceptionFilter,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_BYTES, validateRegistration, type RegistrationFieldErrors } from '../../../shared/moderation.js';
import { DirectoryDataError, loadDirectory } from '../directory.data.js';
import type { DirectoryOptions } from '../directory.service.js';
import { sanitizeImage } from './image.js';
import { Registry, type StoredImage } from './registry.js';

// @types/multer is not a dependency: only the parts of the uploaded file used here.
interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
}

interface Reply {
  setHeader(name: string, value: string): unknown;
  status(code: number): { json(body: unknown): unknown };
}

const NO_STORE = 'no-store';

function invalidRegistration(fields: RegistrationFieldErrors): never {
  throw new HttpException({ error: 'invalid_registration', fields }, HttpStatus.BAD_REQUEST);
}

/** Writes the limits multer reports (Nest turns them into 413 and 400) as the spec bodies. */
@Catch(PayloadTooLargeException, BadRequestException)
class UploadLimitFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Reply>();
    response.setHeader('Cache-Control', NO_STORE);
    if (exception instanceof PayloadTooLargeException) {
      response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({ error: 'image_too_large' });
    } else {
      response.status(HttpStatus.BAD_REQUEST).json({ error: 'invalid_registration', fields: {} });
    }
  }
}

@Controller('api')
export class RegistrationController {
  constructor(
    private readonly registry: Registry,
    @Inject('DIRECTORY_OPTIONS') private readonly options: DirectoryOptions,
  ) {}

  @Post('listings')
  @UseFilters(UploadLimitFilter)
  @UseInterceptors(FileInterceptor('image', {
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 12, fieldSize: 2048, parts: 14 },
  }))
  async register(
    @Req() request: { is(type: string): string | false | null },
    @Res({ passthrough: true }) response: Pick<Reply, 'setHeader'>,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: UploadedImage,
  ): Promise<{ id: string; status: 'pending' }> {
    response.setHeader('Cache-Control', NO_STORE);
    // Multer skips other content types, so a JSON body would otherwise reach validation.
    if (!request.is('multipart/form-data')) invalidRegistration({});

    const result = validateRegistration(body ?? {});
    // The directory check also runs when other fields failed, so one answer names every bad field.
    const city = result.ok ? result.value.city : body?.city;
    const knownCity = typeof city !== 'string' || city === '' || await this.cityExists(city);
    if (!result.ok) invalidRegistration(knownCity ? result.fields : { ...result.fields, city: 'invalid' });
    if (!knownCity) invalidRegistration({ city: 'invalid' });

    let image: StoredImage | null = null;
    if (file) {
      const clean = sanitizeImage(file.buffer, { maxBytes: MAX_IMAGE_BYTES, declaredType: file.mimetype });
      if (!clean.ok) {
        if (clean.reason === 'too_large') throw new HttpException({ error: 'image_too_large' }, HttpStatus.PAYLOAD_TOO_LARGE);
        throw new HttpException({ error: 'unsupported_image' }, HttpStatus.UNSUPPORTED_MEDIA_TYPE);
      }
      image = { type: clean.type, bytes: clean.bytes };
    }
    const id = this.registry.create(result.value, image, this.options.now?.() ?? new Date());
    return { id, status: 'pending' };
  }

  private async cityExists(city: string): Promise<boolean> {
    try {
      return (await loadDirectory(this.options.directoryFile)).cities.some(({ id }) => id === city);
    } catch (error) {
      if (!(error instanceof DirectoryDataError)) throw error;
      throw new HttpException({ error: 'directory_unavailable' }, HttpStatus.SERVICE_UNAVAILABLE, { cause: error });
    }
  }
}
