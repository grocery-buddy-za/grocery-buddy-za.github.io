import type {ErrorRequestHandler, NextFunction, Request, RequestHandler, Response} from 'express';

export interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
  name?: string;
  message?: string;
  body?: unknown;
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function resolveErrorStatus(err: unknown): number {
  const e = err && typeof err === 'object' ? (err as HttpLikeError) : {};
  const rawStatus = typeof e.status === 'number' ? e.status : e.statusCode;

  if (e.type === 'entity.too.large' || rawStatus === 413) {
    return 413;
  }
  if (
    e.type === 'entity.parse.failed' ||
    (e.name === 'SyntaxError' && rawStatus === 400 && 'body' in e)
  ) {
    return 400;
  }
  if (typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600) {
    return rawStatus;
  }
  return 500;
}

export function formatShortErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as HttpLikeError;
    const name = typeof e.name === 'string' && e.name.trim() ? e.name.trim() : 'Error';
    const msg =
      typeof e.message === 'string' && e.message.trim()
        ? e.message.replace(/\s+/g, ' ').trim().slice(0, 140)
        : 'Unexpected error';
    return `${name}: ${msg}`;
  }
  if (typeof err === 'string' && err.trim()) {
    return err.replace(/\s+/g, ' ').trim().slice(0, 140);
  }
  return 'Unexpected error';
}

export function createErrorHandler(
  log: (line: string) => void = (line) => console.error(line)
): ErrorRequestHandler {
  return (err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }
    const status = resolveErrorStatus(err);
    const shortMsg = formatShortErrorMessage(err);
    const method = typeof req.method === 'string' ? req.method : 'UNKNOWN';
    const routePath = typeof req.path === 'string' ? req.path : '/';
    // Log only a short message with no stack trace, request body, query params, or personal data.
    log(`[http ${status}] ${method} ${routePath} - ${shortMsg}`);
    return res.status(status).json({error: 'Something went wrong'});
  };
}
