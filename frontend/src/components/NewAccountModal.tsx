import { useState, type FormEvent } from "react";
import { api, type Account } from "../lib/api";
import { useAccounts } from "../lib/accounts";
import { toPaise } from "../lib/format";
import { Alert, Button, Field, Input, Modal } from "./ui";

export default function NewAccountModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (a: Account) => void;
}) {
  const { refresh } = useAccounts();
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [errors, setErrors] = useState<{ name?: string; balance?: string }>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setName("");
    setBalance("");
    setErrors({});
    setServerError("");
    onClose();
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Enter an account name";
    const paise = balance.trim() === "" ? 0 : toPaise(balance);
    if (paise === null) next.balance = "Enter an amount with up to two decimals";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setServerError("");
    try {
      const account = await api<Account>("/accounts", {
        body: { account_name: name.trim(), opening_balance: ((paise ?? 0) / 100).toFixed(2) },
      });
      await refresh();
      onCreated?.(account);
      close();
    } catch (err) {
      setServerError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={close} title="New account">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {serverError && <Alert>{serverError}</Alert>}
        <Field label="Account name" error={errors.name}>
          {({ id, describedBy, invalid }) => (
            <Input id={id} aria-describedby={describedBy} invalid={invalid} value={name} onChange={(e) => setName(e.target.value)} placeholder="Savings" maxLength={60} autoFocus />
          )}
        </Field>
        <Field label="Opening balance (INR)" error={errors.balance}>
          {({ id, describedBy, invalid }) => (
            <Input id={id} aria-describedby={describedBy} invalid={invalid} value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" inputMode="decimal" />
          )}
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
