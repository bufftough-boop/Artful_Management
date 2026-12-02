export type Currency = 'USD' | 'INR';

export const FREELANCERS = [
  'Neha Sayana',
  'Sandeep Sidhu',
  'Raj Kumar',
  'Prateek Kaushik',
] as const;

export type FreelancerName = (typeof FREELANCERS)[number];

export type ExpenseCategory =
  | 'Software & Subscriptions'
  | 'Cloud & Hosting'
  | 'Hardware & Equipment'
  | 'Office & Coworking'
  | 'Marketing & Ads'
  | 'Professional Services'
  | 'Travel & Meals'
  | 'Utilities & Internet'
  | 'Taxes & Banking'
  | 'Other Expenses';

export type PaymentMethod =
  | 'Bank Transfer'
  | 'Credit Card'
  | 'Debit Card'
  | 'UPI'
  | 'PayPal'
  | 'Stripe / Wise'
  | 'Cash'
  | 'Other';

export interface Expense {
  id: string;
  userId: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: Currency;
  units?: number; // Number of units/licenses/seats purchased
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  paidBy?: string; // Who paid for this expense (e.g. Company Account, Neha Sayana, Raj Kumar, Prateek Kaushik, Sandeep Sidhu)
  notes?: string;
  createdAt: string;
  updatedAt: string;
  usedInPayout?: boolean;
  payoutBatchName?: string;
}

export type InvoiceStatus = 'paid' | 'unpaid' | 'overdue';

// Client Billing Invoices (always in USD $)
export interface Invoice {
  id: string;
  userId: string;
  clientName: string;
  projectTitle: string;
  invoiceNumber: string;
  amount: number;
  currency: 'USD'; // Always in USD as requested
  status: InvoiceStatus;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paidDate?: string | null; // Date payment was actually received into bank account
  expectedPaymentDate?: string; // Projected date if unpaid, used in cash flow forecast
  notes?: string;
  createdAt: string;
  updatedAt: string;
  usedInPayout?: boolean;
  payoutBatchName?: string;
  depositedAmountINR?: number | null; // Optional actual INR amount deposited into bank after USD conversion
}

export type SalaryPayoutType = 'retainer' | 'profit_share';

export const PARTNER_PROFIT_SPLIT: Record<string, number> = {
  'Neha Sayana': 20, // 20% of net profit
  'Raj Kumar': 20, // 20% of net profit
  'Prateek Kaushik': 30, // 30% of net profit
  'Sandeep Sidhu': 30, // 30% of net profit
};

// Salaries & Profit Share Paid to Partners / Freelancers (always in INR ₹)
export interface SalaryPayment {
  id: string;
  userId: string;
  freelancerName: string;
  role?: string; // Legacy/optional
  month: string; // YYYY-MM or milestone period
  amount: number; // Always in INR
  currency: Currency; // Always 'INR'
  paymentDate: string; // YYYY-MM-DD
  paymentMethod?: PaymentMethod;
  status: 'paid' | 'scheduled';
  notes?: string;
  createdAt: string;
  updatedAt: string;
  payoutType?: SalaryPayoutType; // 'retainer' or 'profit_share'
  profitSharePercent?: number; // e.g. 20 or 30
  projectBatchName?: string; // e.g. "Batch 1: 3 Completed Projects"
  projectCount?: number; // e.g. 2, 3, 4
}

export interface ExchangeRateInfo {
  base: 'USD';
  rates: {
    INR: number;
    [key: string]: number;
  };
  date: string;
  lastFetched: number; // timestamp
}

export interface CashFlowSummary {
  // Revenue (Incoming payments received from client projects in $)
  revenueUSD: number;
  revenueINR: number;

  // Operating Expenses Paid
  totalExpensesUSD: number;
  totalExpensesINR: number;

  // Salaries Paid to freelancers/artists
  totalSalariesUSD: number;
  totalSalariesINR: number;

  // Current Balance (Revenue - Expenses Paid - Salaries Paid)
  currentBalanceUSD: number;
  currentBalanceINR: number;

  // Receivables (UNPAID Billing from clients)
  pendingReceivablesUSD: number;
  pendingReceivablesINR: number;
  overdueReceivablesUSD: number;
  overdueReceivablesINR: number;

  // Total Projected (Current Balance + Pending)
  projectedCashUSD: number;
  projectedCashINR: number;

  // Counts
  paidInvoicesCount: number;
  actualDepositedInvoicesCount?: number;
  unpaidInvoicesCount: number;
  overdueInvoicesCount: number;
  expensesCount: number;
  salariesCount: number;
}

export interface ForecastDay {
  date: string; // YYYY-MM-DD
  displayDate: string;
  startingBalance: number;
  expectedInflow: number;
  expectedOutflow: number;
  netChange: number;
  endingBalance: number;
  items: Array<{
    type: 'invoice_receipt' | 'projected_expense' | 'salary_payout';
    title: string;
    amount: number;
    currency: Currency;
    convertedAmount: number;
  }>;
}

export type ProjectDocType = 'estimate' | 'invoice';

export interface ProjectDocItem {
  id: string;
  description: string;
  qty: number | string;
  rate: number;
  amount: number;
}

export interface ProjectDocument {
  id: string;
  type: ProjectDocType; // 'estimate' | 'invoice'
  docNumber: string; // e.g. "AN-EST-02651" or "AN-INV-02651"
  estimateNumber?: string; // used in invoice e.g. "AN-EST-02651"
  sourceEstimateId?: string; // ID linking back to original estimate
  convertedToInvoiceNumber?: string; // used in estimate to track linked invoice
  poNumber?: string; // used in invoice e.g. "PO-10492"
  date: string; // formatted e.g. "29 Sep 2026"
  validUntil: string; // e.g. "29 Oct 2026"
  
  // Bill To (Client details)
  clientName: string;
  clientAddressLine1: string;
  clientAddressLine2?: string;
  clientCityZip: string;
  clientCountry: string;

  // From (Artful Nest / TFS Media Pvt. Ltd. - prefilled)
  fromCompanyName: string;
  fromLegalName: string;
  fromAddressLine1: string;
  fromAddressLine2: string;
  fromPhone: string;
  fromGst: string;
  fromPan?: string;
  fromAccountNo?: string;
  fromIfsc?: string;
  fromBranch?: string;
  fromAuthorisedSignatory?: string;

  // Project info
  projectTitle: string;
  contactPerson: string;

  // Line items
  items: ProjectDocItem[];

  // Financials
  currency: Currency;
  subtotal: number;
  gstPercent: number; // default 0
  gstAmount: number;
  totalAmount: number;
  totalAmountINR?: number;

  // Terms and details
  deliverables: string;
  timeline: string;
  commercialTerms: string;

  createdAt: string;
  updatedAt: string;
  createdByEmail?: string;
}

