import { Expense, Invoice, SalaryPayment, Currency, CashFlowSummary, ForecastDay } from './types';
import { convertCurrency } from './currency';

/**
 * Returns the INR amount actually deposited in the India bank account for an invoice,
 * or falls back to market FX estimate if not yet entered / still unpaid.
 */
export function getInvoiceDepositedINR(
  inv: Invoice,
  usdToInrRate: number
): { amountINR: number; isActual: boolean } {
  if (typeof inv.depositedAmountINR === 'number' && inv.depositedAmountINR >= 0) {
    return { amountINR: inv.depositedAmountINR, isActual: true };
  }
  return {
    amountINR: convertCurrency(inv.amount, 'USD', 'INR', usdToInrRate),
    isActual: false,
  };
}

/**
 * Calculates complete cash flow metrics:
 * - Incoming Billing / Revenue USD: Total USD billed on paid invoices
 * - Processed / Deposited Revenue INR: Actual INR credited to India bank account (used for main accounting)
 * - Expenses Paid & Salaries Paid: Accounted directly in INR
 * - Current Balance: Processed Deposited Revenue INR - Expenses Paid INR - Salaries Paid INR
 * - Pending / Overdue Receivables: Incoming client bills in USD awaiting settlement
 */
export function calculateCashFlowMetrics(
  expenses: Expense[],
  invoices: Invoice[],
  salaries: SalaryPayment[] = [],
  usdToInrRate: number
): CashFlowSummary {
  let revenueUSD = 0;
  let revenueINR = 0;
  let actualDepositedInvoicesCount = 0;

  let totalExpensesINR = 0;
  let totalSalariesINR = 0;
  let pendingReceivablesUSD = 0;
  let overdueReceivablesUSD = 0;

  let paidInvoicesCount = 0;
  let unpaidInvoicesCount = 0;
  let overdueInvoicesCount = 0;
  let paidSalariesCount = 0;

  // 1. Process Client Invoices: Incoming billed in USD, processed/deposited in INR
  invoices.forEach((inv) => {
    const amountInUSD = inv.amount;

    if (inv.status === 'paid') {
      revenueUSD += amountInUSD;
      const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
      revenueINR += amountINR;
      if (isActual) actualDepositedInvoicesCount++;
      paidInvoicesCount++;
    } else if (inv.status === 'overdue') {
      overdueReceivablesUSD += amountInUSD;
      overdueInvoicesCount++;
    } else {
      pendingReceivablesUSD += amountInUSD;
      unpaidInvoicesCount++;
    }
  });

  // 2. Process Operating Expenses (Main accounting in INR)
  expenses.forEach((exp) => {
    const units = exp.units && exp.units > 0 ? exp.units : 1;
    const totalExp = exp.amount * units;
    const amountInINR =
      exp.currency === 'INR'
        ? totalExp
        : convertCurrency(totalExp, 'USD', 'INR', usdToInrRate);
    totalExpensesINR += amountInINR;
  });

  // 3. Process Salaries Paid to Partners / Freelancers (Main accounting in INR)
  salaries.forEach((sal) => {
    if (sal.status === 'paid') {
      const amountInINR =
        sal.currency === 'INR'
          ? sal.amount
          : convertCurrency(sal.amount, 'USD', 'INR', usdToInrRate);
      totalSalariesINR += amountInINR;
      paidSalariesCount++;
    }
  });

  // Main Accounting Balance in INR = Actual Deposited INR - Expenses INR - Salaries INR
  revenueINR = Number(revenueINR.toFixed(2));
  totalExpensesINR = Number(totalExpensesINR.toFixed(2));
  totalSalariesINR = Number(totalSalariesINR.toFixed(2));
  const currentBalanceINR = Number((revenueINR - totalExpensesINR - totalSalariesINR).toFixed(2));

  const pendingReceivablesINR = convertCurrency(pendingReceivablesUSD, 'USD', 'INR', usdToInrRate);
  const overdueReceivablesINR = convertCurrency(overdueReceivablesUSD, 'USD', 'INR', usdToInrRate);
  const projectedCashINR = Number(
    (currentBalanceINR + pendingReceivablesINR + overdueReceivablesINR).toFixed(2)
  );

  const totalExpensesUSD = convertCurrency(totalExpensesINR, 'INR', 'USD', usdToInrRate);
  const totalSalariesUSD = convertCurrency(totalSalariesINR, 'INR', 'USD', usdToInrRate);
  const currentBalanceUSD = convertCurrency(currentBalanceINR, 'INR', 'USD', usdToInrRate);
  const projectedCashUSD = Number(
    (currentBalanceUSD + pendingReceivablesUSD + overdueReceivablesUSD).toFixed(2)
  );

  return {
    revenueUSD,
    revenueINR,

    totalExpensesUSD,
    totalExpensesINR,

    totalSalariesUSD,
    totalSalariesINR,

    currentBalanceUSD,
    currentBalanceINR,

    pendingReceivablesUSD,
    pendingReceivablesINR,

    overdueReceivablesUSD,
    overdueReceivablesINR,

    projectedCashUSD,
    projectedCashINR,

    paidInvoicesCount,
    actualDepositedInvoicesCount,
    unpaidInvoicesCount,
    overdueInvoicesCount,
    expensesCount: expenses.length,
    salariesCount: paidSalariesCount,
  };
}

