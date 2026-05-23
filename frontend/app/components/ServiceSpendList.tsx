"use client";

import type { BreakdownItem } from "../../lib/api";

type ServiceSpendListProps = {
  breakdown: BreakdownItem[];
};

function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function compactName(value: string) {
  return value.replace(/^Amazon\s+/i, "").replace(/^AWS\s+/i, "").trim();
}

export function ServiceSpendList({ breakdown }: ServiceSpendListProps) {
  const items = [...breakdown]
    .sort((left, right) => right.amount - left.amount)
    .slice(0, 4);

  const total = items.reduce((sum, item) => sum + item.amount, 0) || 1;

  return (
    <div className="services-panel">
      <div className="panel-head">
        <h3>Top Services by Spend</h3>
        <span className="panel-link">View All</span>
      </div>

      <div className="services-list" aria-label="Top service spend">
        {items.map((item, index) => {
          const percentage = (item.amount / total) * 100;

          return (
            <article key={item.service_name} className="service-row" style={{ animationDelay: `${index * 60}ms` }}>
              <div className="service-row-head">
                <strong>{compactName(item.service_name)}</strong>
                <span>
                  {currency(item.amount)} ({Math.round(percentage)}%)
                </span>
              </div>
              <div className="service-bar-track" aria-hidden="true">
                <div className="service-bar-fill" style={{ width: `${percentage}%` }} />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
