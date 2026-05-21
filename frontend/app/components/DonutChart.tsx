"use client";

import { useState } from "react";
import type { BreakdownItem } from "../../lib/api";

type DonutProps = {
  breakdown: BreakdownItem[];
};

const PALETTE = [
  "#5e9eff", "#a78bfa", "#10d9a0", "#f59e0b",
  "#f472b6", "#34d399", "#fb923c", "#60a5fa",
];

function currency(v: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(v);
}

function compactName(s: string) {
  return s.replace(/^Amazon\s+/i, "").replace(/^AWS\s+/i, "").replace(/^Elastic\s+/i, "").trim();
}

function polarToCartesian(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, outerR: number, innerR: number, startDeg: number, endDeg: number) {
  if (endDeg - startDeg >= 360) endDeg = startDeg + 359.999;
  const o1 = polarToCartesian(cx, cy, outerR, startDeg);
  const o2 = polarToCartesian(cx, cy, outerR, endDeg);
  const i1 = polarToCartesian(cx, cy, innerR, endDeg);
  const i2 = polarToCartesian(cx, cy, innerR, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${o1.x} ${o1.y}`,
    `A ${outerR} ${outerR} 0 ${large} 1 ${o2.x} ${o2.y}`,
    `L ${i1.x} ${i1.y}`,
    `A ${innerR} ${innerR} 0 ${large} 0 ${i2.x} ${i2.y}`,
    "Z",
  ].join(" ");
}

export function DonutChart({ breakdown }: DonutProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const total = breakdown.reduce((s, b) => s + b.amount, 0) || 1;
  const slices = breakdown.map((b, i) => ({
    label: compactName(b.service_name),
    amount: b.amount,
    color: PALETTE[i % PALETTE.length],
    pct: (b.amount / total) * 100,
  }));

  const CX = 90, CY = 90, OR = 78, IR = 52;
  let currentDeg = 0;
  const paths = slices.map((slice) => {
    const start = currentDeg;
    const end = currentDeg + (slice.amount / total) * 360;
    currentDeg = end;
    return { ...slice, start, end };
  });

  return (
    <div className="donut-panel">
      <div className="panel-head">
        <h3>Biaya per Layanan</h3>
      </div>
      <div className="donut-wrap">
        <svg viewBox="0 0 180 180" className="donut-svg" aria-label="Grafik donut biaya per layanan">
          {paths.map((p, i) => (
            <path
              key={p.label}
              d={slicePath(CX, CY, OR, IR, p.start, p.end)}
              fill={p.color}
              opacity={hoveredIdx === null ? 1 : hoveredIdx === i ? 1 : 0.35}
              className="donut-slice"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              aria-label={`${p.label}: ${currency(p.amount)}`}
            />
          ))}
          <circle cx={CX} cy={CY} r={IR - 2} className="donut-hole-circle" />
          <text x={CX} y={CY - 8} textAnchor="middle" className="donut-center-label">
            Total
          </text>
          <text x={CX} y={CY + 14} textAnchor="middle" className="donut-center-value">
            {currency(total)}
          </text>
        </svg>
      </div>

      <ul className="service-legend" aria-label="Legenda layanan">
        {slices.map((s, i) => (
          <li
            key={s.label}
            className={`legend-row${hoveredIdx === i ? " legend-hovered" : ""}`}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <span className="legend-label">
              <span className="legend-dot" style={{ backgroundColor: s.color }} aria-hidden="true" />
              {s.label}
            </span>
            <span className="legend-right">
              <strong>{currency(s.amount)}</strong>
              <span className="legend-pct">{s.pct.toFixed(1)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