/**
 * Generate 30, 60, or 90 day day-by-day cash flow forecast
 */
export function generateCashFlowForecast(
  expenses: Expense[],
  invoices: Invoice[],
  salaries: SalaryPayment[] = [],
  usdToInrRate: number,
  displayCurrency: Currency,
  daysCount: 30 | 60 | 90 = 30
): ForecastDay[] {
  // 1. Current Balance in display currency
  const metrics = calculateCashFlowMetrics(expenses, invoices, salaries, usdToInrRate);
  const startingCashBalance =
    displayCurrency === 'USD' ? metrics.currentBalanceUSD : metrics.currentBalanceINR;

  // 2. Estimate daily burn based on expenses + monthly salaries
  const now = new Date();
  const sixtyDaysAgo = new Date();
  sixtyDaysAgo.setDate(now.getDate() - 60);

  const recentExpenses = expenses.filter((e) => {
    const d = new Date(e.date);
    return d >= sixtyDaysAgo && d <= now;
  });

  const totalRecentExpenseConverted = recentExpenses.reduce((sum, e) => {
    const units = e.units && e.units > 0 ? e.units : 1;
    const converted = convertCurrency(e.amount * units, e.currency, displayCurrency, usdToInrRate);
    return sum + converted;
  }, 0);

  const daysInSample = Math.max(15, Math.min(60, recentExpenses.length ? 30 : 30));
  const estimatedDailyBurn = totalRecentExpenseConverted / daysInSample;

  // 3. Map unpaid/overdue client invoices to expected payment date
  const pendingInvoices = invoices.filter((inv) => inv.status !== 'paid');

  const invoiceForecastMap: Record<
    string,
    Array<{ title: string; amount: number; currency: Currency; convertedAmount: number }>
  > = {};

  pendingInvoices.forEach((inv) => {
    let targetDateStr = inv.expectedPaymentDate || inv.dueDate;
    const targetDate = new Date(targetDateStr);

    if (isNaN(targetDate.getTime()) || targetDate < now) {
      const nearFuture = new Date();
      nearFuture.setDate(now.getDate() + 3);
      targetDateStr = nearFuture.toISOString().split('T')[0];
    }

    if (!invoiceForecastMap[targetDateStr]) {
      invoiceForecastMap[targetDateStr] = [];
    }

    const converted = convertCurrency(inv.amount, inv.currency, displayCurrency, usdToInrRate);
    invoiceForecastMap[targetDateStr].push({
      title: `${inv.clientName} (${inv.invoiceNumber})`,
      amount: inv.amount,
      currency: inv.currency,
      convertedAmount: converted,
    });
  });

  // 4. Generate timeline
  const timeline: ForecastDay[] = [];
  let runningBalance = startingCashBalance;

  for (let i = 0; i < daysCount; i++) {
    const currentDate = new Date();
    currentDate.setDate(now.getDate() + i);
    const dateKey = currentDate.toISOString().split('T')[0];

    const displayDate = currentDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    const dayItems: ForecastDay['items'] = [];
    let dayInflow = 0;

    if (invoiceForecastMap[dateKey]) {
      invoiceForecastMap[dateKey].forEach((inv) => {
        dayInflow += inv.convertedAmount;
        dayItems.push({
          type: 'invoice_receipt',
          title: `Client Payment: ${inv.title}`,
          amount: inv.amount,
          currency: inv.currency,
          convertedAmount: inv.convertedAmount,
        });
      });
    }

    const dayOutflow = estimatedDailyBurn;
    if (estimatedDailyBurn > 0 && i % 4 === 0) {
      dayItems.push({
        type: 'projected_expense',
        title: 'Estimated Operational Costs',
        amount: Math.round(estimatedDailyBurn * 4),
        currency: displayCurrency,
        convertedAmount: Math.round(estimatedDailyBurn * 4),
      });
    }

    const netChange = dayInflow - dayOutflow;
    const dayStarting = runningBalance;
    runningBalance += netChange;

    timeline.push({
      date: dateKey,
      displayDate,
      startingBalance: Math.round(dayStarting * 100) / 100,
      expectedInflow: Math.round(dayInflow * 100) / 100,
      expectedOutflow: Math.round(dayOutflow * 100) / 100,
      netChange: Math.round(netChange * 100) / 100,
      endingBalance: Math.round(runningBalance * 100) / 100,
      items: dayItems,
    });
  }

  return timeline;
}
