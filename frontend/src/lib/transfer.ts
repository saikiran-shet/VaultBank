import { toPaise } from "./format";

export type TransferInput = {
  fromBalance: string | null;
  fromNumber: string | null;
  toDigits: string;
  amount: string;
};
export type TransferErrors = { from?: string; to?: string; amount?: string };

export function validateTransfer(input: TransferInput): TransferErrors {
  const errors: TransferErrors = {};
  if (input.fromBalance === null) errors.from = "Choose the account to send from";

  if (input.toDigits.length !== 12) errors.to = "Enter a 12-digit account number";
  else if (input.fromNumber && input.toDigits === input.fromNumber) errors.to = "Choose a different recipient account";

  const paise = toPaise(input.amount);
  if (input.amount.trim() === "") errors.amount = "Enter an amount";
  else if (paise === null) errors.amount = "Enter an amount with up to two decimals";
  else if (paise <= 0) errors.amount = "Amount must be greater than zero";
  else if (input.fromBalance !== null && paise > (toPaise(input.fromBalance) ?? 0)) errors.amount = "Amount is more than the available balance";
  return errors;
}
