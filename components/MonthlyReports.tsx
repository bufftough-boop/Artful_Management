'use client';

import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Calendar,
  Download,
  DollarSign,
  TrendingUp,
  Receipt,
  Clock,
  Printer,
} from 'lucide-react';
import { Expense, Invoice, SalaryPayment, Currency } from '@/lib/types';
import { formatCurrency, convertCurrency } from '@/lib/currency';
import { getInvoiceDepositedINR } from '@/lib/calculations';

interface MonthlyReportsProps {
  expenses: Expense[];
  invoices: Invoice[];
  salaries?: SalaryPayment[];
  displayCurrency: Currency;
  usdToInrRate: number;
}

export const MonthlyReports: React.FC<MonthlyReportsProps> = ({
  expenses,
  invoices,
  salaries = [],
  displayCurrency,
  usdToInrRate,
}) => {
  // Extract all available months from data
  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();

    // Current month always included
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    monthsSet.add(currentKey);

    expenses.forEach((e) => {
      if (e.date) monthsSet.add(e.date.substring(0, 7));
    });

    salaries.forEach((s) => {
      if (s.month) monthsSet.add(s.month);
      if (s.paymentDate) monthsSet.add(s.paymentDate.substring(0, 7));
    });

    invoices.forEach((inv) => {
      if (inv.paidDate) monthsSet.add(inv.paidDate.substring(0, 7));
      if (inv.issueDate) monthsSet.add(inv.issueDate.substring(0, 7));
    });

    return Array.from(monthsSet).sort().reverse();
  }, [expenses, invoices, salaries]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    availableMonths[0] || new Date().toISOString().substring(0, 7)
  );

  // Month label helper (e.g., "September 2026")
  const formattedMonthTitle = useMemo(() => {
    const [year, month] = selectedMonthKey.split('-');
    const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonthKey]);

  // Calculations for selected month
  const reportData = useMemo(() => {
    // 1. Invoices where actual cash was paid in this month
    const paidInMonth = invoices.filter((inv) => {
      if (inv.status !== 'paid') return false;
      const dateToUse = inv.paidDate || inv.issueDate;
      return dateToUse.startsWith(selectedMonthKey);
    });

    // 2. Expenses paid in this month
    const expensesInMonth = expenses.filter((e) => e.date.startsWith(selectedMonthKey));

    // 3. Salaries paid in this month
    const salariesInMonth = salaries.filter((s) => {
      if (s.status !== 'paid') return false;
      const dateToUse = s.paymentDate || s.month;
      return dateToUse.startsWith(selectedMonthKey);
    });

    // 4. Invoices issued this month that remain unpaid
    const unpaidIssuedInMonth = invoices.filter(
      (inv) => inv.status !== 'paid' && inv.issueDate.startsWith(selectedMonthKey)
    );

    let receivedRevenueINR = 0;
    let receivedRevenueUSD = 0;
    let actualDepositedCount = 0;

    paidInMonth.forEach((inv) => {
      receivedRevenueUSD += inv.amount;
      const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
      receivedRevenueINR += amountINR;
      if (isActual) actualDepositedCount++;
    });

    const receivedRevenue =
      displayCurrency === 'INR'
        ? receivedRevenueINR
        : convertCurrency(receivedRevenueINR, 'INR', 'USD', usdToInrRate);

    const totalExpenses = expensesInMonth.reduce((sum, exp) => {
      const units = exp.units && exp.units > 0 ? exp.units : 1;
      return sum + convertCurrency(exp.amount * units, exp.currency, displayCurrency, usdToInrRate);
    }, 0);

    const totalSalaries = salariesInMonth.reduce((sum, sal) => {
      return sum + convertCurrency(sal.amount, sal.currency, displayCurrency, usdToInrRate);
    }, 0);

    const netOperatingIncome = receivedRevenue - totalExpenses - totalSalaries;

    const uncollectedUSD = unpaidIssuedInMonth.reduce((sum, inv) => sum + inv.amount, 0);
    const uncollectedRevenue = convertCurrency(uncollectedUSD, 'USD', displayCurrency, usdToInrRate);

    // Category breakdown
    const categoryTotals: Record<string, number> = {};
    expensesInMonth.forEach((exp) => {
      const units = exp.units && exp.units > 0 ? exp.units : 1;
      const conv = convertCurrency(exp.amount * units, exp.currency, displayCurrency, usdToInrRate);
      categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + conv;
    });

    // Freelancer salary breakdown
    const salaryTotals: Record<string, number> = {};
    salariesInMonth.forEach((sal) => {
      const conv = convertCurrency(sal.amount, sal.currency, displayCurrency, usdToInrRate);
      salaryTotals[sal.freelancerName] = (salaryTotals[sal.freelancerName] || 0) + conv;
    });

    // Client revenue breakdown (uses actual deposited INR when viewing INR)
    const clientTotals: Record<string, number> = {};
    const clientBilledUSD: Record<string, number> = {};
    paidInMonth.forEach((inv) => {
      const { amountINR } = getInvoiceDepositedINR(inv, usdToInrRate);
      const val =
        displayCurrency === 'INR'
          ? amountINR
          : convertCurrency(amountINR, 'INR', 'USD', usdToInrRate);
      clientTotals[inv.clientName] = (clientTotals[inv.clientName] || 0) + val;
      clientBilledUSD[inv.clientName] = (clientBilledUSD[inv.clientName] || 0) + inv.amount;
    });

    return {
      paidInMonth,
      expensesInMonth,
      salariesInMonth,
      unpaidIssuedInMonth,
      receivedRevenue,
      receivedRevenueINR,
      receivedRevenueUSD,
      actualDepositedCount,
      totalExpenses,
      totalSalaries,
      netOperatingIncome,
      uncollectedUSD,
      uncollectedRevenue,
      categoryTotals,
      salaryTotals,
      clientTotals,
      clientBilledUSD,
    };
  }, [invoices, expenses, salaries, selectedMonthKey, displayCurrency, usdToInrRate]);

  const exportMonthlyCSV = () => {
    const headers = ['Section', 'Item / Client / Category', 'Amount', 'Currency (Standardized)'];
    const rows: Array<[string, string, number, string]> = [
      ['Summary', 'Billed Revenue on Paid Invoices (USD)', reportData.receivedRevenueUSD, 'USD'],
      ['Summary', 'Deposited Revenue in India Bank (INR)', reportData.receivedRevenueINR, 'INR'],
      ['Summary', 'Total Operating Expenses', reportData.totalExpenses, displayCurrency],
      ['Summary', 'Total Freelancer Salaries Paid', reportData.totalSalaries, displayCurrency],
      ['Summary', 'Current Balance / Net Cash', reportData.netOperatingIncome, displayCurrency],
      ['Summary', 'Incoming Uncollected Bills (USD)', reportData.uncollectedUSD, 'USD'],
    ];

    Object.entries(reportData.clientTotals).forEach(([client, amt]) => {
      rows.push(['Client Revenue', `"${client}"`, amt, displayCurrency]);
    });

    Object.entries(reportData.salaryTotals).forEach(([freelancer, amt]) => {
      rows.push(['Freelancer Salary', `"${freelancer}"`, amt, displayCurrency]);
    });

    Object.entries(reportData.categoryTotals).forEach(([cat, amt]) => {
      rows.push(['Expense Category', `"${cat}"`, amt, displayCurrency]);
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `monthly_report_${selectedMonthKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 tracking-tight">
            Monthly Financial Statement
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Audit monthly performance with clear distinction between actual received cash and uncollected bills
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {/* Month selector dropdown */}
          <div className="flex items-center space-x-1.5 bg-white border border-stone-200 px-3 py-1.5 rounded-lg shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-stone-500" />
            <select
              id="report-month-select"
              value={selectedMonthKey}
              onChange={(e) => setSelectedMonthKey(e.target.value)}
              className="text-xs font-semibold text-stone-900 bg-transparent focus:outline-none cursor-pointer"
            >
              {availableMonths.map((m) => {
                const [year, month] = m.split('-');
                const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
                const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                return (
                  <option key={m} value={m}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            id="export-monthly-report-csv"
            onClick={exportMonthlyCSV}
            className="flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-stone-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Main P&L Statement Card */}
      <div className="p-6 bg-white border border-stone-200 rounded-2xl shadow-2xs">
        <div className="flex items-center justify-between border-b border-stone-100 pb-4 mb-6">
          <div>
            <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              P&L Summary
            </span>
            <h3 className="text-lg font-bold text-stone-900 mt-0.5">
              Statement for {formattedMonthTitle}
            </h3>
          </div>
          <div className="text-right">
            <span className="text-xs text-stone-500">Net Operating Margin</span>
            <div className="text-sm font-bold font-mono text-stone-900">
              {reportData.receivedRevenue > 0
                ? `${Math.round((reportData.netOperatingIncome / reportData.receivedRevenue) * 100)}%`
                : '0%'}
            </div>
          </div>
        </div>

        {/* 5 Key Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="p-4 bg-emerald-50/50 border border-emerald-200/80 rounded-xl">
            <span className="text-xs font-medium text-emerald-900">
              1. Revenue (Deposited INR)
            </span>
            <div className="mt-2 text-xl font-bold font-mono tabular-nums text-emerald-950">
              {formatCurrency(reportData.receivedRevenueINR, 'INR')}
            </div>
            <div className="text-[11px] font-mono tabular-nums font-semibold text-emerald-800 mt-0.5">
              Billed: {formatCurrency(reportData.receivedRevenueUSD, 'USD')}
            </div>
            <p className="text-[11px] text-emerald-700 mt-1">
              {reportData.paidInMonth.length} paid ({reportData.actualDepositedCount} exact bank INR)
            </p>
          </div>

          <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl">
            <span className="text-xs font-medium text-stone-700">
              2. Expenses (Cash Out)
            </span>
            <div className="mt-2 text-xl font-bold font-mono tabular-nums text-stone-900">
              {formatCurrency(reportData.totalExpenses, displayCurrency)}
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              From {reportData.expensesInMonth.length} expense item{reportData.expensesInMonth.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="p-4 bg-amber-50/50 border border-amber-200 rounded-xl">
            <span className="text-xs font-medium text-amber-900">
              3. Salaries Paid
            </span>
            <div className="mt-2 text-xl font-bold font-mono tabular-nums text-amber-950">
              {formatCurrency(reportData.totalSalaries, displayCurrency)}
            </div>
            <p className="text-[11px] text-amber-700 mt-1">
              {reportData.salariesInMonth.length} freelancer payout{reportData.salariesInMonth.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className={`p-4 border rounded-xl ${reportData.netOperatingIncome >= 0 ? 'bg-white border-emerald-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="text-xs font-semibold text-stone-900">
              4. Current Balance
            </span>
            <div className={`mt-2 text-xl font-bold font-mono tabular-nums ${reportData.netOperatingIncome >= 0 ? 'text-emerald-950' : 'text-rose-950'}`}>
              {formatCurrency(reportData.netOperatingIncome, displayCurrency)}
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              {reportData.netOperatingIncome >= 0 ? 'Positive net cash' : 'Operating cash deficit'}
            </p>
          </div>

          <div className="p-4 bg-blue-50/40 border border-blue-200 rounded-xl">
            <span className="text-xs font-semibold text-blue-900">
              5. Incoming Bills (USD)
            </span>
            <div className="mt-2 text-xl font-bold font-mono tabular-nums text-blue-950">
              {formatCurrency(reportData.uncollectedUSD, 'USD')}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-blue-800 mt-0.5">
              Est. {formatCurrency(convertCurrency(reportData.uncollectedUSD, 'USD', 'INR', usdToInrRate), 'INR')}
            </div>
            <p className="text-[11px] text-blue-700 mt-1">
              {reportData.unpaidIssuedInMonth.length} invoice{reportData.unpaidIssuedInMonth.length === 1 ? '' : 's'} awaiting deposit
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown Cards: Clients, Freelancer Salaries & Expense Categories */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Client Revenue Breakdown */}
        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <h4 className="text-sm font-bold text-stone-900 mb-1">
            Client Revenue ({formattedMonthTitle})
          </h4>
          <p className="text-xs text-stone-500 mb-4">
            Actual INR deposited in India bank vs. USD billed
          </p>

          {Object.keys(reportData.clientTotals).length === 0 ? (
            <div className="p-8 text-center bg-stone-50 rounded-xl text-xs text-stone-400">
              No payments received from clients in this month.
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(reportData.clientTotals).map(([client, amt]) => {
                const pct =
                  reportData.receivedRevenue > 0
                    ? Math.round((amt / reportData.receivedRevenue) * 100)
                    : 0;
                const billedUSD = reportData.clientBilledUSD[client] ?? 0;
                return (
                  <div key={client} className="text-xs">
                    <div className="flex justify-between font-medium text-stone-800 mb-1">
                      <span>{client}</span>
                      <span className="font-mono tabular-nums font-bold text-right">
                        {formatCurrency(amt, displayCurrency)}{' '}
                        <span className="text-stone-400 font-normal">
                          ({formatCurrency(billedUSD, 'USD')} · {pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Freelancer Salaries Breakdown */}
        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <h4 className="text-sm font-bold text-stone-900 mb-1">
            Salaries Paid ({formattedMonthTitle})
          </h4>
          <p className="text-xs text-stone-500 mb-4">
            Disbursements to core freelancers / artists
          </p>

          {Object.keys(reportData.salaryTotals).length === 0 ? (
            <div className="p-8 text-center bg-stone-50 rounded-xl text-xs text-stone-400">
              No salaries recorded in this month.
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(reportData.salaryTotals).map(([freelancer, amt]) => {
                const pct =
                  reportData.totalSalaries > 0
                    ? Math.round((amt / reportData.totalSalaries) * 100)
                    : 0;
                return (
                  <div key={freelancer} className="text-xs">
                    <div className="flex justify-between font-medium text-stone-800 mb-1">
                      <span>{freelancer}</span>
                      <span className="font-mono font-bold">
                        {formatCurrency(amt, displayCurrency)}{' '}
                        <span className="text-stone-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Expense Category Breakdown */}
        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <h4 className="text-sm font-bold text-stone-900 mb-1">
            Operating Expenses ({formattedMonthTitle})
          </h4>
          <p className="text-xs text-stone-500 mb-4">
            Categorical distribution of operating costs
          </p>

          {Object.keys(reportData.categoryTotals).length === 0 ? (
            <div className="p-8 text-center bg-stone-50 rounded-xl text-xs text-stone-400">
              No expenses recorded in this month.
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(reportData.categoryTotals).map(([cat, amt]) => {
                const pct =
                  reportData.totalExpenses > 0
                    ? Math.round((amt / reportData.totalExpenses) * 100)
                    : 0;
                return (
                  <div key={cat} className="text-xs">
                    <div className="flex justify-between font-medium text-stone-800 mb-1">
                      <span>{cat}</span>
                      <span className="font-mono font-bold">
                        {formatCurrency(amt, displayCurrency)}{' '}
                        <span className="text-stone-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-stone-700 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
