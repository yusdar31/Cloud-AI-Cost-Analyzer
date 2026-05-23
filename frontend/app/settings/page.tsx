"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "../components/Sidebar";

type AWSAccount = {
  id: number;
  account_name: string;
  access_key_id: string;
  region: string;
  is_active: boolean;
  created_at: string;
};

export default function SettingsPage() {
  const [accounts, setAccounts] = useState<AWSAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [accountName, setAccountName] = useState("");
  const [accessKeyId, setAccessKeyId] = useState("");
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [region, setRegion] = useState("us-east-1");

  const fetchAccounts = async () => {
    try {
      const res = await fetch("/api/v1/accounts");
      if (!res.ok) throw new Error("Failed to fetch accounts");
      const data = await res.json();
      setAccounts(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_name: accountName,
          access_key_id: accessKeyId,
          secret_access_key: secretAccessKey,
          region,
        }),
      });

      if (!res.ok) throw new Error("Failed to add account");
      
      // Reset form
      setAccountName("");
      setAccessKeyId("");
      setSecretAccessKey("");
      setRegion("us-east-1");
      
      await fetchAccounts();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (id: number) => {
    try {
      const res = await fetch(`/api/v1/accounts/${id}/activate`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to activate account");
      await fetchAccounts();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this account?")) return;
    try {
      const res = await fetch(`/api/v1/accounts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete account");
      await fetchAccounts();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <main className="dashboard-shell settings-shell">
      <Sidebar />

      <section className="dashboard-main">
        <header className="topbar">
          <div className="topbar-title-wrap">
            <p className="report-page-kicker">Configuration</p>
            <h1 className="topbar-title">AWS Accounts</h1>
          </div>
        </header>

        <div className="dashboard-content">
          {error && (
            <div className="panel-card error-shell" style={{ marginBottom: "1rem", color: "var(--red-400)", backgroundColor: "var(--red-900)" }}>
              <p>{error}</p>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "2rem" }}>
            {/* Left Column: Form */}
            <section className="panel-card" style={{ height: "fit-content" }}>
              <div className="section-head">
                <h3>Add AWS Account</h3>
              </div>
              <form onSubmit={handleAddAccount} style={{ display: "flex", flexDirection: "column", gap: "1rem", marginTop: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.875rem", color: "var(--muted)", marginBottom: "0.25rem" }}>Account Name (Alias)</label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    style={{ width: "100%", padding: "0.75rem", borderRadius: "10px", border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", outline: "none" }}
                    placeholder="e.g. Production Environment"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.875rem", color: "var(--muted)", marginBottom: "0.25rem" }}>Access Key ID</label>
                  <input
                    type="text"
                    required
                    value={accessKeyId}
                    onChange={(e) => setAccessKeyId(e.target.value)}
                    style={{ width: "100%", padding: "0.75rem", borderRadius: "10px", border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", outline: "none" }}
                    placeholder="AKIA..."
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.875rem", color: "var(--muted)", marginBottom: "0.25rem" }}>Secret Access Key</label>
                  <input
                    type="password"
                    required
                    value={secretAccessKey}
                    onChange={(e) => setSecretAccessKey(e.target.value)}
                    style={{ width: "100%", padding: "0.75rem", borderRadius: "10px", border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", outline: "none" }}
                    placeholder="••••••••••••••••••••••••"
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.875rem", color: "var(--muted)", marginBottom: "0.25rem" }}>Default Region</label>
                  <input
                    type="text"
                    required
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    style={{ width: "100%", padding: "0.75rem", borderRadius: "10px", border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)", outline: "none" }}
                    placeholder="us-east-1"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{ width: "100%", padding: "0.75rem", marginTop: "1rem", borderRadius: "10px", background: "var(--accent)", color: "white", border: "none", cursor: "pointer", fontWeight: "600", fontSize: "1rem" }}
                >
                  {submitting ? "Adding..." : "Add Account"}
                </button>
              </form>
            </section>

            {/* Right Column: List */}
            <section className="panel-card">
              <div className="section-head">
                <h3>Connected AWS Accounts</h3>
              </div>
              
              <div style={{ marginTop: "1rem" }}>
                {loading ? (
                  <p style={{ color: "var(--muted)" }}>Loading accounts...</p>
                ) : accounts.length === 0 ? (
                  <div className="findings-empty">
                    <h4>No AWS accounts connected</h4>
                    <p>Add one using the form to get started.</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    {accounts.map((acc) => (
                      <div key={acc.id} style={{ padding: "1rem", borderRadius: "12px", border: acc.is_active ? "1px solid var(--accent)" : "1px solid var(--border)", background: acc.is_active ? "var(--accent-soft)" : "var(--surface)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                            <strong style={{ fontSize: "1.1rem" }}>{acc.account_name}</strong>
                            {acc.is_active && (
                              <span style={{ fontSize: "0.75rem", padding: "0.1rem 0.5rem", background: "var(--accent)", color: "white", borderRadius: "1rem" }}>Active</span>
                            )}
                          </div>
                          <div style={{ fontSize: "0.875rem", color: "var(--muted)" }}>
                            <span>Key: {acc.access_key_id.substring(0, 10)}...</span>
                            <span style={{ margin: "0 0.5rem" }}>•</span>
                            <span>Region: {acc.region}</span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          {!acc.is_active && (
                            <button
                              onClick={() => handleActivate(acc.id)}
                              style={{ padding: "0.4rem 0.8rem", borderRadius: "8px", background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)", cursor: "pointer", fontWeight: "500", fontSize: "0.875rem" }}
                            >
                              Set Active
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(acc.id)}
                            style={{ padding: "0.4rem 0.8rem", borderRadius: "8px", background: "var(--red-soft)", border: "1px solid #fecaca", color: "#dc2626", cursor: "pointer", fontWeight: "500", fontSize: "0.875rem" }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}
