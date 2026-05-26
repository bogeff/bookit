import type { Response } from "express";
import type { ZodError, ZodSchema } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// Response shape — every API endpoint follows the same envelope:
//   { success: true,  data: <payload> }
//   { success: false, error: { code, message, details? } }
//
// Helpers below remove ~40 lines of repetition in every route file and make
// it impossible to accidentally drift the shape (e.g. forgetting `success`
// or returning a raw payload).
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiOkBody<T> {
  success: true;
  data: T;
}

export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data } satisfies ApiOkBody<T>);
}

export function created<T>(res: Response, data: T): void {
  ok(res, data, 201);
}

export function noContent(res: Response): void {
  ok(res, null, 200);
}

export function error(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: ApiErrorBody = { success: false, error: { code, message } };
  if (details !== undefined) body.error.details = details;
  res.status(status).json(body);
}

// Convenience wrappers for the common cases — each takes a Response and
// optional context for the error message.
export const badRequest = (res: Response, message: string, details?: unknown) =>
  error(res, 400, "VALIDATION_ERROR", message, details);

export const unauthorized = (res: Response, message = "Not authenticated") =>
  error(res, 401, "UNAUTHORIZED", message);

export const forbidden = (res: Response, message = "Insufficient permissions") =>
  error(res, 403, "FORBIDDEN", message);

export const notFound = (res: Response, message = "Not found") =>
  error(res, 404, "NOT_FOUND", message);

export const conflict = (res: Response, code: string, message: string) =>
  error(res, 409, code, message);

export const internalError = (res: Response, message = "Internal server error") =>
  error(res, 500, "INTERNAL_ERROR", message);

// ─────────────────────────────────────────────────────────────────────────────
// Zod helper — parse req.body and send a 400 on failure. Returns the parsed
// data on success or null on failure (the response has already been sent).
//
// Usage:
//   const data = parseBody(req.body, schema, res);
//   if (!data) return;
// ─────────────────────────────────────────────────────────────────────────────

export function parseBody<T>(
  body: unknown,
  schema: ZodSchema<T>,
  res: Response,
): T | null {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    badRequest(res, "Invalid request body", (parsed.error as ZodError).flatten());
    return null;
  }
  return parsed.data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pagination — standard ?page=N&limit=N query parsing with sane bounds.
// Returns the canonical { page, limit, offset } triple used by every list
// endpoint. Limits are clamped to [1, MAX_LIMIT] to guard against
// "?limit=1000000" memory attacks.
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export function parsePagination(query: Record<string, unknown>): PaginationParams {
  const rawPage = Number.parseInt(typeof query.page === "string" ? query.page : "1", 10);
  const rawLimit = Number.parseInt(
    typeof query.limit === "string" ? query.limit : String(DEFAULT_PAGE_LIMIT),
    10,
  );

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit))
    : DEFAULT_PAGE_LIMIT;

  return { page, limit, offset: (page - 1) * limit };
}

export interface PaginatedPayload<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}

export function paginated<T>(
  res: Response,
  items: T[],
  total: number,
  pagination: Pick<PaginationParams, "page" | "limit">,
): void {
  ok<PaginatedPayload<T>>(res, {
    items,
    total,
    page: pagination.page,
    totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
  });
}
