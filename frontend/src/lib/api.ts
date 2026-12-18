const BASE = (import.meta.env.VITE_API_URL as string | undefined) || "/api/v1";
const TOKEN_KEY = "vb_token";

export type User = { id: string; full_name: string; email: string };
export type Account = {
  id: string;
  account_number: string;
  account_name: string;
  balance: string;
  currency: string;
  created_at: string;
};
export type Transaction = {
  id: string;
  reference: string;
  entry_type: "OPENING" | "TRANSFER";
  direction: "DEBIT" | "CREDIT";
  amount: string;
  balance_after: string;
  status: string;
  note: string | null;
  created_at: string;
  account_id: string;
  account_name: string;
  account_number: string;
  counterparty_name: string | null;
  counterparty_account_number: string | null;
};
export type TransactionPage = { items: Transaction[]; total: number; limit: number; offset: number };
export type Transfer = {
  id: string;
  reference: string;
  sender_account_id: string;
  receiver_account_id: string;
  amount: string;
  note: string | null;
  status: string;
  created_at: string;
};
export type Lookup = { account_number: string; holder_name: string; is_own: boolean };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

function readableError(data: unknown): string {
  const detail = (data as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as { msg?: string; loc?: (string | number)[] };
    const field = first.loc?.[first.loc.length - 1];
    const msg = (first.msg ?? "Check the details and try again").replace(/^Value error, /, "");
    const labels: Record<string, string> = {
      full_name: "Full name",
      email: "Email",
      password: "Password",
      amount: "Amount",
      account_name: "Account name",
      opening_balance: "Opening balance",
      receiver_account_number: "Account number",
      note: "Note",
    };
    return typeof field === "string" && labels[field] ? `${labels[field]}: ${msg}` : msg;
  }
  return "Something went wrong. Try again.";
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string>; auth?: boolean } = {},
): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(token && options.auth !== false ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && options.auth !== false && token) onUnauthorized();
    throw new ApiError(readableError(data), res.status);
  }
  return data as T;
}
