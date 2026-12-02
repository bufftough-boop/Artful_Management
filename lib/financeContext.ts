import {
  Expense,
  Invoice,
  SalaryPayment,
  ProjectDocument,
  Currency,
  PARTNER_PROFIT_SPLIT,
} from './types';
import { convertCurrency } from './currency';
import { calculateCashFlowMetrics, getInvoiceDepositedINR } from './calculations';

const PARTNER_EMAIL_TO_NAME: Record<string, string> = {
  'bufftough@gmail.com': 'Sandeep Sidhu',
  '3dquil@gmail.com': 'Raj Kumar',
  'prateekkaushik.2009@gmail.com': 'Prateek Kaushik',
  'neha.sayana@gmail.com': 'Neha Sayana',
};

const PARTNER_ALIASES: Array<{ name: string; keywords: string[] }> = [
  { name: 'Neha Sayana', keywords: ['neha'] },
  { name: 'Raj Kumar', keywords: ['raj'] },
  { name: 'Prateek Kaushik', keywords: ['prateek', 'pratik'] },
  { name: 'Sandeep Sidhu', keywords: ['sandeep', 'sidhu'] },
];

export function detectExpensePayer(exp: Expense): {
  payer: string;
  source: 'explicit' | 'notes_or_title' | 'unassigned';
  loggedBy: string;
} {
  const loggedBy =
    PARTNER_EMAIL_TO_NAME[(exp.userId || '').toLowerCase()] || exp.userId || 'Unknown';

  if (exp.paidBy && exp.paidBy.trim() !== '') {
    return {
      payer: exp.paidBy.trim(),
      source: 'explicit',
      loggedBy,
    };
  }

  const text = `${exp.title || ''} ${exp.notes || ''}`.toLowerCase();
  for (const alias of PARTNER_ALIASES) {
    if (alias.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(text))) {
      return {
        payer: alias.name,
        source: 'notes_or_title',
        loggedBy,
      };
    }
  }

  return {
    payer: 'Company Account / Unspecified',
    source: 'unassigned',
    loggedBy,
  };
}

export interface FinancialContextPayload {
  generatedAt: string;
  currentMonth: string;
  displayCurrency: Currency;
  usdToInrRate: number;
  currentUserEmail: string | null;
  partnerProfitSplitPolicy: Record<string, number>;
  overallMetrics: {
    revenueUSD: number;
    revenueINR: number;
    actualDepositedInvoicesCount: number;
    totalExpensesUSD: number;
    totalExpensesINR: number;
    totalSalariesPaidUSD: number;
    totalSalariesPaidINR: number;
    currentBalanceUSD: number;
    currentBalanceINR: number;
    pendingReceivablesUSD: number;
    pendingReceivablesINR: number;
    overdueReceivablesUSD: number;
    overdueReceivablesINR: number;
    projectedCashUSD: number;
    projectedCashINR: number;
  };
  expensesByPayer: Array<{
    payer: string;
    count: number;
    totalUSD: number;
    totalINR: number;
    unusedTotalINR: number;
    usedTotalINR: number;
    items: Array<{
      id: string;
      date: string;
      title: string;
      category: string;
      unitAmount: number;
      units: number;
      totalOriginal: number;
      currency: Currency;
      totalINR: number;
      totalUSD: number;
      paymentMethod: string;
      payerSource: string;
      loggedBy: string;
      usedInPayout: boolean;
      payoutBatchName?: string;
      notes?: string;
    }>;
  }>;
  expensesByMonth: Array<{
    month: string;
    count: number;
    totalUSD: number;
    totalINR: number;
    unusedTotalINR: number;
  }>;
  expensesByCategory: Array<{
    category: string;
    count: number;
    totalINR: number;
    totalUSD: number;
  }>;
  invoicesSummary: {
    totalCount: number;
    paidCount: number;
    actualDepositedCount: number;
    unpaidCount: number;
    overdueCount: number;
    paidBilledTotalUSD: number;
    paidDepositedTotalINR: number;
    unusedPaidCount: number;
    unusedPaidTotalUSD: number;
    unusedPaidTotalINR: number;
    unusedPaidDepositedINR: number;
    items: Array<{
      id: string;
      invoiceNumber: string;
      clientName: string;
      projectTitle: string;
      amountUSD: number;
      amountINR: number;
      isActualDepositINR: boolean;
      effectiveRate: number;
      status: string;
      issueDate: string;
      dueDate: string;
      paidDate?: string | null;
      expectedPaymentDate?: string;
      usedInPayout: boolean;
      payoutBatchName?: string;
      notes?: string;
    }>;
  };
  salariesSummary: {
    totalPaidINR: number;
    totalScheduledINR: number;
    byPartner: Array<{
      partnerName: string;
      policySharePercent: number;
      totalPaidINR: number;
      totalScheduledINR: number;
      profitSharePaidINR: number;
      retainerPaidINR: number;
      payoutCount: number;
    }>;
    items: Array<{
      id: string;
      freelancerName: string;
      month: string;
      amountINR: number;
      paymentDate: string;
      status: string;
      payoutType?: string;
      profitSharePercent?: number;
      projectBatchName?: string;
      paymentMethod?: string;
      notes?: string;
    }>;
  };
  projectDocumentsSummary: {
    estimatesCount: number;
    invoicesCount: number;
    items: Array<{
      docNumber: string;
      type: string;
      clientName: string;
      projectTitle: string;
      date: string;
      validUntil: string;
      totalAmount: number;
      currency: Currency;
      totalAmountINR: number;
      convertedToInvoiceNumber?: string;
      estimateNumber?: string;
    }>;
  };
}

