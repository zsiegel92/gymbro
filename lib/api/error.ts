export class ApiError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

import { DatabaseError } from "pg";

export function foreignKeyConflict(error: unknown, message: string): never {
  const cause = error instanceof Error ? error.cause : undefined;
  if (cause instanceof DatabaseError && cause.code === "23503") {
    throw new ApiError(409, message);
  }
  throw error;
}
