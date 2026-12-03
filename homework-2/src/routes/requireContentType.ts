import type { RequestHandler } from 'express';
import { HttpError } from '../errors/httpError';

// A request without a body and without Content-Type passes through,
// so that validation answers it with 400.
export function requireContentType(expected: string): RequestHandler {
  return (req, _res, next) => {
    const contentType = req.get('content-type');
    const hasBody =
      req.get('transfer-encoding') !== undefined ||
      Number(req.get('content-length')) > 0;
    const mediaType = contentType?.split(';')[0]?.trim().toLowerCase();

    if ((contentType !== undefined || hasBody) && mediaType !== expected) {
      next(
        new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          `Content-Type must be ${expected}`,
        ),
      );
      return;
    }
    next();
  };
}
