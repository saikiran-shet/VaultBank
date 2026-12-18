import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAccounts } from "../lib/accounts";
import { formatAccountNumber, money } from "../lib/format";
import { Alert, Button, CopyButton, EmptyState, PageHeader, Spinner } from "../components/ui";
import NewAccountModal from "../components/NewAccountModal";

export default function Accounts() {
  const { accounts, loaded, error } = useAccounts();
  const [creating, setCreating] = useState(false);

  return (
    <div>
      <PageHeader title="Accounts">
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          New account
        </Button>
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!loaded ? (
        <Spinner />
      ) : accounts.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState title="No accounts yet">
            <Button onClick={() => setCreating(true)}>Create account</Button>
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {accounts.map((a) => (
            <div key={a.id} className="flex flex-col rounded-xl border border-line bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <Link to={`/accounts/${a.id}`} className="min-w-0 truncate text-base font-semibold hover:underline">
                  {a.account_name}
                </Link>
              </div>
              <div className="mt-1 flex items-center gap-1 text-sm text-muted">
                <span className="tabular-nums">{formatAccountNumber(a.account_number)}</span>
                <CopyButton value={a.account_number} label="Copy account number" />
              </div>
              <div className="mt-5 text-2xl font-semibold tabular-nums">{money(a.balance)}</div>
              <div className="text-sm text-muted">Available balance</div>
              <div className="mt-5 flex gap-2">
                <Link
                  to={`/transfer?from=${a.id}`}
                  className="inline-flex h-9 items-center rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-ink hover:brightness-110"
                >
                  Transfer
                </Link>
                <Link
                  to={`/accounts/${a.id}`}
                  className="inline-flex h-9 items-center rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-surface-2"
                >
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
      <NewAccountModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
