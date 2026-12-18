import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { api, type Transaction, type TransactionPage } from "../lib/api";
import { useAccounts } from "../lib/accounts";
import { Alert, Button, EmptyState, Input, PageHeader, Select, Spinner } from "../components/ui";
import { TransactionDetail, TransactionTable } from "../components/Transactions";

const PAGE = 15;

export default function Transactions() {
  const { accounts } = useAccounts();
  const [params] = useSearchParams();
  const [account, setAccount] = useState(params.get("account") ?? "");
  const [direction, setDirection] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<TransactionPage | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => setOffset(0), [account, direction, from, to, debounced]);

  useEffect(() => {
    const qs = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
    if (account) qs.set("account_id", account);
    if (direction) qs.set("direction", direction);
    if (from) qs.set("date_from", from);
    if (to) qs.set("date_to", to);
    if (debounced) qs.set("q", debounced);
    let cancelled = false;
    setError("");
    api<TransactionPage>(`/transactions?${qs}`)
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [account, direction, from, to, debounced, offset]);

  const filtered = Boolean(account || direction || from || to || query);
  const clear = () => {
    setAccount("");
    setDirection("");
    setFrom("");
    setTo("");
    setQuery("");
  };
  const end = data ? Math.min(offset + data.items.length, data.total) : 0;

  return (
    <div>
      <PageHeader title="Transactions" />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="f-search" className="sr-only">Search</label>
          <Input id="f-search" type="search" placeholder="Search reference or note" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div>
          <label htmlFor="f-account" className="sr-only">Account</label>
          <Select id="f-account" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.account_name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="f-type" className="sr-only">Type</label>
          <Select id="f-type" value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="">All types</option>
            <option value="CREDIT">Incoming</option>
            <option value="DEBIT">Outgoing</option>
          </Select>
        </div>
        <div>
          <label htmlFor="f-from" className="sr-only">From date</label>
          <Input id="f-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        </div>
        <div>
          <label htmlFor="f-to" className="sr-only">To date</label>
          <Input id="f-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
      </div>
      {filtered && (
        <div className="mb-4">
          <Button variant="ghost" onClick={clear} className="h-8 px-2">
            <X className="size-4" aria-hidden />
            Clear filters
          </Button>
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {!data ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <EmptyState title={filtered ? "No transactions match these filters" : "No transactions yet"} />
        ) : (
          <TransactionTable items={data.items} onSelect={setSelected} />
        )}
      </div>

      {data && data.total > 0 && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted">
          <span>
            {offset + 1}–{end} of {data.total}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} aria-label="Previous page">
              <ChevronLeft className="size-4" aria-hidden />
              Previous
            </Button>
            <Button variant="secondary" disabled={end >= data.total} onClick={() => setOffset(offset + PAGE)} aria-label="Next page">
              Next
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}
      <TransactionDetail tx={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
