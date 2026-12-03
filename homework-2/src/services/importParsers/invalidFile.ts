import { HttpError } from '../../errors/httpError';

export function invalidFile(message: string): HttpError {
  return new HttpError(400, 'INVALID_FILE', message);
}
