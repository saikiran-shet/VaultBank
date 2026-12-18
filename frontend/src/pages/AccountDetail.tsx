import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { api, type Account, type Transaction, type TransactionPage } from "../lib/api";
import { formatAccountNumber, formatDate, money } from "../lib/format";
import { Alert, CopyButton, EmptyState, Spinner } from "../components/ui";
import { TransactionDetail, TransactionList } from "../components/Transactions";

export default function AccountDetail() {
  const { id = "" } = useParams();
  const [account, setAccount] = useState<Account | null>(null);
  const [txs, setTxs] = useState<TransactionPage | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);

  useEffect(() => {
    setAccount(null);
    setTxs(null);
    setError("");
    Promise.all([api<Account>(`/accounts/${id}`), api<TransactionPage>(`/transactions?account_id=${id}&limit=10`)])
      .then(([a, t]) => {
        setAccount(a);
        setTxs(t);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (error)
    return (
      <div className="space-y-4">
        <Alert>{error}</Alert>
        <Link to="/accounts" className="text-sm font-medium text-accent hover:underline">
          Back to accounts
        </Link>
      </div>
    );
  if (!account || !txs) return <Spinner />;

  return (
    <div className="space-y-8">
      <div>
        <Link to="/accounts" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden />
          Accounts
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{account.account_name}</h1>
            <div className="mt-1 flex items-center gap-1 text-sm text-muted">
              <span className="tabular-nums">{formatAccountNumber(account.account_number)}</span>
              <CopyButton value={account.account_number} label="Copy account number" />
            </div>
          </div>
          <Link
            to={`/transfer?from=${account.id}`}
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:brightness-110"
          >
            Transfer
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-sm text-muted">Available balance</dt>
          <dd className="text-2xl font-semibold tabular-nums">{money(account.balance)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Currency</dt>
          <dd className="font-medium">{account.currency}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Opened</dt>
          <dd className="font-medium">{formatDate(account.created_at)}</dd>
        </div>
      </dl>

      <section aria-labelledby="tx-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="tx-h" className="text-base font-semibold">
            Transactions
          </h2>
          {txs.total > txs.items.length && (
            <Link to={`/transactions?account=${account.id}`} className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          )}
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          {txs.items.length === 0 ? <EmptyState title="No transactions yet" /> : <TransactionList items={txs.items} onSelect={setSelected} />}
        </div>
      </section>
      <TransactionDetail tx={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
