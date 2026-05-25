// ── Roles ─────────────────────────────────────────────────────────────────────

export type Role =
  | "internalAdmin"
  | "internalManager"
  | "clientAdmin"
  | "clientManager"
  | "user";

// ── Booking ───────────────────────────────────────────────────────────────────

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "no_show"
  | "completed";

export type CancellationInitiator = "customer" | "business";

// ── Payments ──────────────────────────────────────────────────────────────────

export type DepositMode = "fixed" | "percentage";

export type PaymentType = "deposit" | "penalty";

export type PaymentStatus = "pending" | "completed" | "failed" | "refunded";

// ── Business ──────────────────────────────────────────────────────────────────

export type BusinessStatus = "pending" | "approved" | "suspended";

// ── Notifications ─────────────────────────────────────────────────────────────

export type NotificationChannel = "sms" | "email";

export type SupportedLocale = "mk" | "en" | "sq";

// ── Auth / JWT ────────────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string; // user UUID
  role: Role;
  businessId?: string; // present for clientAdmin and clientManager
  impersonating?: boolean;
  originalAdminId?: string; // set when internalAdmin impersonates
  iat?: number;
  exp?: number;
}

export interface BookingTokenPayload {
  phone: string; // E.164
  type: "booking";
  iat?: number;
  exp?: number;
}

// ── API response shapes ───────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResult<T> = ApiResponse<T> | ApiError;

// ── Slot ──────────────────────────────────────────────────────────────────────

export interface AvailableSlot {
  start: string; // ISO 8601
  end: string;   // ISO 8601
  staffId: string;
  staffName: string;
  // Whether this slot can be booked. Undefined means available (legacy/back-compat
  // for callers that don't know about this field). When false, staffId/staffName
  // may be empty strings — the slot is shown but not selectable.
  available?: boolean;
}

// ── Deposit config ────────────────────────────────────────────────────────────

export interface DepositConfig {
  mode: DepositMode;
  amount: number; // MKD fixed amount or percentage (0–100)
  deadlineHours: number; // how many hours before appointment deposit must be paid
}
