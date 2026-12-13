export type ErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'SERVER'
  | 'INTEGRITY'
  | 'INVALID_DATA'
  | 'STORAGE'
  | 'PERMISSION'
  | 'GPS_OFF'
  | 'NOT_FOUND'
  | 'CANCELLED'
  | 'UNKNOWN';

const DEFAULTS: Record<ErrorCode, { retryable: boolean; messageKey: string }> = {
  NETWORK: { retryable: true, messageKey: 'errors.network' },
  TIMEOUT: { retryable: true, messageKey: 'errors.timeout' },
  SERVER: { retryable: true, messageKey: 'errors.server' },
  INTEGRITY: { retryable: true, messageKey: 'errors.integrity' },
  INVALID_DATA: { retryable: false, messageKey: 'errors.invalidData' },
  STORAGE: { retryable: false, messageKey: 'errors.storage' },
  PERMISSION: { retryable: false, messageKey: 'errors.permission' },
  GPS_OFF: { retryable: false, messageKey: 'errors.gpsOff' },
  NOT_FOUND: { retryable: false, messageKey: 'errors.notFound' },
  CANCELLED: { retryable: true, messageKey: 'errors.unknown' },
  UNKNOWN: { retryable: true, messageKey: 'errors.unknown' },
};

/** Erreur typée : jamais de code brut affiché, toujours une clé i18n. */
export class AppError extends Error {
  readonly retryable: boolean;
  readonly messageKey: string;

  constructor(
    readonly code: ErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
    this.name = 'AppError';
    this.retryable = DEFAULTS[code].retryable;
    this.messageKey = DEFAULTS[code].messageKey;
  }

  static from(err: unknown): AppError {
    return err instanceof AppError ? err : new AppError('UNKNOWN', err instanceof Error ? err.message : undefined);
  }
}
