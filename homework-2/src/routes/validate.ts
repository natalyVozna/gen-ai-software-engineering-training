import type { z } from 'zod';
import { HttpError } from '../errors/httpError';
import { toErrorDetails } from '../models/errorDetails';

type RequestPart = 'body' | 'query';

export function validate<T extends z.ZodType>(
  schema: T,
  data: unknown,
  part: RequestPart,
): z.output<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new HttpError(
    400,
    'VALIDATION_ERROR',
    `Invalid request ${part}`,
    toErrorDetails(result.error.issues, part),
  );
}
