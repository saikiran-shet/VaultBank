import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import AuthPage from "../pages/AuthPage";
import { AuthProvider } from "../lib/auth";
import { ThemeProvider } from "../lib/theme";

const mockFetch = vi.fn();
beforeEach(() => {
  mockFetch.mockReset();
  vi.stubGlobal("fetch", mockFetch);
});

const setup = () =>
  render(
    <ThemeProvider>
      <AuthProvider>
        <AuthPage />
      </AuthProvider>
    </ThemeProvider>,
  );

describe("AuthPage", () => {
  it("shows validation messages and does not call the API for empty input", async () => {
    setup();
    await userEvent.click(document.querySelector("form button[type=submit]")!);
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("requires a 10 character password when registering", async () => {
    setup();
    await userEvent.click(screen.getByRole("tab", { name: "Create account" }));
    await userEvent.type(screen.getByLabelText("Full name"), "Asha Rao");
    await userEvent.type(screen.getByLabelText("Email"), "asha@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.click(document.querySelector("form button[type=submit]")!);
    expect(await screen.findByText("Use at least 10 characters")).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("shows the server error for bad credentials", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ detail: "Email or password is incorrect" }) });
    setup();
    await userEvent.type(screen.getByLabelText("Email"), "asha@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(document.querySelector("form button[type=submit]")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect");
  });
});
