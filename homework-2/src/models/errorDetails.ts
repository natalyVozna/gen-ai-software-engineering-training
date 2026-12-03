import type { z } from 'zod';
import type { ErrorDetail } from '../errors/httpError';

export function toErrorDetails(
  issues: z.core.$ZodIssue[],
  rootField: string,
): ErrorDetail[] {
  return issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: 'Unknown field',
      }));
    }
    return [
      { field: issue.path.join('.') || rootField, message: issue.message },
    ];
  });
}
