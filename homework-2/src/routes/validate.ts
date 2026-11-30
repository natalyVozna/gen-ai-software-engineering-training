import type { z } from 'zod';
import { type ErrorDetail, HttpError } from '../errors/httpError';

type RequestPart = 'body' | 'query';

function toDetails(issue: z.core.$ZodIssue, part: RequestPart): ErrorDetail[] {
  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((key) => ({
      field: [...issue.path, key].join('.'),
      message: 'Unknown field',
    }));
  }
  return [{ field: issue.path.join('.') || part, message: issue.message }];
}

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
    result.error.issues.flatMap((issue) => toDetails(issue, part)),
  );
}
