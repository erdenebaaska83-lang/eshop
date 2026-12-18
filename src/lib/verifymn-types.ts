// Shared Verify.MN types and the API error class. Kept apart from verifymn.ts so the mock adapter can use them
// without a circular import. Checked against https://verify.mn/openapi.json (info.version 1.42.0) on 2026-12-18.

export type InvoiceStatus = "OPEN" | "PAID" | "EXPIRED";
export type BankLink = { name: string; logo: string; link: string };
export type Invoice = {
  invoiceId: string;
  status: InvoiceStatus;
  amount: number;
  description: string;
  qrText?: string;
  /** Raw base64 PNG (no data: prefix). */
  qrImage?: string;
  urls?: BankLink[];
  expiresAt: string;
  paidAt?: string | null;
};
export type Receipt = {
  ddtd: string;
  status: "ISSUED";
  amount: number;
  vat: number;
  /** lottery and qrData come only in the FIRST response (null on an idempotent replay); store them at once. */
  lottery?: string | null;
  qrData?: string | null;
  date: string;
};

/** API error. Branch on `code` (or `status` for 429); `message` is human-readable Mongolian. */
export class VerifyError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "VerifyError";
  }
  /** Same key + same body may be resent: 5xx, 424 THIRD_PARTY/RESULT_UNKNOWN, 429, 409 IDEMPOTENCY_IN_PROGRESS, network. */
  get retryable() {
    return this.status === 0 || this.status >= 500 || this.status === 424 || this.status === 429 || this.code === "IDEMPOTENCY_IN_PROGRESS";
  }
  /** Account/config problems an admin must fix (alert, don't just retry). */
  get needsAdmin() {
    return ["UNAUTHORIZED", "INSUFFICIENT_BALANCE", "SCOPE_NOT_ALLOWED", "SERVICE_DISABLED", "RESTRICTED", "IP_NOT_ALLOWED", "SETTINGS_INCOMPLETE", "ACCOUNT_FROZEN"].includes(
      this.code,
    );
  }
}
