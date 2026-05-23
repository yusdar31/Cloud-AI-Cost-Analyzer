"use client";

import { useTransition } from "react";
import type { SessionUser } from "../../lib/api";

type TopBarProps = {
  lastUpdated: string;
  pendingReviews: number;
  currentUser: SessionUser;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

function SyncIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a8 8 0 0 1 13.6-5.7L19 8.7V3" />
      <path d="M21 12a8 8 0 0 1-13.6 5.7L5 15.3V21" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </svg>
  );
}

function formatSyncLabel(lastUpdated: string) {
  const updatedDate = new Date(lastUpdated);
  const today = new Date();
  updatedDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  const diffInDays = Math.round((today.getTime() - updatedDate.getTime()) / 86400000);

  if (diffInDays <= 0) return "Last synced: today";
  if (diffInDays === 1) return "Last synced: 1 day ago";
  if (diffInDays < 7) return `Last synced: ${diffInDays} days ago`;

  return `Last synced: ${updatedDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

export function TopBar({ lastUpdated, pendingReviews, currentUser }: TopBarProps) {
  const [isPending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      await fetch(`${BACKEND}/api/v1/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      window.location.reload();
    });
  }

  return (
    <header className="topbar">
      <div className="topbar-title-wrap">
        <h1 className="topbar-title">CloudCost Analytics</h1>
      </div>

      <div className="topbar-actions">
        <div className="topbar-pill">
          <SyncIcon />
          <span>{formatSyncLabel(lastUpdated)}</span>
        </div>

        <div className="topbar-pill topbar-pill-alert">
          <AlertIcon />
          <span>{pendingReviews} pending reviews</span>
        </div>

        <div className="topbar-pill topbar-pill-user">
          <span className="topbar-user-role">{currentUser.role}</span>
          <span>{currentUser.display_name}</span>
        </div>

        <button type="button" className="topbar-pill topbar-pill-logout" onClick={signOut} disabled={isPending}>
          <span>{isPending ? "Signing out..." : "Sign out"}</span>
        </button>
      </div>
    </header>
  );
}
