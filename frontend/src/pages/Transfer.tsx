import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { api, ApiError, type Lookup, type Transfer as TransferResult } from "../lib/api";
import { useAccounts } from "../lib/accounts";
import { digitsOnly, formatAccountNumber, money, toPaise } from "../lib/format";
import { validateTransfer, type TransferErrors } from "../lib/transfer";
import { Alert, Button, CopyButton, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner } from "../components/ui";

type LookupState = { status: "idle" } | { status: "loading" } | { status: "found"; data: Lookup } | { status: "error"; message: string };

export default function Transfer() {
  const { accounts, loaded, refresh } = useAccounts();
  const [params] = useSearchParams();
  const [fromId, setFromId] = useState(params.get("from") ?? "");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<TransferErrors>({});
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [result, setResult] = useState<{ transfer: TransferResult; newBalance: string; toName: string } | null>(null);
  const keyRef = useRef<{ sig: string; key: string } | null>(null);

  const from = accounts.find((a) => a.id === fromId) ?? null;
  const toDigits = digitsOnly(to);

  useEffect(() => {
    if (!fromId && accounts.length) setFromId(accounts[0]!.id);
  }, [accounts, fromId]);

  useEffect(() => {
    if (toDigits.length !== 12) {
      setLookup({ status: "idle" });
      return;
    }
    let cancelled = false;
    setLookup({ status: "loading" });
    api<Lookup>(`/accounts/lookup?number=${toDigits}`)
      .then((data) => !cancelled && setLookup({ status: "found", data }))
      .catch((e: Error) => !cancelled && setLookup({ status: "error", message: e.message }));
    return () => {
      cancelled = true;
    };
  }, [toDigits]);

  const ownOthers = useMemo(() => accounts.filter((a) => a.id !== fromId), [accounts, fromId]);

  function review(e: FormEvent) {
    e.preventDefault();
    setServerError("");
    const errs = validateTransfer({
      fromBalance: from?.balance ?? null,
      fromNumber: from?.account_number ?? null,
      toDigits,
      amount,
    });
    if (!errs.to && lookup.status === "error") errs.to = lookup.message;
    if (!errs.to && lookup.status === "loading") errs.to = "Checking the account number. Try again in a moment.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setReviewing(true);
  }

  async function confirm() {
    if (!from || lookup.status !== "found") return;
    const normalised = ((toPaise(amount) ?? 0) / 100).toFixed(2);
    // The same key is reused for retries of the same request so a double click or retry can't charge twice.
    const sig = `${from.id}|${toDigits}|${normalised}|${note.trim()}`;
    if (keyRef.current?.sig !== sig) keyRef.current = { sig, key: crypto.randomUUID() };

    setBusy(true);
    setServerError("");
    try {
      const transfer = await api<TransferResult>("/transfers", {
        body: { sender_account_id: from.id, receiver_account_number: toDigits, amount: normalised, note: note.trim() || null },
        headers: { "Idempotency-Key": keyRef.current.key },
      });
      const newBalance = ((toPaise(from.balance) ?? 0) - (toPaise(normalised) ?? 0)) / 100;
      setResult({ transfer, newBalance: newBalance.toFixed(2), toName: lookup.data.holder_name });
      setReviewing(false);
      await refresh();
    } catch (err) {
      const e = err as ApiError;
      if (e.status !== 0 && e.status !== 500) keyRef.current = null;
      setServerError(e.message);
      if (e.status === 400) await refresh();
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setResult(null);
    setTo("");
    setAmount("");
    setNote("");
    setErrors({});
    keyRef.current = null;
  }

  if (!loaded) return <Spinner />;

  if (accounts.length === 0)
    return (
      <div>
        <PageHeader title="Transfer" />
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState title="Create an account to start sending money">
            <Link to="/accounts" className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink">
              Go to accounts
            </Link>
          </EmptyState>
        </div>
      </div>
    );

  if (result)
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center sm:p-8">
          <CheckCircle2 className="mx-auto size-12 text-positive" aria-hidden />
          <h1 className="mt-4 text-xl font-semibold">Transfer completed</h1>
          <p className="mt-3 text-3xl font-semibold tabular-nums">{money(result.transfer.amount)}</p>
          <p className="mt-1 text-sm text-muted">sent to {result.toName}</p>
          <dl className="mt-6 divide-y divide-line border-y border-line text-left text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">Reference</dt>
              <dd className="inline-flex items-center gap-1 font-medium tabular-nums">
                {result.transfer.reference}
                <CopyButton value={result.transfer.reference} label="Copy reference" />
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">From</dt>
              <dd className="font-medium">{from?.account_name}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">Balance now</dt>
              <dd className="font-medium tabular-nums">{money(result.newBalance)}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/transactions" className="inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:brightness-110">
              View transactions
            </Link>
            <Button variant="secondary" onClick={reset}>
              New transfer
            </Button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Transfer" />
      <form onSubmit={review} noValidate className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <Field label="From" error={errors.from} hint={from ? `Available ${money(from.balance)}` : undefined}>
          {({ id, describedBy, invalid }) => (
            <Select id={id} aria-describedby={describedBy} invalid={invalid} value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_name} ({formatAccountNumber(a.account_number)})
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label="To (account number)"
          error={errors.to}
          hint={
            lookup.status === "loading" ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Checking account
              </span>
            ) : lookup.status === "found" ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-positive">
                <ShieldCheck className="size-4" aria-hidden />
                {lookup.data.holder_name}
                {lookup.data.is_own ? " (your account)" : ""}
              </span>
            ) : lookup.status === "error" ? (
              <span className="text-negative">{lookup.message}</span>
            ) : undefined
          }
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="0000 0000 0000"
            />
          )}
        </Field>

        {ownOthers.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-2" aria-label="Your other accounts">
            {ownOthers.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setTo(a.account_number)}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                  toDigits === a.account_number ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {a.account_name}
              </button>
            ))}
          </div>
        )}

        <Field label="Amount (INR)" error={errors.amount}>
          {({ id, describedBy, invalid }) => (
            <Input id={id} aria-describedby={describedBy} invalid={invalid} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
          )}
        </Field>

        <Field label="Note (optional)">
          {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} />}
        </Field>

        <Button type="submit" block>
          Review transfer
        </Button>
      </form>

      <Modal open={reviewing} onClose={() => !busy && setReviewing(false)} title="Confirm transfer">
        {from && lookup.status === "found" && (
          <div className="space-y-5">
            {serverError && <Alert>{serverError}</Alert>}
            <div className="text-center">
              <p className="text-3xl font-semibold tabular-nums">{money(((toPaise(amount) ?? 0) / 100).toFixed(2))}</p>
            </div>
            <dl className="divide-y divide-line border-y border-line text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted">From</dt>
                <dd className="text-right font-medium">
                  {from.account_name}
                  <div className="font-normal text-muted">{formatAccountNumber(from.account_number)}</div>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted">To</dt>
                <dd className="text-right font-medium">
                  {lookup.data.holder_name}
                  <div className="font-normal text-muted">{formatAccountNumber(toDigits)}</div>
                </dd>
              </div>
              {note.trim() && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted">Note</dt>
                  <dd className="break-words text-right font-medium">{note.trim()}</dd>
                </div>
              )}
            </dl>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReviewing(false)} disabled={busy}>
                Edit
              </Button>
              <Button onClick={confirm} loading={busy}>
                Confirm transfer
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
