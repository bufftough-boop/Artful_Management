'use client';

import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  ArrowDownRight,
  ArrowUpRight,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { Expense, Invoice, SalaryPayment, Currency } from '@/lib/types';
import { formatCurrency, convertCurrency } from '@/lib/currency';
import { generateCashFlowForecast, calculateCashFlowMetrics } from '@/lib/calculations';

interface CashFlowForecastProps {
  expenses: Expense[];
  invoices: Invoice[];
  salaries?: SalaryPayment[];
  displayCurrency: Currency;
  usdToInrRate: number;
}

export const CashFlowForecast: React.FC<CashFlowForecastProps> = ({
  expenses,
  invoices,
  salaries = [],
  displayCurrency,
  usdToInrRate,
}) => {
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30);
  const [scenario, setScenario] = useState<'STANDARD' | 'CONSERVATIVE'>('STANDARD');

  // If conservative scenario: delay invoice expected dates by 14 days
  const effectiveInvoices = useMemo(() => {
    if (scenario === 'STANDARD') return invoices;
    return invoices.map((inv) => {
      if (inv.status === 'paid') return inv;
      const originalDate = new Date(inv.expectedPaymentDate || inv.dueDate);
      originalDate.setDate(originalDate.getDate() + 14);
      return {
        ...inv,
        expectedPaymentDate: originalDate.toISOString().split('T')[0],
      };
    });
  }, [invoices, scenario]);

  const metrics = calculateCashFlowMetrics(expenses, invoices, salaries, usdToInrRate);
  const startingBalance =
    displayCurrency === 'USD' ? metrics.currentBalanceUSD : metrics.currentBalanceINR;

  const forecastDays = useMemo(() => {
    return generateCashFlowForecast(
      expenses,
      effectiveInvoices,
      salaries,
      usdToInrRate,
      displayCurrency,
      horizonDays
    );
  }, [expenses, effectiveInvoices, salaries, usdToInrRate, displayCurrency, horizonDays]);

  const endingBalance = forecastDays.length > 0 ? forecastDays[forecastDays.length - 1].endingBalance : startingBalance;
  const totalExpectedInflow = forecastDays.reduce((s, d) => s + d.expectedInflow, 0);
  const totalExpectedOutflow = forecastDays.reduce((s, d) => s + d.expectedOutflow, 0);
  const netProjectedChange = endingBalance - startingBalance;

  // Find minimum balance to detect any cash dips
  const minProjectedBalance = useMemo(() => {
    if (forecastDays.length === 0) return startingBalance;
    return Math.min(...forecastDays.map((d) => d.endingBalance));
  }, [forecastDays, startingBalance]);

  // Key event days (days with specific invoice arrivals)
  const eventDays = useMemo(() => {
    return forecastDays.filter((d) => d.items.length > 0 && d.expectedInflow > 0);
  }, [forecastDays]);

  // Max balance for chart scaling
  const maxBalance = useMemo(() => {
    if (forecastDays.length === 0) return 1000;
    const max = Math.max(...forecastDays.map((d) => d.endingBalance), startingBalance);
    return max > 0 ? max * 1.15 : 1000;
  }, [forecastDays, startingBalance]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 tracking-tight">
            Cash Flow Forecast
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Forward-looking liquidity projections combining current cash with expected invoice collections
          </p>
        </div>

        {/* Horizon selector & Scenario toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Horizon pills */}
          <div className="flex items-center bg-stone-100 p-0.5 rounded-lg border border-stone-200">
            <button
              type="button"
              id="forecast-30-days"
              onClick={() => setHorizonDays(30)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                horizonDays === 30
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              30 Days
            </button>
            <button
              type="button"
              id="forecast-60-days"
              onClick={() => setHorizonDays(60)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                horizonDays === 60
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              60 Days
            </button>
            <button
              type="button"
              id="forecast-90-days"
              onClick={() => setHorizonDays(90)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                horizonDays === 90
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              90 Days
            </button>
          </div>

          {/* Scenario Selector */}
          <button
            type="button"
            id="toggle-conservative-scenario"
            onClick={() =>
              setScenario((s) => (s === 'STANDARD' ? 'CONSERVATIVE' : 'STANDARD'))
            }
            className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              scenario === 'CONSERVATIVE'
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
            }`}
            title="Simulate a 14-day delay on unpaid invoices"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-stone-500" />
            <span>
              {scenario === 'CONSERVATIVE' ? 'Conservative (+14d Delay)' : 'Baseline Schedule'}
            </span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <span className="text-xs font-medium text-stone-500">Starting Realized Cash</span>
          <div className="mt-2 text-xl font-bold font-mono text-stone-900">
            {formatCurrency(startingBalance, displayCurrency)}
          </div>
          <p className="text-[11px] text-stone-400 mt-1">Today&apos;s actual balance</p>
        </div>

        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Expected Inflow ({horizonDays}d)
            </span>
            <span className="p-1 bg-emerald-50 text-emerald-600 rounded">
              <ArrowDownRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold font-mono text-emerald-900">
            +{formatCurrency(totalExpectedInflow, displayCurrency)}
          </div>
          <p className="text-[11px] text-stone-400 mt-1">From pending client invoices</p>
        </div>

        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">
              Projected Outflow ({horizonDays}d)
            </span>
            <span className="p-1 bg-stone-100 text-stone-600 rounded">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-xl font-bold font-mono text-stone-900">
            -{formatCurrency(totalExpectedOutflow, displayCurrency)}
          </div>
          <p className="text-[11px] text-stone-400 mt-1">Based on daily operating run-rate</p>
        </div>

        <div className={`p-4 bg-white border rounded-xl shadow-2xs ${endingBalance >= 0 ? 'border-emerald-200' : 'border-rose-200'}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-900">
              Projected Balance in {horizonDays}d
            </span>
            <span
              className={`p-1 rounded ${
                endingBalance >= 0
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              {endingBalance >= 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
            </span>
          </div>
          <div className={`mt-2 text-xl font-bold font-mono ${endingBalance >= 0 ? 'text-emerald-950' : 'text-rose-950'}`}>
            {formatCurrency(endingBalance, displayCurrency)}
          </div>
          <p className="text-[11px] text-stone-500 mt-1">
            Net change:{' '}
            <strong className={netProjectedChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
              {netProjectedChange >= 0 ? '+' : ''}
              {formatCurrency(netProjectedChange, displayCurrency)}
            </strong>
          </p>
        </div>
      </div>

      {/* Cash Flow Timeline Chart */}
      <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Projected Balance Trajectory ({horizonDays} Days)
            </h3>
            <p className="text-xs text-stone-500">
              Daily balance curve reflecting incoming invoice settlements and operating costs
            </p>
          </div>
          {minProjectedBalance < 0 && (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Cash dip below zero projected!</span>
            </div>
          )}
        </div>

        {/* Minimal Bar/Sparkline Chart */}
        <div className="pt-6 pb-2">
          <div className="h-44 flex items-end gap-1 sm:gap-1.5 border-b border-stone-200 px-1">
            {forecastDays.map((day, idx) => {
              // Calculate height percentage (min 4%, max 100%)
              const heightPct =
                maxBalance > 0
                  ? Math.max(6, Math.min(100, (day.endingBalance / maxBalance) * 100))
                  : 10;
              const hasInflow = day.expectedInflow > 0;

              return (
                <div
                  key={day.date}
                  className="flex-1 flex flex-col items-center group relative h-full justify-end"
                >
                  {/* Tooltip on Hover */}
                  <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute bottom-full mb-2 z-20 bg-stone-900 text-white text-[11px] rounded-lg py-1 px-2 shadow-lg whitespace-nowrap transition-opacity">
                    <div className="font-semibold">{day.displayDate}</div>
                    <div>Balance: {formatCurrency(day.endingBalance, displayCurrency)}</div>
                    {day.expectedInflow > 0 && (
                      <div className="text-emerald-400">
                        +{formatCurrency(day.expectedInflow, displayCurrency)} in collections
                      </div>
                    )}
                  </div>

                  {/* Dot indicator if invoice arrival */}
                  {hasInflow && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mb-1" />
                  )}

                  {/* Bar */}
                  <div
                    className={`w-full rounded-t transition-all ${
                      hasInflow
                        ? 'bg-emerald-600 group-hover:bg-emerald-500'
                        : day.endingBalance < 0
                        ? 'bg-rose-500'
                        : 'bg-stone-300 group-hover:bg-stone-400'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* X Axis Labels */}
          <div className="flex justify-between text-[11px] text-stone-400 pt-2 px-1 font-mono">
            <span>Today ({forecastDays[0]?.displayDate})</span>
            <span>+15 Days</span>
            {horizonDays >= 60 && <span>+45 Days</span>}
            <span>End of {horizonDays} Days</span>
          </div>
        </div>
      </div>

      {/* Upcoming Expected Collections Schedule */}
      <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
        <h3 className="text-sm font-bold text-stone-900">
          Scheduled Invoice Cash Inflow Events
        </h3>
        <p className="text-xs text-stone-500 mb-4">
          Client payments scheduled to arrive in your bank account
        </p>

        {eventDays.length === 0 ? (
          <div className="p-8 text-center bg-stone-50 rounded-xl border border-stone-100 text-xs text-stone-500">
            No unpaid invoices currently scheduled within this {horizonDays}-day period.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {eventDays.map((day) => (
              <div
                key={day.date}
                className="py-3 flex items-center justify-between text-xs"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 font-medium font-mono text-[11px]">
                    {day.displayDate}
                  </div>
                  <div>
                    {day.items
                      .filter((i) => i.type === 'invoice_receipt')
                      .map((item, i) => (
                        <div key={i} className="font-semibold text-stone-900">
                          {item.title}
                        </div>
                      ))}
                    <div className="text-[11px] text-stone-400">
                      Scheduled payment date
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-mono font-bold text-emerald-800 text-sm">
                    +{formatCurrency(day.expectedInflow, displayCurrency)}
                  </div>
                  <div className="text-[10px] text-stone-400">
                    Projected balance: {formatCurrency(day.endingBalance, displayCurrency)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
