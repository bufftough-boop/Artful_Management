'use client';

import React, { useState } from 'react';
import {
  Receipt,
  Clock,
  ArrowDownRight,
  CheckCircle2,
  Wallet,
  Users,
  FileText,
} from 'lucide-react';
import { Expense, Invoice, SalaryPayment, Currency, ExchangeRateInfo, ProjectDocument } from '@/lib/types';
import { formatCurrency, convertCurrency } from '@/lib/currency';
import { calculateCashFlowMetrics, getInvoiceDepositedINR } from '@/lib/calculations';
import { AppTab } from '@/components/Navbar';

interface DashboardProps {
  expenses: Expense[];
  invoices: Invoice[];
  salaries: SalaryPayment[];
  projectDocuments: ProjectDocument[];
  displayCurrency: Currency;
  usdToInrRate: number;
  rateInfo: ExchangeRateInfo | null;
  onOpenAddExpense?: () => void;
  onOpenAddSalary?: () => void;
  onOpenAddInvoice?: () => void;
  onOpenConverter: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  expenses,
  invoices,
  salaries,
  projectDocuments,
  displayCurrency,
  usdToInrRate,
  rateInfo,
  onOpenConverter,
  onNavigateTab,
}) => {
  const currentRate = rateInfo?.rates?.INR ?? 84.5;
  const metrics = calculateCashFlowMetrics(expenses, invoices, salaries, usdToInrRate);

  // Quick mini-calc on dashboard
  const [miniCalcAmount, setMiniCalcAmount] = useState<string>('500');

  // Secondary counterpart currency for dual display
  const secondaryCurrency: Currency = displayCurrency === 'USD' ? 'INR' : 'USD';

  // Lifetime estimates: sum of every estimate ever issued, in both currencies
  const lifetimeEstimates = React.useMemo(() => {
    const estimates = projectDocuments.filter((d) => d.type === 'estimate');
    let usd = 0;
    let inr = 0;
    for (const est of estimates) {
      const amount = Number(est.totalAmount) || 0;
      usd += convertCurrency(amount, est.currency, 'USD', usdToInrRate);
      inr += convertCurrency(amount, est.currency, 'INR', usdToInrRate);
    }
    return { usd, inr, count: estimates.length };
  }, [projectDocuments, usdToInrRate]);

  // Unique count of freelancers paid
  const distinctFreelancers = React.useMemo(() => {
    return new Set(salaries.map((s) => s.freelancerName.trim()).filter(Boolean)).size;
  }, [salaries]);

  // Values in selected display currency
  const revenue =
    displayCurrency === 'USD' ? metrics.revenueUSD : metrics.revenueINR;
  const totalExpenses =
    displayCurrency === 'USD' ? metrics.totalExpensesUSD : metrics.totalExpensesINR;
  const salariesPaid =
    displayCurrency === 'USD' ? metrics.totalSalariesUSD : metrics.totalSalariesINR;
  const pendingReceivables =
    displayCurrency === 'USD' ? metrics.pendingReceivablesUSD : metrics.pendingReceivablesINR;
  const overdueReceivables =
    displayCurrency === 'USD' ? metrics.overdueReceivablesUSD : metrics.overdueReceivablesINR;
  const projectedCash =
    displayCurrency === 'USD' ? metrics.projectedCashUSD : metrics.projectedCashINR;

  // Recent mixed activity
  const recentActivity = React.useMemo(() => {
    const items: Array<{
      id: string;
      type: 'expense' | 'salary' | 'invoice_paid' | 'invoice_unpaid';
      title: string;
      subtitle: string;
      date: string;
      amount: number;
      currency: Currency;
      secondaryLabel?: string;
    }> = [];

    expenses.forEach((e) => {
      const units = e.units && e.units > 0 ? e.units : 1;
      const totalExp = Number((e.amount * units).toFixed(2));
      items.push({
        id: `exp-${e.id}`,
        type: 'expense',
        title: e.title,
        subtitle: `${e.category} • ${units > 1 ? `${units} units • ` : ''}${e.paymentMethod}`,
        date: e.date,
        amount: totalExp,
        currency: e.currency,
      });
    });

    salaries.forEach((s) => {
      if (s.status === 'paid') {
        items.push({
          id: `sal-${s.id}`,
          type: 'salary',
          title: `Salary: ${s.freelancerName}`,
          subtitle: `${s.month} • Paid`,
          date: s.paymentDate,
          amount: s.amount,
          currency: s.currency,
        });
      }
    });

    invoices.forEach((inv) => {
      if (inv.status === 'paid') {
        const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
        items.push({
          id: `inv-${inv.id}`,
          type: 'invoice_paid',
          title: `Payment: ${inv.clientName}`,
          subtitle: `${inv.invoiceNumber} • ${isActual ? 'Deposited in India Bank' : 'Est. Bank Deposit'}`,
          date: inv.paidDate || inv.issueDate,
          amount: amountINR,
          currency: 'INR',
          secondaryLabel: `Billed ${formatCurrency(inv.amount, 'USD')}`,
        });
      } else {
        items.push({
          id: `inv-${inv.id}`,
          type: 'invoice_unpaid',
          title: `Billed: ${inv.clientName}`,
          subtitle: `${inv.invoiceNumber} • ${inv.status === 'overdue' ? 'Overdue (USD)' : 'Due ' + inv.dueDate}`,
          date: inv.issueDate,
          amount: inv.amount,
          currency: 'USD',
          secondaryLabel: `Est. ${formatCurrency(convertCurrency(inv.amount, 'USD', 'INR', usdToInrRate), 'INR')}`,
        });
      }
    });

    // Sort by date desc
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6);
  }, [expenses, invoices, salaries, usdToInrRate]);

  return (
    <div className="space-y-6">
      {/* Primary Financial Metric Cards: Current Balance, Revenue (Deposited INR vs Billed USD), Expenses Paid, Salaries Paid, Lifetime Estimates */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Current Balance (Main Accounting in INR) */}
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-bold text-stone-700">Current Balance</span>
              <span
                className={`p-1.5 rounded-lg ${
                  metrics.currentBalanceINR >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                }`}
              >
                <Wallet className="w-4 h-4" />
              </span>
            </div>

            {/* Dual Currency Display */}
            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-1">
                <span
                  className={`text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight ${
                    metrics.currentBalanceINR >= 0 ? 'text-stone-900' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.currentBalanceUSD : metrics.currentBalanceINR,
                    displayCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 shrink-0">
                  {displayCurrency}
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-stone-100 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-stone-600 truncate">
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.currentBalanceINR : metrics.currentBalanceUSD,
                    secondaryCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-stone-50 text-stone-500 shrink-0">
                  {secondaryCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center text-[11px] text-stone-500">
            <span
              className={`font-semibold mr-1 ${
                metrics.currentBalanceINR >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {metrics.currentBalanceINR >= 0 ? 'Surplus' : 'Deficit'}
            </span>
            <span>(Deposited INR − Costs)</span>
          </div>
        </div>

        {/* 2. Revenue: Separated Deposited INR (Main Accounting) vs Billed USD */}
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-semibold text-emerald-800">Revenue</span>
              <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <ArrowDownRight className="w-4 h-4 text-emerald-600" />
              </span>
            </div>

            {/* Dual Currency Display: Explicit Bank INR vs Billed USD */}
            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight text-emerald-950">
                  {formatCurrency(metrics.revenueINR, 'INR')}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 shrink-0">
                  Bank INR
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-stone-100 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-emerald-800 truncate">
                  {formatCurrency(metrics.revenueUSD, 'USD')}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 shrink-0">
                  Billed USD
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-emerald-800">
            {metrics.paidInvoicesCount} paid ({metrics.actualDepositedInvoicesCount ?? 0} exact bank INR)
          </div>
        </div>

        {/* 3. Expenses Paid */}
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-semibold text-stone-600">Expenses Paid</span>
              <span className="p-1.5 rounded-lg bg-stone-100 text-stone-600">
                <Receipt className="w-4 h-4 text-stone-700" />
              </span>
            </div>

            {/* Dual Currency Display */}
            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight text-stone-900">
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.totalExpensesUSD : metrics.totalExpensesINR,
                    displayCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 shrink-0">
                  {displayCurrency}
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-stone-100 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-stone-600 truncate">
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.totalExpensesINR : metrics.totalExpensesUSD,
                    secondaryCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-stone-50 text-stone-500 shrink-0">
                  {secondaryCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-stone-500">
            {metrics.expensesCount} operating bill{metrics.expensesCount === 1 ? '' : 's'}
          </div>
        </div>

        {/* 4. Salaries Paid */}
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-semibold text-amber-900">Salaries Paid</span>
              <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                <Users className="w-4 h-4 text-amber-700" />
              </span>
            </div>

            {/* Dual Currency Display */}
            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight text-amber-950">
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.totalSalariesUSD : metrics.totalSalariesINR,
                    displayCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                  {displayCurrency}
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-stone-100 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-amber-800 truncate">
                  {formatCurrency(
                    displayCurrency === 'USD' ? metrics.totalSalariesINR : metrics.totalSalariesUSD,
                    secondaryCurrency
                  )}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 shrink-0">
                  {secondaryCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-stone-500">
            {metrics.salariesCount} payout{metrics.salariesCount === 1 ? '' : 's'}
            {distinctFreelancers > 0 ? ` to ${distinctFreelancers} freelancer${distinctFreelancers === 1 ? '' : 's'}` : ''}
          </div>
        </div>

        {/* 5. Lifetime Estimates (sum of all estimates, USD with INR equivalent) */}
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-xs font-semibold text-blue-900">Lifetime Estimates</span>
              <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                <FileText className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight text-blue-950">
                  {formatCurrency(lifetimeEstimates.usd, 'USD')}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 shrink-0">
                  USD
                </span>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-stone-100 flex items-baseline justify-between gap-1">
                <span className="text-xs sm:text-sm font-semibold font-mono tabular-nums text-blue-800 truncate">
                  {formatCurrency(lifetimeEstimates.inr, 'INR')}
                </span>
                <span className="text-[10px] font-bold font-mono uppercase px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 shrink-0">
                  INR
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-stone-500">
            {lifetimeEstimates.count} estimate{lifetimeEstimates.count === 1 ? '' : 's'} issued
          </div>
        </div>
      </div>

      {/* Secondary Row: Live Frankfurter Currency Widget & Visual Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Live Frankfurter API Card */}
        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Frankfurter Exchange Rate
                </h3>
              </div>
              <span className="text-[11px] text-stone-400 font-mono">
                ECB Reference
              </span>
            </div>

            <div className="mt-4 p-3.5 bg-stone-50 border border-stone-200 rounded-xl">
              <div className="text-xs text-stone-500 font-medium">Current Market Price:</div>
              <div className="mt-1 text-2xl font-extrabold text-stone-900 font-mono">
                1 USD = ₹{currentRate.toFixed(2)}
              </div>
              <div className="text-[11px] text-stone-400 mt-0.5">
                1 INR = ${(1 / currentRate).toFixed(4)} USD
              </div>
            </div>

            {/* Quick mini converter right inside the widget */}
            <div className="mt-4">
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Quick USD to INR calculator:
              </label>
              <div className="flex items-center space-x-2">
                <div className="relative flex-1">
                  <span className="absolute left-2.5 top-2 text-xs text-stone-400 font-semibold">$</span>
                  <input
                    type="number"
                    id="mini-calc-input"
                    value={miniCalcAmount}
                    onChange={(e) => setMiniCalcAmount(e.target.value)}
                    className="w-full pl-6 pr-2 py-1.5 text-xs font-mono font-semibold bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                    placeholder="USD"
                  />
                </div>
                <span className="text-xs text-stone-400">=</span>
                <div className="flex-1 px-3 py-1.5 text-xs font-mono font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg truncate">
                  ₹{((parseFloat(miniCalcAmount) || 0) * currentRate).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            id="open-full-converter-from-dash"
            onClick={onOpenConverter}
            className="mt-4 w-full py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors text-center"
          >
            Open Full Currency Tool →
          </button>
        </div>

        {/* Cash Flow Distribution & Projection Insight */}
        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs lg:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">
                Cash Realization Pipeline
              </h3>
              <button
                type="button"
                id="forecast-tab-shortcut"
                onClick={() => onNavigateTab('forecast')}
                className="text-xs text-stone-600 hover:text-stone-900 font-medium underline"
              >
                View 30-90 Day Forecast →
              </button>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Visual ratio of actual deposited bank INR, expenses paid, and incoming USD bills awaiting settlement.
            </p>

            {/* Pipeline stacked representation */}
            <div className="mt-5 space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-stone-700">Actual Deposited Revenue</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-800">
                    {formatCurrency(revenue, displayCurrency)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables > 0
                          ? Math.min(100, (revenue / (revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables)) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-stone-700">Operating Expenses</span>
                  <span className="font-mono tabular-nums font-semibold text-stone-900">
                    {formatCurrency(totalExpenses, displayCurrency)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-stone-700 rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables > 0
                          ? Math.min(100, (totalExpenses / (revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables)) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-amber-900">Salaries Paid (Freelancers)</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-900">
                    {formatCurrency(salariesPaid, displayCurrency)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables > 0
                          ? Math.min(100, (salariesPaid / (revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables)) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-stone-700">Incoming Bills Pipeline (USD Est.)</span>
                  <span className="font-mono tabular-nums font-semibold text-blue-800">
                    {formatCurrency(pendingReceivables + overdueReceivables, displayCurrency)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${
                        revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables > 0
                          ? Math.min(100, ((pendingReceivables + overdueReceivables) / (revenue + totalExpenses + salariesPaid + pendingReceivables + overdueReceivables)) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 p-3.5 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between">
            <div className="text-xs text-stone-600">
              <span className="font-semibold text-stone-900">Projected Liquidity Position:</span>{' '}
              If all outstanding client bills are collected on schedule
            </div>
            <div className="font-mono tabular-nums font-bold text-base text-stone-900 pl-3 text-right">
              <div>{formatCurrency(projectedCash, displayCurrency)}</div>
              <div className="text-xs font-medium text-stone-500">
                {formatCurrency(
                  displayCurrency === 'USD' ? metrics.projectedCashINR : metrics.projectedCashUSD,
                  secondaryCurrency
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Table / List */}
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-stone-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-stone-900">Recent Financial Activity</h3>
            <p className="text-xs text-stone-500">Expenses, freelancer salaries, and client billing</p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              id="dash-view-expenses-btn"
              onClick={() => onNavigateTab('expenses')}
              className="text-xs text-stone-600 hover:text-stone-900 font-medium px-2 py-1 rounded hover:bg-stone-100 transition-colors"
            >
              Expenses →
            </button>
            <button
              type="button"
              id="dash-view-salaries-btn"
              onClick={() => onNavigateTab('salaries')}
              className="text-xs text-amber-800 hover:text-amber-950 font-medium px-2 py-1 rounded hover:bg-amber-50 transition-colors"
            >
              Salaries →
            </button>
            <button
              type="button"
              id="dash-view-invoices-btn"
              onClick={() => onNavigateTab('billing')}
              className="text-xs text-stone-600 hover:text-stone-900 font-medium px-2 py-1 rounded hover:bg-stone-100 transition-colors"
            >
              Billing →
            </button>
          </div>
        </div>

        {recentActivity.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500">
            No recent activity recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {recentActivity.map((item) => (
              <div
                key={item.id}
                className="p-4 flex items-center justify-between hover:bg-stone-50/70 transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.type === 'expense'
                        ? 'bg-stone-100 text-stone-700'
                        : item.type === 'salary'
                        ? 'bg-amber-100 text-amber-800'
                        : item.type === 'invoice_paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-blue-50 text-blue-600'
                    }`}
                  >
                    {item.type === 'expense' ? (
                      <Receipt className="w-4 h-4" />
                    ) : item.type === 'salary' ? (
                      <Users className="w-4 h-4" />
                    ) : item.type === 'invoice_paid' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-stone-900">{item.title}</div>
                    <div className="text-[11px] text-stone-500">{item.subtitle}</div>
                  </div>
                </div>

                <div className="text-right">
                  <div
                    className={`text-xs font-mono tabular-nums font-bold ${
                      item.type === 'invoice_paid'
                        ? 'text-emerald-700'
                        : item.type === 'expense'
                        ? 'text-stone-900'
                        : item.type === 'salary'
                        ? 'text-amber-900'
                        : 'text-blue-800'
                    }`}
                  >
                    {item.type === 'invoice_paid'
                      ? `+${formatCurrency(item.amount, item.currency)}`
                      : item.type === 'expense' || item.type === 'salary'
                      ? `-${formatCurrency(item.amount, item.currency)}`
                      : formatCurrency(item.amount, item.currency)}
                  </div>
                  {item.secondaryLabel && (
                    <div className="text-[10px] font-mono tabular-nums text-stone-500 mt-0.5">
                      {item.secondaryLabel}
                    </div>
                  )}
                  <div className="text-[10px] text-stone-400 font-mono mt-0.5">
                    {item.date}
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
