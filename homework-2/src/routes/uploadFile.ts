import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { HttpError } from '../errors/httpError';
import { IMPORT_MAX_BYTES } from '../models/ticket';

export const FILE_FIELD = 'file';

const readSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMPORT_MAX_BYTES, files: 1, fields: 0 },
}).single(FILE_FIELD);

// multer and busboy raise errors without an HTTP status.
function toHttpError(error: unknown): unknown {
  if (error instanceof MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new HttpError(
        413,
        'PAYLOAD_TOO_LARGE',
        'File must not exceed 1 MB',
      );
    }
    return new HttpError(
      400,
      'VALIDATION_ERROR',
      `${error.message}: send exactly one file in the "${FILE_FIELD}" field`,
    );
  }
  if (error instanceof Error) {
    return new HttpError(
      400,
      'BAD_REQUEST',
      `Malformed multipart request: ${error.message}`,
    );
  }
  return error;
}

export const uploadFile: RequestHandler = (req, res, next) => {
  readSingleFile(req, res, (error?: unknown) => {
    next(error ? toHttpError(error) : undefined);
  });
};
