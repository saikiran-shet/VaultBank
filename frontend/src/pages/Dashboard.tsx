import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, Plus } from "lucide-react";
import { api, type Transaction, type TransactionPage } from "../lib/api";
import { useAccounts } from "../lib/accounts";
import { useAuth } from "../lib/auth";
import { formatAccountNumber, money } from "../lib/format";
import { Alert, Button, EmptyState, Spinner } from "../components/ui";
import { TransactionDetail, TransactionList } from "../components/Transactions";
import NewAccountModal from "../components/NewAccountModal";

export default function Dashboard() {
  const { user } = useAuth();
  const { accounts, loaded, error, total } = useAccounts();
  const [recent, setRecent] = useState<Transaction[] | null>(null);
  const [txError, setTxError] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [creating, setCreating] = useState(false);
  const signature = accounts.map((a) => a.balance).join(",");

  useEffect(() => {
    api<TransactionPage>("/transactions?limit=6")
      .then((p) => setRecent(p.items))
      .catch((e: Error) => setTxError(e.message));
  }, [signature]);

  if (!loaded) return <Spinner />;

  return (
    <div className="space-y-8">
      {(error || txError) && <Alert>{error || txError}</Alert>}

      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Hello, {user?.full_name.split(" ")[0]}</p>
          <p className="mt-1 text-sm font-medium text-muted">Total balance</p>
          <p className="text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl" data-testid="total-balance">
            {money(total)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/transfer"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:brightness-110"
          >
            <ArrowLeftRight className="size-4" aria-hidden />
            Transfer
          </Link>
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden />
            New account
          </Button>
        </div>
      </section>

      <section aria-labelledby="accounts-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="accounts-h" className="text-base font-semibold">
            Accounts
          </h2>
          {accounts.length > 0 && (
            <Link to="/accounts" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          )}
        </div>
        {accounts.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface">
            <EmptyState title="No accounts yet">
              <Button onClick={() => setCreating(true)}>Create your first account</Button>
            </EmptyState>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.slice(0, 6).map((a) => (
              <Link
                key={a.id}
                to={`/accounts/${a.id}`}
                className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent"
              >
                <div className="truncate text-sm font-medium">{a.account_name}</div>
                <div className="text-sm text-muted tabular-nums">{formatAccountNumber(a.account_number)}</div>
                <div className="mt-4 text-xl font-semibold tabular-nums">{money(a.balance)}</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="recent-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-h" className="text-base font-semibold">
            Recent transactions
          </h2>
          {recent && recent.length > 0 && (
            <Link to="/transactions" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          )}
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          {recent === null ? (
            <Spinner />
          ) : recent.length === 0 ? (
            <EmptyState title="No transactions yet" />
          ) : (
            <TransactionList items={recent} onSelect={setSelected} />
          )}
        </div>
      </section>

      <TransactionDetail tx={selected} onClose={() => setSelected(null)} />
      <NewAccountModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
