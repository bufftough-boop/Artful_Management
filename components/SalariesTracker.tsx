'use client';

import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  Search,
  Filter,
  Trash2,
  Edit2,
  Calendar,
  Users,
  X,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  Check,
  PieChart,
  Coins,
  Briefcase,
  Percent,
  Calculator,
  CheckSquare,
  Square,
  Info,
  Sparkles,
  TrendingDown,
  RotateCcw,
  Receipt,
  Building2,
  AlertCircle,
  DollarSign,
} from 'lucide-react';
import {
  SalaryPayment,
  Currency,
  FREELANCERS,
  FreelancerName,
  PARTNER_PROFIT_SPLIT,
  SalaryPayoutType,
  Invoice,
  Expense,
  PaymentMethod,
} from '@/lib/types';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';

interface SalariesTrackerProps {
  salaries: SalaryPayment[];
  invoices?: Invoice[];
  expenses?: Expense[];
  displayCurrency: Currency;
  usdToInrRate: number;
  onAddSalary: (
    item: Omit<SalaryPayment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<string | void>;
  onUpdateSalary: (id: string, updates: Partial<SalaryPayment>) => Promise<void>;
  onDeleteSalary: (id: string) => Promise<void>;
  onUpdateInvoice?: (id: string, updates: Partial<Invoice>) => Promise<void>;
  onUpdateExpense?: (id: string, updates: Partial<Expense>) => Promise<void>;
}

// Standard retainer salary in INR for reference
const STANDARD_RETAINERS: Record<string, number> = {
  'Neha Sayana': 65000,
  'Sandeep Sidhu': 70000,
  'Raj Kumar': 60000,
  'Prateek Kaushik': 55000,
};

function formatINR(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

function formatMonthShort(monthKey: string): string {
  if (!monthKey || monthKey.length < 7) return monthKey;
  const [year, month] = monthKey.split('-');
  const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatMonthLong(monthKey: string): string {
  if (!monthKey || monthKey.length < 7) return monthKey;
  const [year, month] = monthKey.split('-');
  const d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export const SalariesTracker: React.FC<SalariesTrackerProps> = ({
  salaries,
  invoices = [],
  expenses = [],
  displayCurrency: _displayCurrency,
  usdToInrRate,
  onAddSalary,
  onUpdateSalary,
  onDeleteSalary,
  onUpdateInvoice,
  onUpdateExpense,
}) => {
  // Main table filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFreelancer, setSelectedFreelancer] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPayoutType, setSelectedPayoutType] = useState<'ALL' | 'retainer' | 'profit_share'>('ALL');
  const [selectedMonthTab, setSelectedMonthTab] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'records' | 'matrix'>('records');

  // Single record Edit modal (for editing existing payouts in ledger)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingSalary, setEditingSalary] = useState<SalaryPayment | null>(null);
  const [editEmployeeName, setEditEmployeeName] = useState('Neha Sayana');
  const [editMonth, setEditMonth] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState<'paid' | 'scheduled'>('paid');
  const [editNotes, setEditNotes] = useState('');
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);

  // Delete modal state
  const [salaryToDelete, setSalaryToDelete] = useState<SalaryPayment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // --- RECORD SALARY PAYOUT MODAL STATE ---
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);

  // 1. Partner Percentages (Neha 20%, Raj 20%, Prateek 30%, Sidhu 30%)
  const [partnerPercentages, setPartnerPercentages] = useState<Record<string, number>>({
    'Neha Sayana': 20,
    'Raj Kumar': 20,
    'Prateek Kaushik': 30,
    'Sandeep Sidhu': 30,
  });

  // 2. Selected Invoices & Expenses (with optional per-invoice actual INR deposited overrides)
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);
  const [invoiceInrOverrides, setInvoiceInrOverrides] = useState<Record<string, number>>({});
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingInvoiceInrInput, setEditingInvoiceInrInput] = useState<string>('');
  const [editingPrevInr, setEditingPrevInr] = useState<number | null>(null);
  const committingInvoiceRef = useRef<string | null>(null);

  // 3. Selection Tabs & Searches within the pop-up
  const [invoiceTab, setInvoiceTab] = useState<'unused' | 'all' | 'used'>('unused');
  const [expenseTab, setExpenseTab] = useState<'unused' | 'all' | 'used'>('unused');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');

  // 4. Payout Record Details
  const [payoutBatchTitle, setPayoutBatchTitle] = useState('Salary Payout');
  const [payoutDate, setPayoutDate] = useState(new Date().toISOString().split('T')[0]);
  const [payoutMonth, setPayoutMonth] = useState(new Date().toISOString().substring(0, 7));
  const [payoutStatus, setPayoutStatus] = useState<'paid' | 'scheduled'>('paid');
  const [payoutMethod, setPayoutMethod] = useState<PaymentMethod>('Bank Transfer');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [isPayoutSubmitting, setIsPayoutSubmitting] = useState(false);

  // Distinct months in ledger
  const distinctMonths = useMemo(() => {
    const set = new Set<string>();
    salaries.forEach((s) => {
      if (s.month) set.add(s.month);
    });
    if (set.size === 0) {
      set.add(new Date().toISOString().substring(0, 7));
    }
    return Array.from(set).sort().reverse();
  }, [salaries]);

  // Aggregate monthly stats
  const monthlyStats = useMemo(() => {
    const map: Record<
      string,
      {
        month: string;
        totalAmountINR: number;
        paidAmountINR: number;
        paidCount: number;
        scheduledCount: number;
        totalCount: number;
        employees: Record<string, { amount: number; status: 'paid' | 'scheduled'; paymentDate: string }>;
      }
    > = {};

    distinctMonths.forEach((m) => {
      map[m] = {
        month: m,
        totalAmountINR: 0,
        paidAmountINR: 0,
        paidCount: 0,
        scheduledCount: 0,
        totalCount: 0,
        employees: {},
      };
    });

    salaries.forEach((s) => {
      const m = s.month || s.paymentDate?.substring(0, 7);
      if (!map[m]) {
        map[m] = {
          month: m,
          totalAmountINR: 0,
          paidAmountINR: 0,
          paidCount: 0,
          scheduledCount: 0,
          totalCount: 0,
          employees: {},
        };
      }
      map[m].totalAmountINR += s.amount;
      map[m].totalCount += 1;
      if (s.status === 'paid') {
        map[m].paidAmountINR += s.amount;
        map[m].paidCount += 1;
      } else {
        map[m].scheduledCount += 1;
      }
      map[m].employees[s.freelancerName] = {
        amount: s.amount,
        status: s.status,
        paymentDate: s.paymentDate,
      };
    });

    return map;
  }, [salaries, distinctMonths]);

  // Overall metrics
  const overallStats = useMemo(() => {
    let paidTotal = 0;
    let paidRetainers = 0;
    let paidProfitShares = 0;

    salaries.forEach((s) => {
      if (s.status === 'paid') {
        paidTotal += s.amount;
        if (s.payoutType === 'profit_share') {
          paidProfitShares += s.amount;
        } else {
          paidRetainers += s.amount;
        }
      }
    });

    return {
      paidTotal,
      paidRetainers,
      paidProfitShares,
    };
  }, [salaries]);

