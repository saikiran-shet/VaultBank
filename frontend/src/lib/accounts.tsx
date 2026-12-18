import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type Account } from "./api";
import { useAuth } from "./auth";

type AccountsState = {
  accounts: Account[];
  loaded: boolean;
  error: string;
  refresh: () => Promise<void>;
  total: number;
};

const AccountsContext = createContext<AccountsState | null>(null);

export function AccountsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setAccounts(await api<Account[]>("/accounts"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (user) void refresh();
  }, [user, refresh]);

  const total = useMemo(() => accounts.reduce((sum, a) => sum + Math.round(Number(a.balance) * 100), 0) / 100, [accounts]);
  const value = useMemo(() => ({ accounts, loaded, error, refresh, total }), [accounts, loaded, error, refresh, total]);
  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>;
}

export function useAccounts(): AccountsState {
  const ctx = useContext(AccountsContext);
  if (!ctx) throw new Error("useAccounts must be used inside AccountsProvider");
  return ctx;
}
