"use client";

import { useEffect, useState, useTransition } from "react";
import type { BudgetTarget, SessionUser } from "../../lib/api";

type SpendRunwayProps = {
  summaryDate: string;
  totalCost: number;
  forecastCost: number;
  estimatedSavings: number;
  initialBudget: BudgetTarget;
  currentUser: SessionUser;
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

function percent(value: number) {
  return `${value.toFixed(0)}%`;
}

export function SpendRunway({
  summaryDate,
  totalCost,
  forecastCost,
  estimatedSavings,
  initialBudget,
  currentUser,
}: SpendRunwayProps) {
  const summary = new Date(summaryDate);
  const year = summary.getUTCFullYear();
  const month = summary.getUTCMonth();
  const day = summary.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const elapsedRatio = Math.min(Math.max(day / daysInMonth, 0), 1);
  const expectedSpend = forecastCost * elapsedRatio;
  const paceVariance = totalCost - expectedSpend;
  const optimizedForecast = Math.max(forecastCost - estimatedSavings, 0);
  const savingsCoverage = forecastCost > 0 ? (estimatedSavings / forecastCost) * 100 : 0;
  const paceRatio = expectedSpend > 0 ? (totalCost / expectedSpend) * 100 : 0;
  const [budget, setBudget] = useState(initialBudget);
  const [budgetDraft, setBudgetDraft] = useState(String(Math.round(initialBudget.amount)));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isAdmin = currentUser.role === "admin";
  const budgetVariance = forecastCost - budget.amount;
  const budgetVariancePercent = budget.amount > 0 ? (budgetVariance / budget.amount) * 100 : 0;

  useEffect(() => {
    setBudget(initialBudget);
    setBudgetDraft(String(Math.round(initialBudget.amount)));
  }, [initialBudget]);

  function saveBudget() {
    const nextAmount = Number(budgetDraft);
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      setFeedback("Budget harus lebih besar dari nol.");
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/budget/current`, {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: nextAmount }),
        });
        if (!response.ok) {
          throw new Error("Failed to update budget");
        }

        const nextBudget = (await response.json()) as BudgetTarget;
        setBudget(nextBudget);
        setBudgetDraft(String(Math.round(nextBudget.amount)));
        setFeedback("Budget target updated.");
      } catch {
        setFeedback("Budget target gagal disimpan.");
      }
    });
  }

  return (
    <div className="runway-panel">
      <div className="section-head">
        <h3>Spend Runway</h3>
        <span className="runway-badge">{percent(elapsedRatio * 100)} through month</span>
      </div>

      <div className="runway-grid">
        <div className="runway-stat">
          <span>Expected spend by now</span>
          <strong>{currency(expectedSpend)}</strong>
          <p>{paceVariance > 0 ? "Above forecast pace" : "Tracking below pace"}</p>
        </div>

        <div className="runway-stat">
          <span>Projected after savings</span>
          <strong>{currency(optimizedForecast)}</strong>
          <p>{currency(estimatedSavings)} recoverable this month</p>
        </div>

        <div className="runway-stat">
          <span>Monthly budget target</span>
          <strong>{currency(budget.amount)}</strong>
          <p>Last updated by {budget.updated_by_name}</p>
        </div>

        <div className="runway-stat">
          <span>Forecast vs budget</span>
          <strong className={budgetVariance > 0 ? "runway-variance-alert" : "runway-variance-safe"}>
            {budgetVariance > 0 ? "+" : budgetVariance < 0 ? "-" : ""}
            {currency(Math.abs(budgetVariance))}
          </strong>
          <p>{budgetVariancePercent > 0 ? "Forecast is above target" : "Forecast is within target"}</p>
        </div>
      </div>

      <div className="runway-bars">
        <div className="runway-bar-block">
          <div className="runway-bar-head">
            <span>Spend pace</span>
            <strong>{percent(Math.min(Math.max(paceRatio, 0), 199))}</strong>
          </div>
          <div className="runway-track">
            <div
              className={`runway-fill${paceVariance > 0 ? " runway-fill-alert" : ""}`}
              style={{ width: `${Math.min(Math.max(paceRatio, 4), 100)}%` }}
            />
          </div>
        </div>

        <div className="runway-bar-block">
          <div className="runway-bar-head">
            <span>Savings coverage</span>
            <strong>{percent(Math.min(Math.max(savingsCoverage, 0), 100))}</strong>
          </div>
          <div className="runway-track">
            <div className="runway-fill runway-fill-soft" style={{ width: `${Math.min(Math.max(savingsCoverage, 4), 100)}%` }} />
          </div>
        </div>
      </div>

      <div className="budget-editor">
        <div>
          <span className="drawer-label">Budget control</span>
          <p>{isAdmin ? "Update the current month budget target." : "Only admins can change the monthly budget target."}</p>
        </div>

        <div className="budget-editor-controls">
          <input
            type="number"
            min="1"
            step="1"
            value={budgetDraft}
            onChange={(event) => setBudgetDraft(event.target.value)}
            disabled={!isAdmin || isPending}
          />
          <button type="button" className="drawer-save-btn" onClick={saveBudget} disabled={!isAdmin || isPending}>
            {isAdmin ? (isPending ? "Saving..." : "Save budget") : "Admin only"}
          </button>
        </div>

        {feedback ? <span className="budget-feedback">{feedback}</span> : null}
      </div>
    </div>
  );
}
