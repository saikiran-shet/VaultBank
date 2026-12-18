import { ArrowDownLeft, ArrowUpRight, Check, Landmark } from "lucide-react";
import type { Transaction } from "../lib/api";
import { formatAccountNumber, formatDate, formatDateTime, formatTime, money, signedMoney } from "../lib/format";
import { CopyButton, Modal } from "./ui";

export const txTitle = (t: Transaction) =>
  t.entry_type === "OPENING"
    ? "Opening balance"
    : t.direction === "DEBIT"
      ? `To ${t.counterparty_name ?? "account"}`
      : `From ${t.counterparty_name ?? "account"}`;

function TxIcon({ t }: { t: Transaction }) {
  const Icon = t.entry_type === "OPENING" ? Landmark : t.direction === "CREDIT" ? ArrowDownLeft : ArrowUpRight;
  const tone = t.direction === "CREDIT" ? "bg-positive-soft text-positive" : "bg-surface-2 text-muted";
  return (
    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${tone}`}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function Amount({ t, className = "" }: { t: Transaction; className?: string }) {
  return (
    <span className={`font-medium tabular-nums ${t.direction === "CREDIT" ? "text-positive" : "text-ink"} ${className}`}>
      {signedMoney(t.amount, t.direction)}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-positive-soft px-2 py-0.5 text-xs font-medium capitalize text-positive">
      <Check className="size-3" aria-hidden />
      {status}
    </span>
  );
}

/** Compact list used on the dashboard and account pages. */
export function TransactionList({ items, onSelect }: { items: Transaction[]; onSelect: (t: Transaction) => void }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            onClick={() => onSelect(t)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5"
          >
            <TxIcon t={t} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{txTitle(t)}</span>
              <span className="block truncate text-sm text-muted">{t.account_name}</span>
            </span>
            <span className="text-right">
              <Amount t={t} className="block text-sm" />
              <span className="block text-sm text-muted">{formatDate(t.created_at)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Full table on wide screens, list on narrow screens. */
export function TransactionTable({ items, onSelect }: { items: Transaction[]; onSelect: (t: Transaction) => void }) {
  return (
    <>
      <div className="hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-5 py-3 font-medium">Date</th>
              <th className="px-3 py-3 font-medium">Details</th>
              <th className="px-3 py-3 font-medium">Account</th>
              <th className="px-3 py-3 font-medium">Status</th>
              <th className="px-5 py-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((t) => (
              <tr key={t.id} className="cursor-pointer transition-colors hover:bg-surface-2" onClick={() => onSelect(t)}>
                <td className="whitespace-nowrap px-5 py-3">
                  <div>{formatDate(t.created_at)}</div>
                  <div className="text-muted">{formatTime(t.created_at)}</div>
                </td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(t);
                    }}
                    className="text-left font-medium hover:underline"
                  >
                    {txTitle(t)}
                  </button>
                  <div className="max-w-[18rem] truncate text-muted">{t.note ?? "No note"}</div>
                </td>
                <td className="px-3 py-3">
                  <div>{t.account_name}</div>
                  <div className="text-muted">{formatAccountNumber(t.account_number)}</div>
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status={t.status} />
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-right">
                  <Amount t={t} />
                  <div className="text-muted tabular-nums">Balance {money(t.balance_after)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden">
        <TransactionList items={items} onSelect={onSelect} />
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-2.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
    </div>
  );
}

export function TransactionDetail({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  return (
    <Modal open={Boolean(tx)} onClose={onClose} title="Transaction details">
      {tx && (
        <div>
          <div className="mb-4 text-center">
            <Amount t={tx} className="text-3xl" />
            <div className="mt-2">
              <StatusBadge status={tx.status} />
            </div>
          </div>
          <dl className="divide-y divide-line border-y border-line text-sm">
            <Row label="Type">{tx.entry_type === "OPENING" ? "Opening balance" : tx.direction === "CREDIT" ? "Incoming transfer" : "Outgoing transfer"}</Row>
            <Row label="Date and time">{formatDateTime(tx.created_at)}</Row>
            <Row label="Reference">
              <span className="inline-flex items-center gap-1">
                <span className="tabular-nums">{tx.reference}</span>
                <CopyButton value={tx.reference} label="Copy reference" />
              </span>
            </Row>
            <Row label="Your account">
              {tx.account_name}
              <div className="font-normal text-muted">{formatAccountNumber(tx.account_number)}</div>
            </Row>
            {tx.entry_type === "TRANSFER" && (
              <Row label={tx.direction === "DEBIT" ? "Recipient" : "Sender"}>
                {tx.counterparty_name}
                <div className="font-normal text-muted">
                  {tx.counterparty_account_number ? formatAccountNumber(tx.counterparty_account_number) : ""}
                </div>
              </Row>
            )}
            {tx.entry_type === "TRANSFER" && <Row label="Note">{tx.note ?? "None"}</Row>}
            <Row label="Balance after">{money(tx.balance_after)}</Row>
          </dl>
        </div>
      )}
    </Modal>
  );
}
