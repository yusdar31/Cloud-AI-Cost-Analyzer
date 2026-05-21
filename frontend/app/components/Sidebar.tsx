"use client";

import { useState, useEffect } from "react";

const NAV_ITEMS = [
  {
    id: "overview",
    label: "Dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="11" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="18" width="7" height="3" rx="1.5" />
      </svg>
    ),
  },
  {
    id: "cost-breakdown",
    label: "Cost Analysis",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 20V10M12 20V4M6 20v-6" />
      </svg>
    ),
  },
  {
    id: "findings",
    label: "Optimizations",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
        <path d="M11 8v3l2 2" />
      </svg>
    ),
  },
  {
    id: "ai-advisor",
    label: "AI Advisor",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 2 5 14h5l-1 8 8-12h-5l1-8Z" />
      </svg>
    ),
  },
];

export function Sidebar() {
  const [active, setActive] = useState("overview");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
          }
        });
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );

    NAV_ITEMS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  function scrollToSection(id: string) {
    setActive(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <aside className="sidebar">
      <div className="brand-block">
        <div className="brand-icon" aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="none">
            <defs>
              <linearGradient id="brand-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#5e9eff" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
            <path
              d="M8 22c0-4.4 3.6-8 8-8s8 3.6 8 8"
              stroke="url(#brand-grad)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M16 14V6M10 10l6-4 6 4"
              stroke="url(#brand-grad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="24" r="2" fill="url(#brand-grad)" />
          </svg>
        </div>
        <div>
          <h1 className="brand-name">CloudCost</h1>
          <p className="brand-tagline">AI FinOps Platform</p>
        </div>
      </div>

      <nav className="side-nav" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => scrollToSection(item.id)}
            className={`nav-item${active === item.id ? " active" : ""}`}
            aria-current={active === item.id ? "page" : undefined}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{item.label}</span>
            {active === item.id && <span className="nav-active-bar" aria-hidden="true" />}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="status-pill" style={{ color: "#4ade80" }}>
          <span className="status-dot" style={{ backgroundColor: "#4ade80" }} aria-hidden="true" />
          <span>Live AWS Sync</span>
        </div>
        <span className="sidebar-version">v1.0.0</span>
      </div>
    </aside>
  );
}
