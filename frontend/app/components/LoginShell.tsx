"use client";

import { useState, useTransition } from "react";

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

const DEMO_ACCOUNTS = [
  { username: "admin", password: "admin123!", role: "Admin", description: "Can update budget, run collection, and manage reviews." },
  { username: "reviewer", password: "review123!", role: "Reviewer", description: "Can review findings and refresh AI recommendations." },
  { username: "viewer", password: "viewer123!", role: "Viewer", description: "Read-only access for dashboard and reports." },
];

export function LoginShell() {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123!");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/auth/login`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });

        if (!response.ok) {
          throw new Error("Invalid credentials");
        }

        window.location.reload();
      } catch {
        setErrorMessage("Login gagal. Coba lagi atau gunakan salah satu akun demo di bawah.");
      }
    });
  }

  function useDemoAccount(nextUsername: string, nextPassword: string) {
    setUsername(nextUsername);
    setPassword(nextPassword);
    setErrorMessage(null);
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="login-copy">
          <p className="login-kicker">CloudCost Workspace</p>
          <h1>Sign in to review cloud spend and optimization findings</h1>
          <p>
            Session login sekarang aktif, jadi budget update, review workflow, dan report refresh mengikuti role user yang masuk.
          </p>
        </div>

        <form className="login-form" onSubmit={signIn}>
          <label className="login-field">
            <span>Username</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter your username" />
          </label>

          <label className="login-field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
            />
          </label>

          {errorMessage ? (
            <div className="login-error" role="alert">
              {errorMessage}
            </div>
          ) : null}

          <button type="submit" className="login-submit" disabled={isPending}>
            {isPending ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="demo-account-grid">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              type="button"
              key={account.username}
              className="demo-account-card"
              onClick={() => useDemoAccount(account.username, account.password)}
            >
              <div className="demo-account-top">
                <strong>{account.role}</strong>
                <span>{account.username}</span>
              </div>
              <p>{account.description}</p>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
