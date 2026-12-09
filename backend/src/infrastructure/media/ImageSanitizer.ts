import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { Errors } from '../../domain/errors/AppError.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface SanitizedImageResult {
  buffer: Buffer;
  thumbBuffer: Buffer;
  mime: string;
  width: number;
  height: number;
  phash: string;
  phashPrefix: string;
}

export class ImageSanitizer {
  /**
   * Computes a 64-bit difference hash (dHash) from a 9x8 grayscale thumbnail.
   */
  public async computeDHash(input: Buffer): Promise<{ phash: string; phashPrefix: string }> {
    const { data } = await sharp(input)
      .grayscale()
      .resize(9, 8, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const left = data[y * 9 + x];
        const right = data[y * 9 + x + 1];
        bits += left > right ? '1' : '0';
      }
    }

    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }

    return {
      phash: hex,
      phashPrefix: hex.slice(0, 4),
    };
  }

  public async sanitizeListingPhoto(rawBuffer: Buffer, maxBytes = 5 * 1024 * 1024): Promise<SanitizedImageResult> {
    if (rawBuffer.byteLength > maxBytes) {
      throw Errors.payloadTooLarge('Listing photo exceeds 5MB limit');
    }

    const detected = await fileTypeFromBuffer(rawBuffer);
    if (!detected || !ALLOWED_IMAGE_MIMES.has(detected.mime)) {
      throw Errors.unsupportedMediaType('Only JPEG, PNG, and WebP images are allowed');
    }

    // Re-encode to WebP and strip all EXIF/GPS/XMP metadata
    const main = await sharp(rawBuffer)
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    const thumbBuffer = await sharp(main.data)
      .resize(400, 400, { fit: 'cover' })
      .webp({ quality: 75 })
      .toBuffer();

    const { phash, phashPrefix } = await this.computeDHash(main.data);

    return {
      buffer: main.data,
      thumbBuffer,
      mime: 'image/webp',
      width: main.info.width,
      height: main.info.height,
      phash,
      phashPrefix,
    };
  }

  public async sanitizeKycImage(rawBuffer: Buffer, maxBytes = 8 * 1024 * 1024): Promise<Buffer> {
    if (rawBuffer.byteLength > maxBytes) {
      throw Errors.payloadTooLarge('KYC image exceeds 8MB limit');
    }
    const detected = await fileTypeFromBuffer(rawBuffer);
    if (!detected || !ALLOWED_IMAGE_MIMES.has(detected.mime)) {
      throw Errors.unsupportedMediaType('Only JPEG, PNG, and WebP images are allowed for KYC');
    }
    return sharp(rawBuffer)
      .rotate()
      .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
  }
}

export const imageSanitizer = new ImageSanitizer();
