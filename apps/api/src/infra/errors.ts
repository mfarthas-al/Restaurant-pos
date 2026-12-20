import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { PROBLEM_CONTENT_TYPE, problem, type ErrorCode, type ProblemDetails } from '@pos/contracts';
import type { Response } from 'express';

/** Throw this from handlers: it becomes an application/problem+json response (doc 09). */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly detail?: string,
    readonly extra: Partial<ProblemDetails> = {},
  ) {
    super(detail ?? code);
  }
}

const STATUS_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
};

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('API');

  catch(err: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let body: ProblemDetails;
    if (err instanceof ApiError) {
      body = problem(err.code, err.detail, err.extra);
    } else if (err instanceof HttpException) {
      const status = err.getStatus();
      const code = STATUS_CODES[status];
      if (!code) {
        // e.g. 503 from the health check: keep its own body
        res.status(status).json(err.getResponse());
        return;
      }
      body = problem(code);
    } else if (isLastOwner(err)) {
      body = problem('LAST_OWNER');
    } else {
      this.log.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
      body = problem('INTERNAL_ERROR');
    }
    res.status(body.status).type(PROBLEM_CONTENT_TYPE).send(JSON.stringify(body));
  }
}

/** The database's last-owner guard (migration 0002) raises SQLSTATE P0002. */
function isLastOwner(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P0002';
}
