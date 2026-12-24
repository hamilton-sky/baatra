import {
  BadRequestException, Body, Catch, Controller, Get, Header, HttpCode, HttpException, HttpStatus, Inject,
  PayloadTooLargeException, Post, Req, Res, StreamableFile, UploadedFile, UseFilters, UseGuards, UseInterceptors,
  type ArgumentsHost, type ExceptionFilter,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Category } from '../../../shared/discovery.js';
import {
  MAX_IMAGE_BYTES, validateRegistration, type RegistrationFieldErrors, type RegistrationFields, type RejectedListing,
} from '../../../shared/moderation.js';
import { DirectoryDataError, loadDirectory } from '../directory.data.js';
import type { DirectoryOptions } from '../directory.service.js';
import { sanitizeImage } from './image.js';
import { Registry, type StoredImage } from './registry.js';
import { invalidLink, ResubmitGuard, type ResubmitRequest } from './resubmit.guard.js';

// @types/multer is not a dependency: only the parts of the uploaded file used here.
interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
}

interface FormRequest {
  is(type: string): string | false | null;
}

interface Reply {
  setHeader(name: string, value: string): unknown;
  status(code: number): { json(body: unknown): unknown };
}

const NO_STORE = 'no-store';

const imageUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 12, fieldSize: 2048, parts: 14 },
});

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
  @UseInterceptors(imageUpload)
  async register(
    @Req() request: FormRequest,
    @Res({ passthrough: true }) response: Pick<Reply, 'setHeader'>,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: UploadedImage,
  ): Promise<{ id: string; status: 'pending' }> {
    response.setHeader('Cache-Control', NO_STORE);
    const { fields, image } = await this.checked(request, body, file);
    const id = this.registry.create(fields, image, this.now());
    return { id, status: 'pending' };
  }

  // The guard has already set `resubmit` on the request in these three; a missing one means it was bypassed.
  @Get('resubmit')
  @UseGuards(ResubmitGuard)
  rejected(@Req() request: ResubmitRequest): RejectedListing {
    const { listing } = request.resubmit ?? invalidLink();
    return {
      name: listing.name, category: listing.category as Category, city: listing.city,
      neighborhood: listing.neighborhood, phone: listing.phone, submitterPhone: listing.submitterPhone,
      opens: listing.opens, closes: listing.closes, fridayOffsetMinutes: listing.fridayOffsetMinutes,
      rejectionReason: listing.rejectionReason ?? '', hasImage: listing.hasImage,
    };
  }

  @Get('resubmit/image')
  @UseGuards(ResubmitGuard)
  @Header('X-Content-Type-Options', 'nosniff')
  rejectedImage(@Req() request: ResubmitRequest): StreamableFile {
    const { listing } = request.resubmit ?? invalidLink();
    const image = this.registry.image(listing.id);
    if (!image) throw new HttpException({ error: 'not_found' }, HttpStatus.NOT_FOUND);
    return new StreamableFile(image.bytes, { type: image.type });
  }

  @Post('resubmit')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ResubmitGuard)
  @UseFilters(UploadLimitFilter)
  @UseInterceptors(imageUpload)
  async resubmit(
    @Req() request: FormRequest & ResubmitRequest,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: UploadedImage,
  ): Promise<{ status: 'pending' }> {
    const { code } = request.resubmit ?? invalidLink();
    const { fields, image } = await this.checked(request, body, file);
    const change = image ?? (body.removeImage === 'true' ? null : undefined);
    // The code may have been used while this upload was read, so the registry checks it again.
    if (!this.registry.resubmit(code, fields, change, this.now())) invalidLink();
    return { status: 'pending' };
  }

  /** The form and image checks of a registration, which a resubmission has to pass too. */
  private async checked(
    request: FormRequest, body: Record<string, unknown>, file: UploadedImage | undefined,
  ): Promise<{ fields: RegistrationFields; image: StoredImage | null }> {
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
    return { fields: result.value, image };
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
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
