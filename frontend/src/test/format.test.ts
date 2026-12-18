import { describe, expect, it } from "vitest";
import { digitsOnly, formatAccountNumber, money, signedMoney, toPaise } from "../lib/format";

describe("format", () => {
  it("formats INR with Indian grouping", () => {
    expect(money("1234567.5")).toBe("₹12,34,567.50");
  });
  it("signs credits and debits", () => {
    expect(signedMoney("10", "CREDIT")).toBe("+₹10.00");
    expect(signedMoney("10", "DEBIT")).toBe("\u2212₹10.00");
  });
  it("groups account numbers", () => {
    expect(formatAccountNumber("402188375610")).toBe("4021 8837 5610");
    expect(digitsOnly("4021-8837 5610")).toBe("402188375610");
  });
  it("converts amounts to integer paise without float error", () => {
    expect(toPaise("0.10")).toBe(10);
    expect(toPaise("19.99")).toBe(1999);
    expect(toPaise("1,000")).toBe(100000);
    expect(toPaise("1.005")).toBeNull();
    expect(toPaise("-5")).toBeNull();
    expect(toPaise("abc")).toBeNull();
    expect(toPaise("")).toBeNull();
  });
});
