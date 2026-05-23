"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type NavItem = {
  label: string;
  icon: ReactNode;
  id?: string;
  href?: string;
};

const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 11.5 12 5l8 6.5v7.8a1 1 0 0 1-1 1h-4.8v-5.5H9.8v5.5H5a1 1 0 0 1-1-1v-7.8Z" />
      </svg>
    ),
  },
  {
    id: "cost-breakdown",
    label: "Cost Trends",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 5h6v6H4V5Zm10 0h6v6h-6V5ZM4 13h6v6H4v-6Zm10 0h6v6h-6v-6Z" />
      </svg>
    ),
  },
  {
    id: "findings",
    label: "Findings",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M7 3h10a2 2 0 0 1 2 2v14l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2h2Z" opacity="0.16" />
        <path d="M7 3h10a2 2 0 0 1 2 2v14l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2Zm0 2v10.8l2-.9 4 2 4-2 2 .9V5H7Zm2 2h6v2H9V7Zm0 4h6v2H9v-2Z" />
      </svg>
    ),
  },
  {
    href: "/activity",
    label: "Audit",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6 4h12v2H6V4Zm0 7h12v2H6v-2Zm0 7h8v2H6v-2Zm10.5-4.5 1.4 1.4L21 11.8l-1.4-1.4-3.1 3.1Z" />
      </svg>
    ),
  },
  {
    id: "ai-advisor",
    label: "Insights",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 16.5 8.5 12l3.2 3.2L18.5 8l1.5 1.5v-4h-4L17.3 7 11.7 12.6 8.5 9.4 2.5 15.5 4 16.5Z" />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.06-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61 l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41 h-3.84c-0.24,0-0.43,0.17-0.47,0.41L9.25,5.35C8.66,5.59,8.12,5.92,7.63,6.29L5.24,5.33c-0.22-0.08-0.47,0-0.59,0.22L2.73,8.87 C2.62,9.08,2.66,9.34,2.86,9.48l2.03,1.58C4.84,11.36,4.8,11.69,4.8,12s0.02,0.64,0.06,0.94l-2.03,1.58 c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.36,2.54 c0.05,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.43-0.17,0.47-0.41l0.36-2.54c0.59-0.24,1.13-0.56,1.62-0.94l2.39,0.96 c0.22,0.08,0.47,0,0.59-0.22l1.92-3.32c0.12-0.22,0.07-0.49-0.12-0.61L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6 s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z" />
      </svg>
    ),
  },
  {
    id: "dashboard-top",
    label: "Back to top",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 7.2 6.2 13 4.8 11.6 12 4.4l7.2 7.2-1.4 1.4L12 7.2ZM5 18h14v2H5v-2Z" />
      </svg>
    ),
  },
];

function CloudIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 18h9a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.7 1.5A3.5 3.5 0 0 0 7 18Z" />
    </svg>
  );
}

export function Sidebar() {
  const [active, setActive] = useState("overview");
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (pathname.startsWith("/activity")) {
      setActive("/activity");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
          }
        });
      },
      { rootMargin: "-45% 0px -45% 0px" }
    );

    NAV_ITEMS.forEach(({ id }) => {
      if (!id) return;
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [pathname]);

  function scrollToSection(id: string) {
    if (pathname !== "/") {
      router.push(`/#${id}`);
      return;
    }

    setActive(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <aside className="sidebar">
      <button
        className="brand-badge"
        type="button"
        aria-label="CloudCost home"
        onClick={() => (pathname === "/" ? scrollToSection("dashboard-top") : router.push("/"))}
      >
        <CloudIcon />
      </button>

      <nav className="side-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          if (item.href) {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`nav-item${isActive ? " active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </Link>
            );
          }

          const itemId = item.id ?? item.label;
          return (
            <button
              key={itemId}
              type="button"
              onClick={() => scrollToSection(itemId)}
              className={`nav-item${active === itemId && pathname === "/" ? " active" : ""}`}
              aria-current={active === itemId && pathname === "/" ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-avatar" aria-hidden="true">
        CY
      </div>
    </aside>
  );
}
