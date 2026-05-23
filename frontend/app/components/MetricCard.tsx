"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type MetricCardProps = {
  label: string;
  value: number;
  footer: string;
  footerVariant?: "neutral" | "danger" | "success";
  icon: ReactNode;
  iconVariant?: "default" | "highlight";
  valueVariant?: "default" | "accent";
  prefix?: string;
};

function useCountUp(target: number, duration = 1200) {
  const [display, setDisplay] = useState(0);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    let start: number | null = null;
    const initial = 0;

    function step(timestamp: number) {
      if (start === null) start = timestamp;
      const elapsed = timestamp - start;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(initial + (target - initial) * eased);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      }
    }

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [target, duration]);

  return display;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function MetricCard({
  label,
  value,
  footer,
  footerVariant = "neutral",
  icon,
  iconVariant = "default",
  valueVariant = "default",
  prefix = "$",
}: MetricCardProps) {
  const animated = useCountUp(value);

  return (
    <article className="metric-panel">
      <div className="metric-head">
        <span className="metric-label">{label}</span>
        <div className={`metric-icon${iconVariant === "highlight" ? " metric-icon-highlight" : ""}`}>
          {icon}
        </div>
      </div>
      <strong
        className={`metric-value${iconVariant === "highlight" ? " metric-value-highlight" : ""}${
          valueVariant === "accent" ? " metric-value-accent" : ""
        }`}
      >
        {prefix === "$" ? formatCurrency(animated) : `${animated.toFixed(0)}${prefix}`}
      </strong>
      <p className={`metric-foot metric-foot-${footerVariant}`}>{footer}</p>
    </article>
  );
}
