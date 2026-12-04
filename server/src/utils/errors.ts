export interface ErrorDetail {
  field: string;
  message: string;
}

/**
 * Throw from anywhere; the central errorHandler formats it per docs/04:
 * `{ error: { code, message, details? } }`.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message ?? code);
    this.name = 'AppError';
  }
}
