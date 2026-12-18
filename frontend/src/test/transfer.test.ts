import { describe, expect, it } from "vitest";
import { validateTransfer } from "../lib/transfer";

const base = { fromBalance: "100.00", fromNumber: "111111111111", toDigits: "222222222222", amount: "50" };

describe("validateTransfer", () => {
  it("accepts a valid transfer", () => {
    expect(validateTransfer(base)).toEqual({});
  });
  it("allows sending the full balance", () => {
    expect(validateTransfer({ ...base, amount: "100.00" })).toEqual({});
  });
  it("rejects amounts above the balance", () => {
    expect(validateTransfer({ ...base, amount: "100.01" }).amount).toMatch(/more than the available/);
  });
  it("rejects zero, negative, empty and over-precise amounts", () => {
    expect(validateTransfer({ ...base, amount: "0" }).amount).toBeDefined();
    expect(validateTransfer({ ...base, amount: "-1" }).amount).toBeDefined();
    expect(validateTransfer({ ...base, amount: "" }).amount).toBe("Enter an amount");
    expect(validateTransfer({ ...base, amount: "1.234" }).amount).toBeDefined();
  });
  it("rejects malformed or identical recipient numbers", () => {
    expect(validateTransfer({ ...base, toDigits: "123" }).to).toBeDefined();
    expect(validateTransfer({ ...base, toDigits: "111111111111" }).to).toMatch(/different/);
  });
  it("requires a sender account", () => {
    expect(validateTransfer({ ...base, fromBalance: null, fromNumber: null }).from).toBeDefined();
  });
});
