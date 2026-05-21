"use client";

import { useState, useTransition } from "react";
import type { TrendPoint } from "../../lib/api";

type TrendChartProps = {
  initialData: TrendPoint[];
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

function currency(v: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(v);
}

function ChartSvg({ points }: { points: TrendPoint[] }) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (!points.length) {
    return (
      <div className="empty-chart">
        <span>Belum ada data tren.</span>
      </div>
    );
  }

  const W = 760, H = 280;
  const PL = 56, PR = 16, PT = 20, PB = 40;
  const gW = W - PL - PR;
  const gH = H - PT - PB;

  const values = points.map((p) => p.total_cost);
  const maxV = Math.max(...values, 1);
  const minV = Math.min(...values, 0);
  const range = Math.max(maxV - minV, 10);

  const sx = (i: number) => PL + (gW / Math.max(points.length - 1, 1)) * i;
  const sy = (v: number) => PT + gH - ((v - minV) / range) * (gH - 12) - 6;

  const linePts = points.map((p, i) => `${sx(i)},${sy(p.total_cost)}`).join(" ");
  const savPts = points.map((p, i) => `${sx(i)},${sy(p.estimated_savings)}`).join(" ");
  const areaPts = [
    `${PL},${H - PB}`,
    ...points.map((p, i) => `${sx(i)},${sy(p.total_cost)}`),
    `${PL + gW},${H - PB}`,
  ].join(" ");

  const ticks = [0, 0.33, 0.67, 1].map((r) => ({
    value: minV + range * (1 - r),
    y: PT + gH * r,
  }));

  const peakIdx = values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
  const displayIdx = activeIdx !== null ? activeIdx : peakIdx;
  const displayPoint = points[displayIdx];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg" preserveAspectRatio="none" role="img" aria-label="Grafik tren biaya">
      <defs>
        <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="rgba(94,158,255,0.28)" />
          <stop offset="100%" stopColor="rgba(94,158,255,0.02)" />
        </linearGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {ticks.map((t) => (
        <g key={t.y}>
          <line x1={PL} x2={PL + gW} y1={t.y} y2={t.y} className="grid-line" />
          <text x={PL - 6} y={t.y + 4} className="axis-label" textAnchor="end">
            {currency(t.value)}
          </text>
        </g>
      ))}

      <polygon points={areaPts} className="area-fill animated-fade" />
      <polyline points={savPts} className="savings-line animated-fade" />
      <polyline points={linePts} className="cost-line animated-draw" filter="url(#glow)" />

      {/* Interactive overlays for hovering/clicking */}
      {points.map((_, i) => {
        const sliceW = gW / Math.max(points.length - 1, 1);
        return (
          <rect
            key={`interactive-${i}`}
            x={sx(i) - sliceW / 2}
            y={PT}
            width={sliceW}
            height={gH}
            fill="transparent"
            style={{ cursor: "crosshair" }}
            onMouseEnter={() => setActiveIdx(i)}
            onClick={() => setActiveIdx(i)}
            onMouseLeave={() => setActiveIdx(null)}
          />
        );
      })}

      {/* Active/Peak marker */}
      <line
        x1={sx(displayIdx)}
        x2={sx(displayIdx)}
        y1={sy(displayPoint.total_cost)}
        y2={H - PB}
        className="peak-line"
      />
      <circle cx={sx(displayIdx)} cy={sy(displayPoint.total_cost)} r={activeIdx !== null ? "8" : "6"} className="peak-dot" style={{ transition: "r 0.2s ease" }} />
      <g transform={`translate(${Math.min(sx(displayIdx) - 70, W - PL - 140)}, ${sy(displayPoint.total_cost) - 38})`}>
        <rect width="140" height="28" rx="7" className="callout-bg" />
        <text x="70" y="18" className="callout-text" textAnchor="middle">
          {displayPoint.label}: {currency(displayPoint.total_cost)}
        </text>
      </g>

      {/* X-axis labels */}
      {points
        .filter((_, i) => i === 0 || i === Math.floor(points.length / 2) || i === points.length - 1)
        .map((p, _, arr) => {
          const idx = points.indexOf(p);
          return (
            <text key={p.label} x={sx(idx)} y={H - PB + 20} className="axis-label" textAnchor="middle">
              {p.label}
            </text>
          );
        })}
    </svg>
  );
}

export function TrendChart({ initialData }: TrendChartProps) {
  const [window, setWindow] = useState<"30d" | "12m">("30d");
  const [data, setData] = useState<TrendPoint[]>(initialData);
  const [isPending, startTransition] = useTransition();

  async function switchWindow(w: "30d" | "12m") {
    if (w === window) return;
    startTransition(async () => {
      try {
        const res = await fetch(`${BACKEND}/api/v1/trends?window=${w}`, { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setData(json);
          setWindow(w);
        }
      } catch {
        // keep existing data on error
      }
    });
  }

  return (
    <div className="trend-chart-shell">
      <div className="panel-head">
        <h3>Tren Biaya AWS</h3>
        <div className="window-toggle" role="group" aria-label="Pilih rentang waktu">
          <button
            className={`toggle-btn${window === "30d" ? " active" : ""}`}
            onClick={() => switchWindow("30d")}
            disabled={isPending}
          >
            30 Hari
          </button>
          <button
            className={`toggle-btn${window === "12m" ? " active" : ""}`}
            onClick={() => switchWindow("12m")}
            disabled={isPending}
          >
            12 Bulan
          </button>
        </div>
      </div>
      <div className={`chart-body${isPending ? " chart-loading" : ""}`}>
        <ChartSvg points={data} />
      </div>
      <div className="chart-legend">
        <span className="legend-item legend-cost">
          <span className="legend-line-cost" /> Total Biaya
        </span>
        <span className="legend-item legend-savings">
          <span className="legend-line-savings" /> Est. Penghematan
        </span>
      </div>
    </div>
  );
}
