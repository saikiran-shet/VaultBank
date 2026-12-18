const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

export const money = (value: string | number) => inr.format(Number(value));

export const signedMoney = (value: string | number, direction: "DEBIT" | "CREDIT") =>
  `${direction === "CREDIT" ? "+" : "\u2212"}${inr.format(Number(value))}`;

export const formatAccountNumber = (n: string) => n.replace(/(\d{4})(?=\d)/g, "$1 ").trim();

export const digitsOnly = (s: string) => s.replace(/\D/g, "");

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso)).toUpperCase();
export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;

/** Convert a validated amount string to integer paise so comparisons never use floating point. */
export function toPaise(value: string): number | null {
  const v = value.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const [whole, frac = ""] = v.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