  // Per-employee aggregates
  const employeeTotals = useMemo(() => {
    const map: Record<
      string,
      {
        count: number;
        totalINR: number;
        retainerINR: number;
        profitShareINR: number;
        profitPercent: number;
      }
    > = {};

    FREELANCERS.forEach((f) => {
      map[f] = {
        count: 0,
        totalINR: 0,
        retainerINR: 0,
        profitShareINR: 0,
        profitPercent: PARTNER_PROFIT_SPLIT[f] || 25,
      };
    });

    salaries.forEach((s) => {
      if (!map[s.freelancerName]) {
        map[s.freelancerName] = {
          count: 0,
          totalINR: 0,
          retainerINR: 0,
          profitShareINR: 0,
          profitPercent: PARTNER_PROFIT_SPLIT[s.freelancerName] || 0,
        };
      }
      if (s.status === 'paid') {
        map[s.freelancerName].count++;
        map[s.freelancerName].totalINR += s.amount;
        if (s.payoutType === 'profit_share') {
          map[s.freelancerName].profitShareINR += s.amount;
        } else {
          map[s.freelancerName].retainerINR += s.amount;
        }
      }
    });
    return map;
  }, [salaries]);

  // Filtered salary ledger list
  const filteredSalaries = useMemo(() => {
    return salaries
      .filter((item) => {
        const matchesSearch =
          item.freelancerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (item.notes && item.notes.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (item.projectBatchName &&
            item.projectBatchName.toLowerCase().includes(searchTerm.toLowerCase()));

        const matchesFreelancer =
          selectedFreelancer === 'ALL' || item.freelancerName === selectedFreelancer;
        const matchesStatus =
          selectedStatus === 'ALL' || item.status === selectedStatus;
        const matchesMonthTab =
          selectedMonthTab === 'ALL' || item.month === selectedMonthTab;
        const matchesPayoutType =
          selectedPayoutType === 'ALL' ||
          (selectedPayoutType === 'profit_share'
            ? item.payoutType === 'profit_share'
            : item.payoutType !== 'profit_share');

        return (
          matchesSearch &&
          matchesFreelancer &&
          matchesStatus &&
          matchesMonthTab &&
          matchesPayoutType
        );
      })
      .sort((a, b) => {
        const cmpDate = (b.paymentDate || '').localeCompare(a.paymentDate || '');
        if (cmpDate !== 0) return cmpDate;
        return (b.month || '').localeCompare(a.month || '');
      });
  }, [
    salaries,
    searchTerm,
    selectedFreelancer,
    selectedStatus,
    selectedMonthTab,
    selectedPayoutType,
  ]);

  // -------------------------------------------------------------
  // CALCULATIONS FOR "RECORD SALARY PAYOUT" MODAL
  // -------------------------------------------------------------
  const selectedInvoicesList = useMemo(() => {
    return invoices.filter((inv) => selectedInvoiceIds.includes(inv.id));
  }, [invoices, selectedInvoiceIds]);

  const selectedInvoicesGrossUSD = useMemo(() => {
    return selectedInvoicesList.reduce((sum, inv) => sum + (inv.amount || 0), 0);
  }, [selectedInvoicesList]);

  const getInvoiceAutoINR = useCallback(
    (inv: Invoice) => Math.round((inv.amount || 0) * usdToInrRate),
    [usdToInrRate]
  );

  const getInvoiceEffectiveINR = useCallback(
    (inv: Invoice) => {
      if (Object.prototype.hasOwnProperty.call(invoiceInrOverrides, inv.id)) {
        return invoiceInrOverrides[inv.id];
      }
      if (typeof inv.depositedAmountINR === 'number' && inv.depositedAmountINR >= 0) {
        return Math.round(inv.depositedAmountINR);
      }
      return Math.round((inv.amount || 0) * usdToInrRate);
    },
    [invoiceInrOverrides, usdToInrRate]
  );

  const selectedInvoicesGrossINR = useMemo(() => {
    return selectedInvoicesList.reduce((sum, inv) => sum + getInvoiceEffectiveINR(inv), 0);
  }, [selectedInvoicesList, getInvoiceEffectiveINR]);

  const selectedExpensesList = useMemo(() => {
    return expenses.filter((exp) => selectedExpenseIds.includes(exp.id));
  }, [expenses, selectedExpenseIds]);

  const selectedExpensesTotalINR = useMemo(() => {
    return selectedExpensesList.reduce((sum, exp) => {
      const units = exp.units && exp.units > 0 ? exp.units : 1;
      const raw = (exp.amount || 0) * units;
      const inr = exp.currency === 'USD' ? Math.round(raw * usdToInrRate) : raw;
      return sum + inr;
    }, 0);
  }, [selectedExpensesList, usdToInrRate]);

  // Net Distributable Profit Pool = Gross Revenue - Covered Company Expenses
  const netProfitPoolINR = useMemo(() => {
    return Math.max(0, selectedInvoicesGrossINR - selectedExpensesTotalINR);
  }, [selectedInvoicesGrossINR, selectedExpensesTotalINR]);

  // Total partner percentages sum
  const totalPercentages = useMemo(() => {
    return Object.values(partnerPercentages).reduce((acc, curr) => acc + (Number(curr) || 0), 0);
  }, [partnerPercentages]);

  // Payout amounts per partner
  const partnerPayouts = useMemo(() => {
    return FREELANCERS.map((name) => {
      const pct = partnerPercentages[name] ?? 0;
      const amountINR = Math.round((netProfitPoolINR * pct) / 100);
      const amountUSD = usdToInrRate > 0 ? Math.round(amountINR / usdToInrRate) : 0;
      return {
        name,
        percent: pct,
        amountINR,
        amountUSD,
      };
    });
  }, [partnerPercentages, netProfitPoolINR, usdToInrRate]);

  // Invoices filtered inside modal
  const modalInvoicesList = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceTab === 'unused' && inv.usedInPayout) return false;
      if (invoiceTab === 'used' && !inv.usedInPayout) return false;
      if (invoiceSearch.trim()) {
        const q = invoiceSearch.toLowerCase();
        const matchesClient = (inv.clientName || '').toLowerCase().includes(q);
        const matchesProj = (inv.projectTitle || '').toLowerCase().includes(q);
        const matchesNum = (inv.invoiceNumber || '').toLowerCase().includes(q);
        if (!matchesClient && !matchesProj && !matchesNum) return false;
      }
      return true;
    });
  }, [invoices, invoiceTab, invoiceSearch]);

  // Expenses filtered inside modal
  const modalExpensesList = useMemo(() => {
    return expenses.filter((exp) => {
      if (expenseTab === 'unused' && exp.usedInPayout) return false;
      if (expenseTab === 'used' && !exp.usedInPayout) return false;
      if (expenseSearch.trim()) {
        const q = expenseSearch.toLowerCase();
        const matchesTitle = (exp.title || '').toLowerCase().includes(q);
        const matchesCat = (exp.category || '').toLowerCase().includes(q);
        const matchesNotes = (exp.notes || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesCat && !matchesNotes) return false;
      }
      return true;
    });
  }, [expenses, expenseTab, expenseSearch]);

  // Handler to open the "Record salary payout" pop-up
  const handleOpenSalaryPayoutModal = () => {
    // Select all available (unused) invoices by default
    const unusedInvs = invoices.filter((i) => !i.usedInPayout);
    setSelectedInvoiceIds(unusedInvs.map((i) => i.id));

    // Select all available (unused) expenses by default
    const unusedExps = expenses.filter((e) => !e.usedInPayout);
    setSelectedExpenseIds(unusedExps.map((e) => e.id));

    // Default partner percentages: Neha 20, Raj 20, Prateek 30, Sidhu 30
    setPartnerPercentages({
      'Neha Sayana': 20,
      'Raj Kumar': 20,
      'Prateek Kaushik': 30,
      'Sandeep Sidhu': 30,
    });

    setPayoutDate(new Date().toISOString().split('T')[0]);
    setPayoutMonth(new Date().toISOString().substring(0, 7));
    setPayoutStatus('paid');
    setPayoutMethod('Bank Transfer');
    setPayoutBatchTitle(
      `Salary Payout - ${new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
    );
    setPayoutNotes('');
    setInvoiceTab('unused');
    setExpenseTab('unused');
    setInvoiceSearch('');
    setExpenseSearch('');
    setInvoiceInrOverrides({});
    setEditingInvoiceId(null);
    setEditingInvoiceInrInput('');
    setEditingPrevInr(null);
    setIsPayoutModalOpen(true);
  };

  const parseInrInput = (raw: string): number | null => {
    const cleaned = raw.replace(/[₹,\s]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Math.round(parsed);
  };

  // Inline invoice INR deposit editing handlers
  const handleStartEditInvoiceInr = (inv: Invoice, e: React.MouseEvent) => {
    e.stopPropagation();
    const currentEffective = getInvoiceEffectiveINR(inv);
    committingInvoiceRef.current = null;
    setEditingPrevInr(currentEffective);
    setEditingInvoiceId(inv.id);
    setEditingInvoiceInrInput(String(currentEffective));
  };

  const handleLiveInvoiceInrChange = (invId: string, rawValue: string) => {
    setEditingInvoiceInrInput(rawValue);
    const parsed = parseInrInput(rawValue);
    if (parsed !== null) {
      setInvoiceInrOverrides((prev) => ({ ...prev, [invId]: parsed }));
    }
  };

  const handleCommitInvoiceInrEdit = async (inv: Invoice, rawValueOverride?: string) => {
    if (committingInvoiceRef.current === inv.id) return;
    committingInvoiceRef.current = inv.id;

    const raw = rawValueOverride ?? editingInvoiceInrInput;
    const parsed = parseInrInput(raw);
    const autoInr = getInvoiceAutoINR(inv);

    if (parsed === null) {
      if (editingPrevInr !== null) {
        setInvoiceInrOverrides((prev) => ({ ...prev, [inv.id]: editingPrevInr }));
      }
      setEditingInvoiceId(null);
      setEditingInvoiceInrInput('');
      setEditingPrevInr(null);
      return;
    }

    setInvoiceInrOverrides((prev) => ({ ...prev, [inv.id]: parsed }));
    setEditingInvoiceId(null);
    setEditingInvoiceInrInput('');
    setEditingPrevInr(null);

    if (onUpdateInvoice) {
      const nextDeposited = parsed !== autoInr ? parsed : null;
      if ((inv.depositedAmountINR ?? null) !== nextDeposited) {
        await onUpdateInvoice(inv.id, { depositedAmountINR: nextDeposited });
      }
    }
  };

  const handleCancelInvoiceInrEdit = (inv: Invoice) => {
    committingInvoiceRef.current = inv.id;
    if (editingPrevInr !== null) {
      setInvoiceInrOverrides((prev) => ({ ...prev, [inv.id]: editingPrevInr }));
    }
    setEditingInvoiceId(null);
    setEditingInvoiceInrInput('');
    setEditingPrevInr(null);
  };

  const handleResetInvoiceInr = async (inv: Invoice, e: React.MouseEvent) => {
    e.stopPropagation();
    const autoInr = getInvoiceAutoINR(inv);
    setInvoiceInrOverrides((prev) => ({ ...prev, [inv.id]: autoInr }));
    if (editingInvoiceId === inv.id) {
      setEditingInvoiceId(null);
      setEditingInvoiceInrInput('');
      setEditingPrevInr(null);
    }
    if (onUpdateInvoice && inv.depositedAmountINR !== undefined && inv.depositedAmountINR !== null) {
      await onUpdateInvoice(inv.id, { depositedAmountINR: null });
    }
  };

  // Toggle invoice mark/unmark as used
  const handleToggleInvoiceUsed = async (invId: string, currentUsed: boolean, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!onUpdateInvoice) return;
    await onUpdateInvoice(invId, {
      usedInPayout: !currentUsed,
      payoutBatchName: !currentUsed ? payoutBatchTitle.trim() || 'Manual Payout' : undefined,
    });
    if (currentUsed) {
      setSelectedInvoiceIds((prev) => prev.filter((id) => id !== invId));
    }
  };

  // Toggle expense mark/unmark as used
  const handleToggleExpenseUsed = async (expId: string, currentUsed: boolean, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!onUpdateExpense) return;
    await onUpdateExpense(expId, {
      usedInPayout: !currentUsed,
      payoutBatchName: !currentUsed ? payoutBatchTitle.trim() || 'Manual Payout' : undefined,
    });
    if (currentUsed) {
      setSelectedExpenseIds((prev) => prev.filter((id) => id !== expId));
    }
  };

  // Submit Salary Payout
  const handleRecordSalaryPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (netProfitPoolINR <= 0) return;
    if (totalPercentages !== 100) return;

    setIsPayoutSubmitting(true);
    try {
      const invCount = selectedInvoiceIds.length;
      const expCount = selectedExpenseIds.length;
      const clientSummaries = selectedInvoicesList.map((i) => i.clientName).join(', ');

      // 1. Create a salary record for each of the 4 partners with their percentage & payout
      for (const partner of partnerPayouts) {
        if (partner.amountINR <= 0) continue;
        await onAddSalary({
          freelancerName: partner.name,
          month: payoutMonth,
          amount: partner.amountINR,
          currency: 'INR',
          paymentDate: payoutDate,
          paymentMethod: payoutMethod,
          status: payoutStatus,
          payoutType: 'profit_share',
          profitSharePercent: partner.percent,
          projectBatchName: payoutBatchTitle.trim(),
          projectCount: invCount,
          notes: `[Profit Share ${partner.percent}%] ${payoutBatchTitle.trim()} • Settled ${invCount} invoices (${
            clientSummaries || 'projects'
          }) after covering ${expCount} company expenses${
            payoutNotes ? ` • ${payoutNotes.trim()}` : ''
          }`,
        });
      }

      // 2. Mark all selected invoices as used (and save any actual INR deposited amount override)
      if (onUpdateInvoice) {
        for (const inv of selectedInvoicesList) {
          const effectiveINR = getInvoiceEffectiveINR(inv);
          const autoINR = getInvoiceAutoINR(inv);
          const hasCustomINR = effectiveINR !== autoINR;
          await onUpdateInvoice(inv.id, {
            usedInPayout: true,
            payoutBatchName: payoutBatchTitle.trim(),
            ...(hasCustomINR
              ? { depositedAmountINR: effectiveINR }
              : inv.depositedAmountINR !== undefined && inv.depositedAmountINR !== null
                ? { depositedAmountINR: null }
                : {}),
          });
        }
      }

      // 3. Mark all selected expenses as used so they are not repeated next time
      if (onUpdateExpense) {
        for (const exp of selectedExpensesList) {
          await onUpdateExpense(exp.id, {
            usedInPayout: true,
            payoutBatchName: payoutBatchTitle.trim(),
          });
        }
      }

      setIsPayoutModalOpen(false);
      setSelectedInvoiceIds([]);
      setSelectedExpenseIds([]);
      setInvoiceInrOverrides({});
      setEditingInvoiceId(null);
      setSelectedPayoutType('profit_share');
    } catch (err) {
      console.error('Error recording salary payout:', err);
    } finally {
      setIsPayoutSubmitting(false);
    }
  };

  // Handler for editing single existing salary record
  const handleOpenEdit = (sal: SalaryPayment) => {
    setEditingSalary(sal);
    setEditEmployeeName(sal.freelancerName);
    setEditMonth(sal.month);
    setEditAmount(sal.amount.toString());
    setEditDate(sal.paymentDate);
    setEditStatus(sal.status);
    setEditNotes(sal.notes || '');
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSalary) return;
    const finalAmount = parseFloat(editAmount);
    if (isNaN(finalAmount) || finalAmount <= 0) return;

    setIsEditSubmitting(true);
    try {
      await onUpdateSalary(editingSalary.id, {
        freelancerName: editEmployeeName,
        month: editMonth,
        amount: finalAmount,
        paymentDate: editDate,
        status: editStatus,
        notes: editNotes.trim(),
      });
      setIsEditModalOpen(false);
      setEditingSalary(null);
    } catch (err) {
      console.error('Error updating salary:', err);
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const selectedMonthData = selectedMonthTab !== 'ALL' ? monthlyStats[selectedMonthTab] : null;

  return (
    <div className="space-y-6">
      {/* Header with ONLY ONE primary button: "Record salary payout" */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 tracking-tight">Salaries & Profit Share</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Distribute studio profits across partners after project completion and track payouts. All amounts in INR (₹).
          </p>
        </div>
        <div>
          <button
            type="button"
            id="record-salary-payout-btn"
            onClick={handleOpenSalaryPayoutModal}
            className="flex items-center space-x-2 px-4 py-2.5 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-all shadow-sm"
          >
            <Coins className="w-4 h-4 text-purple-300" />
            <span>Record salary payout</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Total Distributed to Date
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-stone-900">
            {formatINR(overallStats.paidTotal)}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            Total payouts settled to partners
          </div>
        </div>

        <div className="p-4 bg-white border border-purple-200/80 rounded-xl shadow-2xs bg-purple-50/20">
          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-700 flex items-center justify-between">
            <span>Project Profits Distributed</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-100 text-purple-800 font-bold">
              Profit Share
            </span>
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-purple-950">
            {formatINR(overallStats.paidProfitShares)}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            From completed project cycles
          </div>
        </div>

        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Monthly Retainers Paid
          </div>
          <div className="mt-1 text-xl font-bold font-mono text-stone-900">
            {formatINR(overallStats.paidRetainers)}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            Fixed monthly team retainers
          </div>
        </div>
      </div>

      {/* Partner Quick Payout Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {FREELANCERS.map((name) => {
          const stats = employeeTotals[name] || {
            count: 0,
            totalINR: 0,
            retainerINR: 0,
            profitShareINR: 0,
            profitPercent: PARTNER_PROFIT_SPLIT[name] || 25,
          };
          const isSelected = selectedFreelancer === name;

          return (
            <button
              key={name}
              type="button"
              id={`employee-filter-card-${name.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => setSelectedFreelancer(isSelected ? 'ALL' : name)}
              className={`p-4 bg-white border rounded-xl text-left transition-all shadow-2xs hover:border-purple-400 ${
                isSelected ? 'border-purple-600 ring-2 ring-purple-600/10' : 'border-stone-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-8 h-8 rounded-full bg-stone-100 text-stone-800 font-bold text-xs flex items-center justify-center font-mono">
                  {name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')}
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                  {stats.profitPercent}% Agreed Share
                </span>
              </div>
              <div className="mt-3">
                <div className="font-bold text-stone-900 text-sm">{name}</div>
                <div className="text-[11px] text-stone-400">
                  {stats.count} total payout{stats.count === 1 ? '' : 's'}
                </div>
              </div>
              <div className="mt-2 text-base font-bold font-mono text-stone-900">
                {formatINR(stats.totalINR)}
              </div>
              <div className="mt-2 pt-2 border-t border-stone-100 flex justify-between items-center text-[10px] text-stone-500 font-mono">
                <span>Profit: {formatINR(stats.profitShareINR)}</span>
                <span>Retainer: {formatINR(stats.retainerINR)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Month Navigation Tabs Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xs p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-stone-100 pb-3">
          <div className="flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-stone-600" />
            <span className="text-xs font-bold text-stone-900 uppercase tracking-wider">
              Monthly Salary Tabs
            </span>
          </div>

          {/* View Mode Toggle: Records Table vs Every Month Matrix */}
          <div className="flex items-center space-x-1 bg-stone-100 p-1 rounded-lg border border-stone-200 self-start sm:self-auto">
            <button
              type="button"
              id="view-mode-records-btn"
              onClick={() => setViewMode('records')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                viewMode === 'records'
                  ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              Table View
            </button>
            <button
              type="button"
              id="view-mode-matrix-btn"
              onClick={() => setViewMode('matrix')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all flex items-center space-x-1 ${
                viewMode === 'matrix'
                  ? 'bg-white text-stone-900 shadow-2xs font-semibold'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Every Month Matrix</span>
            </button>
          </div>
        </div>

        {/* Scrollable Month Tabs */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            type="button"
            id="month-tab-all"
            onClick={() => setSelectedMonthTab('ALL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 flex items-center space-x-2 ${
              selectedMonthTab === 'ALL'
                ? 'bg-stone-900 text-white shadow-xs font-semibold'
                : 'bg-stone-50 text-stone-600 hover:bg-stone-100 hover:text-stone-900 border border-stone-200'
            }`}
          >
            <span>All Months</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                selectedMonthTab === 'ALL'
                  ? 'bg-stone-800 text-stone-300'
                  : 'bg-stone-200 text-stone-700'
              }`}
            >
              {formatINR(overallStats.paidTotal)}
            </span>
          </button>

          {distinctMonths.map((m) => {
            const stats = monthlyStats[m];
            const isTabActive = selectedMonthTab === m;
            const amountToShow = stats ? stats.paidAmountINR : 0;
            const paidCount = stats ? stats.paidCount : 0;

            return (
              <button
                key={m}
                type="button"
                id={`month-tab-${m}`}
                onClick={() => {
                  setSelectedMonthTab(m);
                  if (viewMode === 'matrix') setViewMode('records');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 flex items-center space-x-2 ${
                  isTabActive
                    ? 'bg-stone-900 text-white shadow-xs font-semibold ring-2 ring-stone-900/20'
                    : 'bg-stone-50 text-stone-600 hover:bg-stone-100 hover:text-stone-900 border border-stone-200'
                }`}
              >
                <span>{formatMonthShort(m)}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    isTabActive
                      ? 'bg-stone-800 text-emerald-300 font-bold'
                      : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {formatINR(amountToShow)}
                </span>
                {paidCount > 0 && (
                  <span
                    className={`text-[10px] ${
                      isTabActive ? 'text-stone-300' : 'text-stone-400'
                    }`}
                  >
                    ({paidCount} paid)
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Month Summary Card */}
        {selectedMonthTab !== 'ALL' && selectedMonthData && (
          <div className="mt-2 p-3.5 bg-stone-50 border border-stone-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-stone-900 text-sm">
                  {formatMonthLong(selectedMonthTab)} Salary Summary
                </span>
                <span className="text-[11px] font-mono text-stone-500">
                  ({selectedMonthTab})
                </span>
              </div>
              <div className="text-xs text-stone-500 mt-0.5">
                {selectedMonthData.paidCount} of {selectedMonthData.totalCount} employees paid
                {selectedMonthData.scheduledCount > 0 && (
                  <span className="text-amber-700 font-medium ml-1.5">
                    • {selectedMonthData.scheduledCount} scheduled
                  </span>
                )}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10px] uppercase font-semibold text-stone-400">
                Month Total
              </div>
              <div className="text-base font-bold font-mono text-stone-900">
                {formatINR(selectedMonthData.totalAmountINR)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* VIEW 1: Every Month Matrix */}
      {viewMode === 'matrix' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">
              Month-by-Month Salary Breakdown
            </h3>
            <span className="text-xs text-stone-500">
              Showing all {distinctMonths.length} recorded payroll months
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {distinctMonths.map((m) => {
              const data = monthlyStats[m];
              if (!data) return null;

              return (
                <div
                  key={m}
                  className="p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs hover:border-stone-400 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-stone-100">
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center font-bold text-xs font-mono">
                        {m.substring(5, 7)}
                      </div>
                      <div>
                        <div className="font-bold text-stone-900 text-base">
                          {formatMonthLong(m)}
                        </div>
                        <div className="text-xs text-stone-500">
                          Period: {m} • {data.paidCount} of {data.totalCount} employees paid
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3">
                      <div className="text-right">
                        <div className="text-[11px] text-stone-400 uppercase font-semibold">
                          Total Payout
                        </div>
                        <div className="text-lg font-bold font-mono text-stone-900">
                          {formatINR(data.totalAmountINR)}
                        </div>
                      </div>
                      <button
                        type="button"
                        id={`view-month-records-${m}`}
                        onClick={() => {
                          setSelectedMonthTab(m);
                          setViewMode('records');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors flex items-center space-x-1"
                      >
                        <span>View Table</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Employees payout chips for this month */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                    {FREELANCERS.map((emp) => {
                      const empRecord = data.employees[emp];
                      const isPaid = empRecord?.status === 'paid';
                      const hasRecord = !!empRecord;

                      return (
                        <div
                          key={emp}
                          className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            hasRecord
                              ? isPaid
                                ? 'bg-emerald-50/40 border-emerald-200/80'
                                : 'bg-amber-50/50 border-amber-200'
                              : 'bg-stone-50/60 border-stone-200/60 opacity-60'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-stone-900 truncate max-w-[130px]">
                              {emp}
                            </div>
                            <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                              {hasRecord ? formatINR(empRecord.amount) : 'Not recorded'}
                            </div>
                          </div>
                          <div>
                            {hasRecord ? (
                              isPaid ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-100 text-emerald-800">
                                  Paid
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800">
                                  Scheduled
                                </span>
                              )
                            ) : (
                              <span className="text-[10px] text-stone-400">None</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* VIEW 2: Table View */
        <div className="space-y-3.5">
          {/* Filter and Search Bar */}
          <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-2xs flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                id="search-salaries-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by employee name, notes..."
                className="w-full pl-9 pr-3 py-1.5 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div className="flex items-center space-x-2">
              {/* Employee Filter */}
              <div className="flex items-center space-x-1.5 bg-stone-50 border border-stone-200 px-2.5 py-1.5 rounded-lg">
                <Users className="w-3.5 h-3.5 text-stone-400" />
                <select
                  id="filter-freelancer-select"
                  value={selectedFreelancer}
                  onChange={(e) => setSelectedFreelancer(e.target.value)}
                  className="text-xs text-stone-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Employees</option>
                  {FREELANCERS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center space-x-1.5 bg-stone-50 border border-stone-200 px-2.5 py-1.5 rounded-lg">
                <Filter className="w-3.5 h-3.5 text-stone-400" />
                <select
                  id="filter-salary-status-select"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="text-xs text-stone-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="scheduled">Scheduled</option>
                </select>
              </div>

              {/* Payout Type Filter */}
              <div className="flex items-center space-x-1.5 bg-stone-50 border border-stone-200 px-2.5 py-1.5 rounded-lg">
                <PieChart className="w-3.5 h-3.5 text-stone-400" />
                <select
                  id="filter-payout-type-select"
                  value={selectedPayoutType}
                  onChange={(e) => setSelectedPayoutType(e.target.value as any)}
                  className="text-xs text-stone-700 bg-transparent focus:outline-none cursor-pointer font-medium"
                >
                  <option value="ALL">All Payout Types</option>
                  <option value="profit_share">Project Profit Share</option>
                  <option value="retainer">Monthly Retainer</option>
                </select>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50/70 text-stone-500 font-medium">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Month</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4">Payment Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredSalaries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-stone-400">
                        No salary records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredSalaries.map((sal) => {
                      const isProfitShare = sal.payoutType === 'profit_share';
                      return (
                        <tr key={sal.id} className="hover:bg-stone-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-stone-900">
                              {sal.freelancerName}
                            </div>
                            {sal.projectBatchName && (
                              <div className="text-[10px] text-purple-700 font-medium flex items-center space-x-1 mt-0.5">
                                <Briefcase className="w-3 h-3 text-purple-500 shrink-0" />
                                <span className="truncate max-w-xs">{sal.projectBatchName}</span>
                              </div>
                            )}
                            {sal.notes && !sal.projectBatchName && (
                              <div className="text-[10px] text-stone-400 truncate max-w-xs">
                                {sal.notes}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {isProfitShare ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                <PieChart className="w-3 h-3 text-purple-600" />
                                <span>Profit Share {sal.profitSharePercent ? `(${sal.profitSharePercent}%)` : ''}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-600 border border-stone-200">
                                <span>Retainer</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 font-mono font-medium text-stone-600 whitespace-nowrap">
                            {sal.month}
                          </td>

                          <td className="py-3 px-4 text-right font-mono font-bold text-stone-900 whitespace-nowrap">
                            {formatINR(sal.amount)}
                          </td>

                          <td className="py-3 px-4 font-mono text-stone-600 whitespace-nowrap">
                            {sal.paymentDate}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {sal.status === 'paid' ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Paid</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                <span>Scheduled</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center space-x-1">
                              <button
                                type="button"
                                id={`edit-salary-${sal.id}`}
                                onClick={() => handleOpenEdit(sal)}
                                className="p-1 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded transition-colors"
                                title="Edit salary record"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                id={`delete-salary-${sal.id}`}
                                onClick={() => setSalaryToDelete(sal)}
                                className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                                title="Delete salary record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* POP-UP WINDOW: RECORD SALARY PAYOUT                            */}
      {/* ============================================================== */}
      {isPayoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/60 backdrop-blur-xs overflow-y-auto"
          onClick={() => setIsPayoutModalOpen(false)}
        >
          <div
            id="salary-payout-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-6"
          >
            {/* Modal Header */}
            <div className="px-6 py-5 bg-gradient-to-r from-stone-900 via-stone-850 to-purple-950 text-white flex items-center justify-between border-b border-stone-800">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
                  <Coins className="w-5 h-5 text-purple-300" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base tracking-tight flex items-center space-x-2">
                    <span>Record Salary Payout</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30 font-mono">
                      Profit Distribution
                    </span>
                  </h3>
                  <p className="text-xs text-stone-300/80 mt-0.5">
                    Select invoices, deduct company expenses first, and allocate net profit among all 4 partners.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <div className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-white/10 text-stone-200 text-xs font-mono">
                  1 USD = ₹{usdToInrRate.toFixed(2)}
                </div>
                <button
                  type="button"
                  id="close-payout-modal-btn"
                  onClick={() => setIsPayoutModalOpen(false)}
                  className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleRecordSalaryPayout} className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              
              {/* -------------------------------------------------------- */}
              {/* STEP 1: SELECT CLIENT INVOICES (Estimates & Invoices)    */}
              {/* -------------------------------------------------------- */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Receipt className="w-4 h-4 text-purple-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-800">
                      1. Select Invoices to Pay Out ({selectedInvoiceIds.length} Selected)
                    </span>
                  </div>

                  {/* Tabs: Unused vs All vs Used */}
                  <div className="flex items-center space-x-1 bg-white p-1 rounded-lg border border-stone-200 text-xs">
                    <button
                      type="button"
                      onClick={() => setInvoiceTab('unused')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        invoiceTab === 'unused'
                          ? 'bg-purple-100 text-purple-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Available Unused ({invoices.filter((i) => !i.usedInPayout).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceTab('all')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        invoiceTab === 'all'
                          ? 'bg-purple-100 text-purple-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      All ({invoices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceTab('used')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        invoiceTab === 'used'
                          ? 'bg-purple-100 text-purple-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Already Used ({invoices.filter((i) => i.usedInPayout).length})
                    </button>
                  </div>
                </div>

                {/* Search & Bulk Select */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      placeholder="Search invoices by client, project, or invoice #..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                    />
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = modalInvoicesList.map((i) => i.id);
                        setSelectedInvoiceIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                      }}
                      className="px-2 py-1 text-[11px] font-semibold text-purple-700 bg-white border border-purple-200 rounded-md hover:bg-purple-50"
                    >
                      Select All Visible
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedInvoiceIds([])}
                      className="px-2 py-1 text-[11px] text-stone-600 hover:text-stone-900 bg-white border border-stone-200 rounded-md"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Invoices List */}
                {modalInvoicesList.length === 0 ? (
                  <div className="p-6 bg-white rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    {invoiceTab === 'unused'
                      ? 'No unused invoices found. Switch tab to "All" or unmark previously used invoices below.'
                      : 'No invoices match your search.'}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100 bg-white">
                    {modalInvoicesList.map((inv) => {
                      const isChecked = selectedInvoiceIds.includes(inv.id);
                      const autoInr = getInvoiceAutoINR(inv);
                      const effectiveInr = getInvoiceEffectiveINR(inv);
                      const isOverridden = effectiveInr !== autoInr;
                      const isEditingThis = editingInvoiceId === inv.id;

                      return (
                        <div
                          key={inv.id}
                          onClick={() => {
                            setSelectedInvoiceIds((prev) =>
                              isChecked ? prev.filter((id) => id !== inv.id) : [...prev, inv.id]
                            );
                          }}
                          className={`p-3 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                            isChecked ? 'bg-purple-50/60' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="text-purple-700 shrink-0">
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-purple-700" />
                              ) : (
                                <Square className="w-4 h-4 text-stone-300" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center space-x-2 flex-wrap">
                                <span className="font-semibold text-stone-900">{inv.clientName}</span>
                                <span className="font-mono text-[11px] text-stone-500">#{inv.invoiceNumber}</span>
                                {inv.status === 'paid' ? (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Paid
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    Unpaid
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                                {inv.projectTitle} • Issue: {inv.issueDate}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center space-x-3 text-right shrink-0">
                            <div>
                              <div className="font-mono font-bold text-stone-900 tabular-nums">
                                ${inv.amount.toLocaleString()} USD
                              </div>

                              {isEditingThis ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center justify-end gap-1 mt-1"
                                >
                                  <span className="text-[11px] font-mono text-stone-500">₹</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    id={`edit-invoice-inr-input-${inv.id}`}
                                    autoFocus
                                    onFocus={(e) => e.currentTarget.select()}
                                    aria-label={`Actual INR deposited for ${inv.invoiceNumber}`}
                                    value={editingInvoiceInrInput}
                                    onChange={(e) => handleLiveInvoiceInrChange(inv.id, e.target.value)}
                                    onBlur={(e) => handleCommitInvoiceInrEdit(inv, e.currentTarget.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.code === 'NumpadEnter') {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleCommitInvoiceInrEdit(inv, e.currentTarget.value);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleCancelInvoiceInrEdit(inv);
                                      }
                                    }}
                                    className="w-28 px-2 py-0.5 text-xs font-mono font-bold text-right text-stone-900 bg-white border border-purple-400 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    id={`save-invoice-inr-btn-${inv.id}`}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCommitInvoiceInrEdit(inv);
                                    }}
                                    title="Save INR amount"
                                    className="p-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCancelInvoiceInrEdit(inv);
                                    }}
                                    title="Cancel edit"
                                    className="p-1 text-stone-500 hover:text-stone-800 hover:bg-stone-100 rounded-md"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1 mt-0.5">
                                  <button
                                    type="button"
                                    id={`edit-invoice-inr-btn-${inv.id}`}
                                    onClick={(e) => handleStartEditInvoiceInr(inv, e)}
                                    title="Click to edit actual INR deposited"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-purple-50 transition-colors group"
                                  >
                                    <span
                                      className={`text-[11px] font-mono tabular-nums ${
                                        isOverridden
                                          ? 'font-bold text-purple-700'
                                          : 'text-stone-500 group-hover:text-purple-700'
                                      }`}
                                    >
                                      {formatINR(effectiveInr)}
                                    </span>
                                    {isOverridden && (
                                      <span className="text-[10px] font-semibold text-purple-700 bg-purple-100 px-1 py-0.2 rounded">
                                        Actual
                                      </span>
                                    )}
                                    <Edit2 className="w-3 h-3 text-stone-400 group-hover:text-purple-700" />
                                  </button>
                                  {isOverridden && (
                                    <button
                                      type="button"
                                      id={`reset-invoice-inr-btn-${inv.id}`}
                                      onClick={(e) => handleResetInvoiceInr(inv, e)}
                                      title={`Reset to auto-converted INR (${formatINR(autoInr)})`}
                                      className="p-1 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded transition-colors"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Marked as Used badge & Option to Unmark */}
                            {inv.usedInPayout ? (
                              <button
                                type="button"
                                title="Click to unmark as used so it can be reused"
                                onClick={(e) => handleToggleInvoiceUsed(inv.id, true, e)}
                                className="px-2 py-1 text-[10px] font-semibold text-purple-800 bg-purple-100 hover:bg-purple-200 border border-purple-300 rounded-md flex items-center space-x-1 shrink-0"
                              >
                                <RotateCcw className="w-3 h-3 text-purple-600" />
                                <span>Unmark</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Manually mark as used"
                                onClick={(e) => handleToggleInvoiceUsed(inv.id, false, e)}
                                className="px-1.5 py-1 text-[10px] text-stone-400 hover:text-stone-700 rounded-md shrink-0"
                              >
                                Mark Used
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Subtotal Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs font-semibold px-2 pt-1 text-stone-700">
                  <span>Selected Invoices Gross Revenue:</span>
                  <span className="font-mono text-stone-900 tabular-nums">
                    ${selectedInvoicesGrossUSD.toLocaleString()} USD (
                    <span className="text-purple-700">{formatINR(selectedInvoicesGrossINR)}</span>)
                  </span>
                </div>
              </div>

              {/* -------------------------------------------------------- */}
              {/* STEP 2: SELECT COMPANY EXPENSES (Cover Expenditure First)*/}
              {/* -------------------------------------------------------- */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <Building2 className="w-4 h-4 text-amber-600" />
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-800">
                        2. Cover Company Expenditure First ({selectedExpenseIds.length} Selected)
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Selected company expenses are covered from revenue before calculating profit sharing.
                    </p>
                  </div>

                  {/* Tabs: Unused vs All vs Used */}
                  <div className="flex items-center space-x-1 bg-white p-1 rounded-lg border border-stone-200 text-xs">
                    <button
                      type="button"
                      onClick={() => setExpenseTab('unused')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        expenseTab === 'unused'
                          ? 'bg-amber-100 text-amber-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Available Expenses ({expenses.filter((e) => !e.usedInPayout).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpenseTab('all')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        expenseTab === 'all'
                          ? 'bg-amber-100 text-amber-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      All ({expenses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpenseTab('used')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                        expenseTab === 'used'
                          ? 'bg-amber-100 text-amber-900 font-semibold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Already Covered ({expenses.filter((e) => e.usedInPayout).length})
                    </button>
                  </div>
                </div>

                {/* Search & Bulk Select */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={expenseSearch}
                      onChange={(e) => setExpenseSearch(e.target.value)}
                      placeholder="Search expenses by title, category, or notes..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                    />
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = modalExpensesList.map((e) => e.id);
                        setSelectedExpenseIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                      }}
                      className="px-2 py-1 text-[11px] font-semibold text-amber-800 bg-white border border-amber-200 rounded-md hover:bg-amber-50"
                    >
                      Select All Visible
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedExpenseIds([])}
                      className="px-2 py-1 text-[11px] text-stone-600 hover:text-stone-900 bg-white border border-stone-200 rounded-md"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {/* Expenses List */}
                {modalExpensesList.length === 0 ? (
                  <div className="p-6 bg-white rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    {expenseTab === 'unused'
                      ? 'No unused expenses found. Switch tab to "All" or unmark previously covered expenses below.'
                      : 'No expenses match your search.'}
                  </div>
                ) : (
                  <div className="max-h-52 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100 bg-white">
                    {modalExpensesList.map((exp) => {
                      const isChecked = selectedExpenseIds.includes(exp.id);
                      const units = exp.units && exp.units > 0 ? exp.units : 1;
                      const totalRaw = exp.amount * units;
                      const inrAmount = exp.currency === 'USD' ? Math.round(totalRaw * usdToInrRate) : totalRaw;

                      return (
                        <div
                          key={exp.id}
                          onClick={() => {
                            setSelectedExpenseIds((prev) =>
                              isChecked ? prev.filter((id) => id !== exp.id) : [...prev, exp.id]
                            );
                          }}
                          className={`p-3 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                            isChecked ? 'bg-amber-50/60' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center space-x-3">
                            <div className="text-amber-700">
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-amber-700" />
                              ) : (
                                <Square className="w-4 h-4 text-stone-300" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-semibold text-stone-900">{exp.title}</span>
                                <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-stone-100 text-stone-700">
                                  {exp.category}
                                </span>
                              </div>
                              <div className="text-[11px] text-stone-500 mt-0.5">
                                Date: {exp.date} • Method: {exp.paymentMethod}
                                {units > 1 && ` • ${units} units`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center space-x-3 text-right">
                            <div>
                              <div className="font-mono font-bold text-stone-900">
                                {formatINR(inrAmount)}
                              </div>
                              {exp.currency === 'USD' && (
                                <div className="text-[10px] font-mono text-stone-500">
                                  ${totalRaw.toLocaleString()} USD
                                </div>
                              )}
                            </div>

                            {/* Marked as Covered badge & Option to Unmark */}
                            {exp.usedInPayout ? (
                              <button
                                type="button"
                                title="Click to unmark as used so it can be reused"
                                onClick={(e) => handleToggleExpenseUsed(exp.id, true, e)}
                                className="px-2 py-1 text-[10px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md flex items-center space-x-1 shrink-0"
                              >
                                <RotateCcw className="w-3 h-3 text-amber-700" />
                                <span>Unmark</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Manually mark as used"
                                onClick={(e) => handleToggleExpenseUsed(exp.id, false, e)}
                                className="px-1.5 py-1 text-[10px] text-stone-400 hover:text-stone-700 rounded-md shrink-0"
                              >
                                Mark Used
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Subtotal Bar */}
                <div className="flex items-center justify-between text-xs font-semibold px-2 pt-1 text-stone-700">
                  <span>Selected Company Expenditure to Cover:</span>
                  <span className="font-mono text-amber-900 font-bold">
                    {formatINR(selectedExpensesTotalINR)}
                  </span>
                </div>
              </div>

              {/* -------------------------------------------------------- */}
              {/* STEP 3: FINANCIAL BREAKDOWN (Net Distributable Profit)   */}
              {/* -------------------------------------------------------- */}
              <div className="p-4 bg-gradient-to-r from-purple-900 via-indigo-900 to-stone-900 text-white rounded-2xl shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-purple-200 flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                      <span>Net Distributable Profit Calculation</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-stone-200">
                      <span>
                        Gross Inflow: <strong className="font-mono text-white">{formatINR(selectedInvoicesGrossINR)}</strong>
                      </span>
                      <span>—</span>
                      <span>
                        Expenditure: <strong className="font-mono text-amber-300">-{formatINR(selectedExpensesTotalINR)}</strong>
                      </span>
                      <span>=</span>
                      <span className="text-sm font-bold font-mono text-emerald-300">
                        Net Profit: {formatINR(netProfitPoolINR)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right sm:border-l sm:border-white/20 sm:pl-4">
                    <div className="text-[10px] text-purple-200 uppercase font-semibold">
                      Total Distributable Profit Pool
                    </div>
                    <div className="text-2xl font-bold font-mono text-white">
                      {formatINR(netProfitPoolINR)}
                    </div>
                    <div className="text-[11px] font-mono text-stone-300 mt-0.5">
                      ~ ${usdToInrRate > 0 ? Math.round(netProfitPoolINR / usdToInrRate).toLocaleString() : 0} USD
                    </div>
                  </div>
                </div>

                {selectedInvoicesGrossINR <= selectedExpensesTotalINR && (
                  <div className="mt-3 p-2.5 bg-rose-500/20 border border-rose-400/40 rounded-xl flex items-center space-x-2 text-xs text-rose-200">
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>
                      Company expenses exceed or equal invoice revenue. Select more invoices or reduce deducted expenses to produce distributable profit.
                    </span>
                  </div>
                )}
              </div>

              {/* -------------------------------------------------------- */}
              {/* STEP 4: CHOOSE PERCENTAGES FOR ALL 4 PEOPLE              */}
              {/* -------------------------------------------------------- */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center space-x-1.5">
                      <Percent className="w-3.5 h-3.5 text-purple-600" />
                      <span>3. Choose Percentages for All 4 People</span>
                    </label>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Adjust partner split percentages. Payout amounts calculate live from the net profit pool.
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPartnerPercentages({
                          'Neha Sayana': 20,
                          'Raj Kumar': 20,
                          'Prateek Kaushik': 30,
                          'Sandeep Sidhu': 30,
                        })
                      }
                      className="px-2 py-1 text-[11px] font-medium text-purple-700 bg-white border border-purple-200 rounded-md hover:bg-purple-50"
                    >
                      Reset 20/20/30/30
                    </button>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        totalPercentages === 100
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}
                    >
                      Total Split: {totalPercentages}% {totalPercentages === 100 ? '✓' : '(Must = 100%)'}
                    </span>
                  </div>
                </div>

                {/* 4 Partner Percentage Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  {partnerPayouts.map((partner) => (
                    <div
                      key={partner.name}
                      className="p-3.5 bg-white border border-stone-200 rounded-xl shadow-2xs space-y-2 hover:border-purple-300 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-stone-900">{partner.name}</span>
                        <div className="w-6 h-6 rounded-full bg-purple-50 text-purple-700 font-bold text-[10px] flex items-center justify-center font-mono">
                          {partner.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')}
                        </div>
                      </div>

                      {/* Percentage input */}
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                          Share Percentage
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            required
                            value={partner.percent}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
                              setPartnerPercentages((prev) => ({
                                ...prev,
                                [partner.name]: val,
                              }));
                            }}
                            className="w-full pr-7 pl-2.5 py-1.5 text-xs font-mono font-bold text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                          />
                          <span className="absolute right-2.5 top-1.5 text-xs font-bold text-stone-400">%</span>
                        </div>
                      </div>

                      {/* Calculated Payout Amount */}
                      <div className="pt-1 border-t border-stone-100">
                        <div className="text-[10px] text-stone-400 uppercase font-semibold">
                          Calculated Payout
                        </div>
                        <div className="text-base font-bold font-mono text-stone-900">
                          {formatINR(partner.amountINR)}
                        </div>
                        <div className="text-[10px] font-mono text-stone-400">
                          ~ ${partner.amountUSD.toLocaleString()} USD
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* -------------------------------------------------------- */}
              {/* STEP 5: PAYOUT SETTLEMENT DETAILS                        */}
              {/* -------------------------------------------------------- */}
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-stone-800">
                  4. Payout Record Details
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Batch Label / Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={payoutBatchTitle}
                      onChange={(e) => setPayoutBatchTitle(e.target.value)}
                      placeholder="e.g. Salary Payout - Oct 2026"
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Payout Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={payoutDate}
                      onChange={(e) => setPayoutDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Ledger Period (Month) *
                    </label>
                    <input
                      type="month"
                      required
                      value={payoutMonth}
                      onChange={(e) => setPayoutMonth(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono text-stone-900 bg-white border border-stone-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Payment Status *
                    </label>
                    <select
                      value={payoutStatus}
                      onChange={(e) => setPayoutStatus(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg cursor-pointer"
                    >
                      <option value="paid">Paid (Settled)</option>
                      <option value="scheduled">Scheduled / Pending</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Payment Method *
                    </label>
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg cursor-pointer"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="PayPal">PayPal</option>
                      <option value="Stripe / Wise">Stripe / Wise</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Notes (Optional audit log / bank reference)
                  </label>
                  <input
                    type="text"
                    value={payoutNotes}
                    onChange={(e) => setPayoutNotes(e.target.value)}
                    placeholder="e.g. Wire transfer confirmation, milestone reference..."
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  id="cancel-payout-modal-btn"
                  onClick={() => setIsPayoutModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="submit-record-salary-payout-btn"
                  disabled={isPayoutSubmitting || netProfitPoolINR <= 0 || totalPercentages !== 100}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center space-x-2 shadow-sm"
                >
                  <Coins className="w-4 h-4 text-purple-300" />
                  <span>
                    {isPayoutSubmitting
                      ? 'Recording Payouts...'
                      : `Record salary payout (${formatINR(netProfitPoolINR)})`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Record Edit Modal */}
      {isEditModalOpen && editingSalary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            id="edit-salary-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
              <h3 className="font-semibold text-stone-900 text-sm">Edit Salary Record</h3>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Employee</label>
                <input
                  type="text"
                  disabled
                  value={editEmployeeName}
                  className="w-full px-3 py-2 text-xs bg-stone-100 text-stone-700 rounded-lg border border-stone-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Month (YYYY-MM)</label>
                  <input
                    type="month"
                    required
                    value={editMonth}
                    onChange={(e) => setEditMonth(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Amount (₹ INR)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Status</label>
                <div className="flex space-x-3">
                  <label className="flex items-center space-x-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="radio"
                      name="edit-status"
                      value="paid"
                      checked={editStatus === 'paid'}
                      onChange={() => setEditStatus('paid')}
                      className="accent-stone-900"
                    />
                    <span>Paid</span>
                  </label>
                  <label className="flex items-center space-x-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="radio"
                      name="edit-status"
                      value="scheduled"
                      checked={editStatus === 'scheduled'}
                      onChange={() => setEditStatus('scheduled')}
                      className="accent-stone-900"
                    />
                    <span>Scheduled</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isEditSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 disabled:opacity-50"
                >
                  {isEditSubmitting ? 'Saving...' : 'Update Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!salaryToDelete}
        title="Delete Salary Record"
        message="Are you sure you want to delete this salary record? This action cannot be undone."
        itemName={
          salaryToDelete
            ? `${salaryToDelete.freelancerName} - ${formatINR(salaryToDelete.amount)} (${salaryToDelete.month})`
            : undefined
        }
        isDeleting={isDeleting}
        onConfirm={async () => {
          if (!salaryToDelete) return;
          setIsDeleting(true);
          try {
            await onDeleteSalary(salaryToDelete.id);
            setSalaryToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
        onCancel={() => setSalaryToDelete(null)}
      />
    </div>
  );
};
