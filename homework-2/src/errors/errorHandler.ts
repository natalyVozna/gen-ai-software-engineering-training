import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from './httpError';

// Errors that Express, its router and the body parser raise for bad requests.
interface ClientError extends Error {
  status: number;
  type?: string;
}

function isClientError(err: unknown): err is ClientError {
  if (!(err instanceof Error)) return false;
  const { status } = err as Partial<ClientError>;
  return typeof status === 'number' && status >= 400 && status < 500;
}

function toHttpError(err: unknown): HttpError | null {
  if (err instanceof HttpError) return err;
  if (!isClientError(err)) return null;
  if (err.type === 'entity.parse.failed') {
    return new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (err.status === 413) {
    return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  if (err.status === 415) {
    return new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', err.message);
  }
  return new HttpError(err.status, 'BAD_REQUEST', err.message);
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new HttpError(
      404,
      'NOT_FOUND',
      `Route ${req.method} ${req.path} not found`,
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const httpError = toHttpError(err);
  if (!httpError) {
    console.error(err);
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    return;
  }
  const { status, code, message, details } = httpError;
  res.status(status).json({ error: { code, message, details } });
};
