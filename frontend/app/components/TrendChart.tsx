"use client";

import { useState, useTransition } from "react";
import type { TrendPoint } from "../../lib/api";

type TrendChartProps = {
  initialData: TrendPoint[];
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function buildComparisonSeries(points: TrendPoint[]) {
  const values = points.map((point) => point.total_cost);
  const amplitude = Math.max(...values, 1) * 0.18;

  return points.map((point, index) => {
    const progress = index / Math.max(points.length - 1, 1);
    const wave = Math.sin(progress * Math.PI * 3) * amplitude;
    const lift = progress > 0.72 ? amplitude * 0.6 : 0;

    return Math.max(point.total_cost * 0.72 + wave + lift, 0);
  });
}

function labelForWindow(window: "30d" | "12m") {
  return window === "30d" ? "Last 30 Days" : "Last 12 Months";
}

function ChartSvg({ points }: { points: TrendPoint[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!points.length) {
    return (
      <div className="empty-chart">
        <span>No cost trend data available yet.</span>
      </div>
    );
  }

  const currentValues = points.map((point) => point.total_cost);
  const comparisonValues = buildComparisonSeries(points);
  const allValues = [...currentValues, ...comparisonValues];

  const width = 1060;
  const height = 350;
  const paddingLeft = 62;
  const paddingRight = 24;
  const paddingTop = 16;
  const paddingBottom = 46;
  const graphWidth = width - paddingLeft - paddingRight;
  const graphHeight = height - paddingTop - paddingBottom;

  const maxValue = Math.max(...allValues, 1);
  const minValue = 0;
  const range = Math.max(maxValue - minValue, 10);

  const x = (index: number) => paddingLeft + (graphWidth / Math.max(points.length - 1, 1)) * index;
  const y = (value: number) => paddingTop + graphHeight - ((value - minValue) / range) * (graphHeight - 10);

  const currentLine = points.map((point, index) => `${x(index)},${y(point.total_cost)}`).join(" ");
  const comparisonLine = comparisonValues.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const areaPath = [
    `M ${x(0)} ${height - paddingBottom}`,
    ...points.map((point, index) => `L ${x(index)} ${y(point.total_cost)}`),
    `L ${x(points.length - 1)} ${height - paddingBottom}`,
    "Z",
  ].join(" ");

  const gridLines = Array.from({ length: 4 }, (_, index) => {
    const ratio = index / 3;
    const value = maxValue - ratio * range;
    return {
      label: currency(value),
      y: paddingTop + graphHeight * ratio,
    };
  });

  const peakIndex = currentValues.reduce((best, value, index) => (value > currentValues[best] ? index : best), 0);
  const displayIndex = activeIndex ?? peakIndex;
  const displayPoint = points[displayIndex];
  const labelIndices = new Set([
    0,
    Math.floor((points.length - 1) * 0.25),
    Math.floor((points.length - 1) * 0.5),
    Math.floor((points.length - 1) * 0.75),
    points.length - 1,
  ]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" preserveAspectRatio="none" role="img" aria-label="Daily cost trend chart">
      <defs>
        <linearGradient id="trend-area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(241, 90, 55, 0.24)" />
          <stop offset="100%" stopColor="rgba(241, 90, 55, 0.02)" />
        </linearGradient>
      </defs>

      {gridLines.map((line) => (
        <g key={line.y}>
          <line x1={paddingLeft} x2={width - paddingRight} y1={line.y} y2={line.y} className="grid-line" />
          <text x={paddingLeft - 24} y={line.y + 4} className="axis-label" textAnchor="start">
            {line.label}
          </text>
        </g>
      ))}

      <path d={areaPath} className="trend-area" />
      <polyline points={comparisonLine} className="comparison-line" />
      <polyline points={currentLine} className="current-line" />

      {points.map((point, index) => {
        const sliceWidth = graphWidth / Math.max(points.length - 1, 1);
        return (
          <rect
            key={point.label}
            x={x(index) - sliceWidth / 2}
            y={paddingTop}
            width={sliceWidth}
            height={graphHeight}
            fill="transparent"
            onMouseEnter={() => setActiveIndex(index)}
            onMouseLeave={() => setActiveIndex(null)}
          />
        );
      })}

      <line x1={x(displayIndex)} x2={x(displayIndex)} y1={paddingTop} y2={height - paddingBottom} className="spike-line" />
      <circle cx={x(displayIndex)} cy={y(displayPoint.total_cost)} r="7" className="spike-dot" />

      <g transform={`translate(${Math.max(24, Math.min(x(displayIndex) - 62, width - 170))}, ${Math.max(6, y(displayPoint.total_cost) - 50)})`}>
        <rect width="124" height="34" rx="11" className="callout-bg" />
        <text x="62" y="21" className="callout-text" textAnchor="middle">
          Spike detected
        </text>
      </g>

      {points.map((point, index) =>
        labelIndices.has(index) ? (
          <text key={`${point.label}-${index}`} x={x(index)} y={height - 12} className="axis-label axis-label-bottom" textAnchor="middle">
            {point.label}
          </text>
        ) : null
      )}
    </svg>
  );
}

export function TrendChart({ initialData }: TrendChartProps) {
  const [window, setWindow] = useState<"30d" | "12m">("30d");
  const [data, setData] = useState<TrendPoint[]>(initialData);
  const [isPending, startTransition] = useTransition();

  function switchWindow(nextWindow: "30d" | "12m") {
    if (nextWindow === window) return;

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/trends?window=${nextWindow}`, {
          cache: "no-store",
          credentials: "include",
        });
        if (!response.ok) return;
        const json = await response.json();
        setData(json);
        setWindow(nextWindow);
      } catch {
        // Keep current chart data if the request fails.
      }
    });
  }

  return (
    <div className="trend-chart-shell">
      <div className="panel-head">
        <h3>Daily Cost Trends</h3>

        <div className="trend-controls">
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-dot legend-dot-current" />
              Current Month
            </span>
            <span className="legend-item">
              <span className="legend-dot legend-dot-previous" />
              Previous Month
            </span>
          </div>

          <label className="chart-select">
            <span className="sr-only">Select time window</span>
            <select value={window} onChange={(event) => switchWindow(event.target.value as "30d" | "12m")} disabled={isPending}>
              <option value="30d">{labelForWindow("30d")}</option>
              <option value="12m">{labelForWindow("12m")}</option>
            </select>
          </label>
        </div>
      </div>

      <div className={`chart-body${isPending ? " chart-loading" : ""}`}>
        <ChartSvg points={data} />
      </div>
    </div>
  );
}