export function buildFinancialContext(params: {
  expenses: Expense[];
  invoices: Invoice[];
  salaries: SalaryPayment[];
  projectDocuments: ProjectDocument[];
  usdToInrRate: number;
  displayCurrency: Currency;
  currentUserEmail: string | null;
}): FinancialContextPayload {
  const {
    expenses,
    invoices,
    salaries,
    projectDocuments,
    usdToInrRate,
    displayCurrency,
    currentUserEmail,
  } = params;

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const metrics = calculateCashFlowMetrics(expenses, invoices, salaries, usdToInrRate);

  const payerMap: Record<
    string,
    FinancialContextPayload['expensesByPayer'][number]
  > = {};
  const monthMap: Record<
    string,
    { month: string; count: number; totalUSD: number; totalINR: number; unusedTotalINR: number }
  > = {};
  const categoryMap: Record<
    string,
    { category: string; count: number; totalINR: number; totalUSD: number }
  > = {};

  expenses.forEach((exp) => {
    const units = exp.units && exp.units > 0 ? exp.units : 1;
    const totalOriginal = Number((exp.amount * units).toFixed(2));
    const totalINR =
      exp.currency === 'INR'
        ? totalOriginal
        : convertCurrency(totalOriginal, 'USD', 'INR', usdToInrRate);
    const totalUSD =
      exp.currency === 'USD'
        ? totalOriginal
        : convertCurrency(totalOriginal, 'INR', 'USD', usdToInrRate);

    const { payer, source, loggedBy } = detectExpensePayer(exp);
    const isUsed = Boolean(exp.usedInPayout);

    if (!payerMap[payer]) {
      payerMap[payer] = {
        payer,
        count: 0,
        totalUSD: 0,
        totalINR: 0,
        unusedTotalINR: 0,
        usedTotalINR: 0,
        items: [],
      };
    }

    payerMap[payer].count += 1;
    payerMap[payer].totalUSD = Number((payerMap[payer].totalUSD + totalUSD).toFixed(2));
    payerMap[payer].totalINR = Number((payerMap[payer].totalINR + totalINR).toFixed(2));
    if (isUsed) {
      payerMap[payer].usedTotalINR = Number((payerMap[payer].usedTotalINR + totalINR).toFixed(2));
    } else {
      payerMap[payer].unusedTotalINR = Number((payerMap[payer].unusedTotalINR + totalINR).toFixed(2));
    }

    payerMap[payer].items.push({
      id: exp.id,
      date: exp.date,
      title: exp.title,
      category: exp.category,
      unitAmount: exp.amount,
      units,
      totalOriginal,
      currency: exp.currency,
      totalINR,
      totalUSD,
      paymentMethod: exp.paymentMethod,
      payerSource: source,
      loggedBy,
      usedInPayout: isUsed,
      payoutBatchName: exp.payoutBatchName,
      notes: exp.notes,
    });

    const m = exp.date ? exp.date.substring(0, 7) : 'Unknown';
    if (!monthMap[m]) {
      monthMap[m] = { month: m, count: 0, totalUSD: 0, totalINR: 0, unusedTotalINR: 0 };
    }
    monthMap[m].count += 1;
    monthMap[m].totalUSD = Number((monthMap[m].totalUSD + totalUSD).toFixed(2));
    monthMap[m].totalINR = Number((monthMap[m].totalINR + totalINR).toFixed(2));
    if (!isUsed) {
      monthMap[m].unusedTotalINR = Number((monthMap[m].unusedTotalINR + totalINR).toFixed(2));
    }

    if (!categoryMap[exp.category]) {
      categoryMap[exp.category] = { category: exp.category, count: 0, totalINR: 0, totalUSD: 0 };
    }
    categoryMap[exp.category].count += 1;
    categoryMap[exp.category].totalINR = Number((categoryMap[exp.category].totalINR + totalINR).toFixed(2));
    categoryMap[exp.category].totalUSD = Number((categoryMap[exp.category].totalUSD + totalUSD).toFixed(2));
  });

  const paidInvoices = invoices.filter((i) => i.status === 'paid');
  const paidBilledTotalUSD = paidInvoices.reduce((s, i) => s + i.amount, 0);
  const paidDepositedTotalINR = paidInvoices.reduce(
    (s, i) => s + getInvoiceDepositedINR(i, usdToInrRate).amountINR,
    0
  );

  const unusedPaidInvoices = invoices.filter((i) => i.status === 'paid' && !i.usedInPayout);
  const unusedPaidTotalUSD = unusedPaidInvoices.reduce((s, i) => s + i.amount, 0);
  const unusedPaidDepositedINR = unusedPaidInvoices.reduce(
    (s, i) => s + getInvoiceDepositedINR(i, usdToInrRate).amountINR,
    0
  );

  const partnerTotals: Record<
    string,
    FinancialContextPayload['salariesSummary']['byPartner'][number]
  > = {};

  Object.entries(PARTNER_PROFIT_SPLIT).forEach(([name, pct]) => {
    partnerTotals[name] = {
      partnerName: name,
      policySharePercent: pct,
      totalPaidINR: 0,
      totalScheduledINR: 0,
      profitSharePaidINR: 0,
      retainerPaidINR: 0,
      payoutCount: 0,
    };
  });

  let totalPaidINR = 0;
  let totalScheduledINR = 0;

  salaries.forEach((sal) => {
    if (!partnerTotals[sal.freelancerName]) {
      partnerTotals[sal.freelancerName] = {
        partnerName: sal.freelancerName,
        policySharePercent: PARTNER_PROFIT_SPLIT[sal.freelancerName] ?? 0,
        totalPaidINR: 0,
        totalScheduledINR: 0,
        profitSharePaidINR: 0,
        retainerPaidINR: 0,
        payoutCount: 0,
      };
    }

    const target = partnerTotals[sal.freelancerName];
    target.payoutCount += 1;

    if (sal.status === 'paid') {
      totalPaidINR += sal.amount;
      target.totalPaidINR += sal.amount;
      if (sal.payoutType === 'profit_share') {
        target.profitSharePaidINR += sal.amount;
      } else {
        target.retainerPaidINR += sal.amount;
      }
    } else {
      totalScheduledINR += sal.amount;
      target.totalScheduledINR += sal.amount;
    }
  });

  return {
    generatedAt: now.toISOString(),
    currentMonth,
    displayCurrency,
    usdToInrRate,
    currentUserEmail,
    partnerProfitSplitPolicy: PARTNER_PROFIT_SPLIT,
    overallMetrics: {
      revenueUSD: metrics.revenueUSD,
      revenueINR: metrics.revenueINR,
      actualDepositedInvoicesCount: metrics.actualDepositedInvoicesCount ?? 0,
      totalExpensesUSD: metrics.totalExpensesUSD,
      totalExpensesINR: metrics.totalExpensesINR,
      totalSalariesPaidUSD: metrics.totalSalariesUSD,
      totalSalariesPaidINR: metrics.totalSalariesINR,
      currentBalanceUSD: metrics.currentBalanceUSD,
      currentBalanceINR: metrics.currentBalanceINR,
      pendingReceivablesUSD: metrics.pendingReceivablesUSD,
      pendingReceivablesINR: metrics.pendingReceivablesINR,
      overdueReceivablesUSD: metrics.overdueReceivablesUSD,
      overdueReceivablesINR: metrics.overdueReceivablesINR,
      projectedCashUSD: metrics.projectedCashUSD,
      projectedCashINR: metrics.projectedCashINR,
    },
    expensesByPayer: Object.values(payerMap).sort((a, b) => b.totalINR - a.totalINR),
    expensesByMonth: Object.values(monthMap).sort((a, b) => b.month.localeCompare(a.month)),
    expensesByCategory: Object.values(categoryMap).sort((a, b) => b.totalINR - a.totalINR),
    invoicesSummary: {
      totalCount: invoices.length,
      paidCount: metrics.paidInvoicesCount,
      actualDepositedCount: metrics.actualDepositedInvoicesCount ?? 0,
      unpaidCount: metrics.unpaidInvoicesCount,
      overdueCount: metrics.overdueInvoicesCount,
      paidBilledTotalUSD: Number(paidBilledTotalUSD.toFixed(2)),
      paidDepositedTotalINR: Number(paidDepositedTotalINR.toFixed(2)),
      unusedPaidCount: unusedPaidInvoices.length,
      unusedPaidTotalUSD: Number(unusedPaidTotalUSD.toFixed(2)),
      unusedPaidTotalINR: Number(unusedPaidDepositedINR.toFixed(2)),
      unusedPaidDepositedINR: Number(unusedPaidDepositedINR.toFixed(2)),
      items: invoices.map((inv) => {
        const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
        const effectiveRate =
          inv.amount > 0 ? Number((amountINR / inv.amount).toFixed(2)) : usdToInrRate;
        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          clientName: inv.clientName,
          projectTitle: inv.projectTitle,
          amountUSD: inv.amount,
          amountINR,
          isActualDepositINR: isActual,
          effectiveRate,
          status: inv.status,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          paidDate: inv.paidDate,
          expectedPaymentDate: inv.expectedPaymentDate,
          usedInPayout: Boolean(inv.usedInPayout),
          payoutBatchName: inv.payoutBatchName,
          notes: inv.notes,
        };
      }),
    },
    salariesSummary: {
      totalPaidINR,
      totalScheduledINR,
      byPartner: Object.values(partnerTotals),
      items: salaries.map((s) => ({
        id: s.id,
        freelancerName: s.freelancerName,
        month: s.month,
        amountINR: s.amount,
        paymentDate: s.paymentDate,
        status: s.status,
        payoutType: s.payoutType,
        profitSharePercent: s.profitSharePercent,
        projectBatchName: s.projectBatchName,
        paymentMethod: s.paymentMethod,
        notes: s.notes,
      })),
    },
    projectDocumentsSummary: {
      estimatesCount: projectDocuments.filter((d) => d.type === 'estimate').length,
      invoicesCount: projectDocuments.filter((d) => d.type === 'invoice').length,
      items: projectDocuments.map((d) => ({
        docNumber: d.docNumber,
        type: d.type,
        clientName: d.clientName,
        projectTitle: d.projectTitle,
        date: d.date,
        validUntil: d.validUntil,
        totalAmount: d.totalAmount,
        currency: d.currency,
        totalAmountINR:
          d.totalAmountINR ||
          (d.currency === 'INR'
            ? d.totalAmount
            : convertCurrency(d.totalAmount, 'USD', 'INR', usdToInrRate)),
        convertedToInvoiceNumber: d.convertedToInvoiceNumber,
        estimateNumber: d.estimateNumber,
      })),
    },
  };
}
