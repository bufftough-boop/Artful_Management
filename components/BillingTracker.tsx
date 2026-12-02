'use client';

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Filter,
  Trash2,
  Edit2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  Briefcase,
  X,
} from 'lucide-react';
import { Invoice, InvoiceStatus, Currency } from '@/lib/types';
import { formatCurrency, convertCurrency } from '@/lib/currency';
import { getInvoiceDepositedINR } from '@/lib/calculations';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';

interface BillingTrackerProps {
  invoices: Invoice[];
  displayCurrency: Currency;
  usdToInrRate: number;
  onAddInvoice: (
    invoice: Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateInvoice: (id: string, updates: Partial<Invoice>) => Promise<void>;
  onMarkInvoiceAsPaid: (
    id: string,
    paidDate: string,
    depositedAmountINR?: number | null
  ) => Promise<void>;
  onMarkInvoiceAsUnpaid: (id: string) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
}

export const BillingTracker: React.FC<BillingTrackerProps> = ({
  invoices,
  displayCurrency: _displayCurrency,
  usdToInrRate,
  onAddInvoice,
  onUpdateInvoice,
  onMarkInvoiceAsPaid,
  onMarkInvoiceAsUnpaid,
  onDeleteInvoice,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  // Mark as paid popup modal state
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [paidDateInput, setPaidDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [paidAmountInrInput, setPaidAmountInrInput] = useState('');

  // Delete confirmation modal state
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form State (All client bills strictly in USD $; bank deposits recorded in INR ₹)
  const [clientName, setClientName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<InvoiceStatus>('unpaid');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [paidDate, setPaidDate] = useState('');
  const [depositedAmountInrInput, setDepositedAmountInrInput] = useState('');
  const [expectedPaymentDate, setExpectedPaymentDate] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const parseInrInput = (raw: string): number | null => {
    const cleaned = raw.replace(/[₹,\s]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Number(parsed.toFixed(2));
  };

  // Summary metrics separating Incoming USD vs Processed/Deposited INR
  const billingSummary = useMemo(() => {
    let incomingPendingUSD = 0;
    let incomingPendingCount = 0;
    let settledUSD = 0;
    let depositedINR = 0;
    let paidCount = 0;
    let actualDepositCount = 0;

    invoices.forEach((inv) => {
      if (inv.status === 'paid') {
        settledUSD += inv.amount || 0;
        const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
        depositedINR += amountINR;
        if (isActual) actualDepositCount++;
        paidCount++;
      } else {
        incomingPendingUSD += inv.amount || 0;
        incomingPendingCount++;
      }
    });

    return {
      incomingPendingUSD,
      incomingPendingCount,
      settledUSD,
      depositedINR,
      paidCount,
      actualDepositCount,
    };
  }, [invoices, usdToInrRate]);

  // Filtered invoices (filtered by status)
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchesStatus =
        selectedStatus === 'ALL' || inv.status === selectedStatus;
      return matchesStatus;
    });
  }, [invoices, selectedStatus]);

  const handleOpenAdd = () => {
    const nextNum = `INV-2026-${String(invoices.length + 1).padStart(3, '0')}`;
    const today = new Date();
    const defaultDue = new Date();
    defaultDue.setDate(today.getDate() + 15);

    setEditingInvoice(null);
    setClientName('');
    setProjectTitle('');
    setInvoiceNumber(nextNum);
    setAmount('');
    setStatus('unpaid');
    setIssueDate(today.toISOString().split('T')[0]);
    setDueDate(defaultDue.toISOString().split('T')[0]);
    setPaidDate('');
    setDepositedAmountInrInput('');
    setExpectedPaymentDate(defaultDue.toISOString().split('T')[0]);
    setNotes('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (inv: Invoice) => {
    setEditingInvoice(inv);
    setClientName(inv.clientName);
    setProjectTitle(inv.projectTitle);
    setInvoiceNumber(inv.invoiceNumber);
    setAmount(inv.amount.toString());
    setStatus(inv.status);
    setIssueDate(inv.issueDate);
    setDueDate(inv.dueDate);
    setPaidDate(inv.paidDate || '');
    setDepositedAmountInrInput(
      typeof inv.depositedAmountINR === 'number' && inv.depositedAmountINR >= 0
        ? String(inv.depositedAmountINR)
        : ''
    );
    setExpectedPaymentDate(inv.expectedPaymentDate || inv.dueDate);
    setNotes(inv.notes || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !projectTitle.trim() || !amount || parseFloat(amount) <= 0) return;

    const parsedDepositedINR =
      status === 'paid' ? parseInrInput(depositedAmountInrInput) : null;

    setIsSubmitting(true);
    try {
      if (editingInvoice) {
        await onUpdateInvoice(editingInvoice.id, {
          clientName: clientName.trim(),
          projectTitle: projectTitle.trim(),
          invoiceNumber: invoiceNumber.trim(),
          amount: parseFloat(amount),
          currency: 'USD',
          status,
          issueDate,
          dueDate,
          paidDate: status === 'paid' ? (paidDate || issueDate) : null,
          depositedAmountINR: status === 'paid' ? parsedDepositedINR : null,
          expectedPaymentDate: expectedPaymentDate || dueDate,
          notes: notes.trim(),
        });
      } else {
        await onAddInvoice({
          clientName: clientName.trim(),
          projectTitle: projectTitle.trim(),
          invoiceNumber: invoiceNumber.trim(),
          amount: parseFloat(amount),
          currency: 'USD',
          status,
          issueDate,
          dueDate,
          paidDate: status === 'paid' ? (paidDate || issueDate) : null,
          ...(status === 'paid' && parsedDepositedINR !== null
            ? { depositedAmountINR: parsedDepositedINR }
            : {}),
          expectedPaymentDate: expectedPaymentDate || dueDate,
          notes: notes.trim(),
        });
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving client bill:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPaid = async () => {
    if (!payingInvoice) return;
    const parsedInr = parseInrInput(paidAmountInrInput);
    try {
      await onMarkInvoiceAsPaid(payingInvoice.id, paidDateInput, parsedInr);
      setPayingInvoice(null);
      setPaidAmountInrInput('');
    } catch (err) {
      console.error('Error marking bill paid:', err);
    }
  };

  const exportCSV = () => {
    const headers = [
      'Client',
      'Project Title',
      'Invoice Number',
      'Billed Amount (USD)',
      'Deposited / Est. (INR)',
      'INR Basis',
      'Status',
      'Issue Date',
      'Due Date',
      'Paid Date',
      'Notes',
    ];
    const rows = filteredInvoices.map((inv) => {
      const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
      return [
        `"${inv.clientName}"`,
        `"${inv.projectTitle}"`,
        `"${inv.invoiceNumber}"`,
        inv.amount,
        amountINR.toFixed(2),
        isActual ? 'Actual Bank Deposit' : 'Market Rate Estimate',
        inv.status,
        inv.issueDate,
        inv.dueDate,
        inv.paidDate || '',
        `"${(inv.notes || '').replace(/"/g, '""')}"`,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `client_billing_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header with inline status filter and actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 tracking-tight">Client Billing &amp; Bank Deposits</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Incoming client bills are tracked in USD ($); settled India bank deposits are recorded in actual INR (₹) for main accounting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <div className="flex items-center space-x-1.5 bg-white border border-stone-200 px-2.5 py-1.5 rounded-lg shadow-2xs">
            <Filter className="w-3.5 h-3.5 text-stone-400" />
            <select
              id="filter-bill-status-select"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="text-xs text-stone-700 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Bills</option>
              <option value="paid">Paid / Received</option>
              <option value="unpaid">Unpaid / Pending</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>

          <button
            type="button"
            id="export-billing-csv"
            onClick={exportCSV}
            className="flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-stone-500" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            id="add-bill-modal-trigger"
            onClick={handleOpenAdd}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Client Bill</span>
          </button>
        </div>
      </div>

      {/* Separation Summary Strip: Incoming USD vs Actual India Bank Deposited INR */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            Incoming / Pending (USD Billing)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-stone-900">
            {formatCurrency(billingSummary.incomingPendingUSD, 'USD')}
          </div>
          <div className="text-[11px] text-stone-500 mt-1 font-mono tabular-nums">
            {billingSummary.incomingPendingCount} awaiting · Est.{' '}
            {formatCurrency(
              convertCurrency(billingSummary.incomingPendingUSD, 'USD', 'INR', usdToInrRate),
              'INR',
              { showDecimals: false }
            )}
          </div>
        </div>

        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Settled Billed Total (USD)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-stone-900">
            {formatCurrency(billingSummary.settledUSD, 'USD')}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">
            Across {billingSummary.paidCount} paid client invoice{billingSummary.paidCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-4 bg-emerald-50/40 border border-emerald-200 rounded-2xl shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Deposited in India Account (INR)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-emerald-950">
            {formatCurrency(billingSummary.depositedINR, 'INR', { showDecimals: false })}
          </div>
          <div className="text-[11px] text-emerald-800 mt-1">
            Main accounting basis · {billingSummary.actualDepositCount}/{billingSummary.paidCount} exact bank INR set
          </div>
        </div>
      </div>

      {/* Billing Invoices Table */}
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden">
        {filteredInvoices.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-400 mx-auto flex items-center justify-center mb-3">
              <Briefcase className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-stone-800">No client bills found</h3>
            <p className="text-xs text-stone-500 mt-1 max-w-xs mx-auto">
              {invoices.length === 0
                ? 'Issue your first client bill in USD to track incoming project revenue.'
                : 'No bills match your current filter criteria.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70 text-stone-500 font-medium">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Client & Project</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Billed (USD)</th>
                  <th className="py-3 px-4 text-right">India Bank Deposit (INR)</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredInvoices.map((inv) => {
                  const { amountINR, isActual } = getInvoiceDepositedINR(inv, usdToInrRate);
                  const effectiveRate = inv.amount > 0 ? amountINR / inv.amount : usdToInrRate;

                  return (
                    <tr key={inv.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-stone-900 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">{inv.clientName}</div>
                        <div className="text-[11px] text-stone-500">{inv.projectTitle}</div>
                      </td>

                      <td className="py-3 px-4 font-mono text-stone-600 whitespace-nowrap">
                        {inv.issueDate}
                      </td>

                      <td className="py-3 px-4 font-mono text-stone-600 whitespace-nowrap">
                        {inv.dueDate}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {inv.status === 'paid' ? (
                          <div className="flex flex-col">
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Paid</span>
                            </span>
                            {inv.paidDate && (
                              <span className="text-[10px] text-stone-400 mt-0.5">
                                Recv: {inv.paidDate}
                              </span>
                            )}
                          </div>
                        ) : inv.status === 'overdue' ? (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Overdue</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Unpaid</span>
                          </span>
                        )}

                        {inv.usedInPayout && (
                          <div className="mt-1 flex items-center space-x-1.5">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              Used in Payout
                            </span>
                            <button
                              type="button"
                              title="Unmark from salary payout"
                              onClick={() => onUpdateInvoice(inv.id, { usedInPayout: false, payoutBatchName: undefined })}
                              className="text-[10px] text-purple-600 hover:text-purple-900 underline"
                            >
                              Unmark
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-stone-900 whitespace-nowrap tabular-nums">
                        ${inv.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>

                      <td className="py-3 px-4 text-right font-mono whitespace-nowrap tabular-nums">
                        {inv.status === 'paid' ? (
                          isActual ? (
                            <div>
                              <div className="font-bold text-emerald-900">
                                {formatCurrency(amountINR, 'INR', { showDecimals: false })}
                              </div>
                              <div className="text-[10px] text-emerald-700 font-sans">
                                Actual Deposit · ₹{effectiveRate.toFixed(2)}/$
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="font-medium text-stone-700">
                                Est. {formatCurrency(amountINR, 'INR', { showDecimals: false })}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(inv)}
                                className="text-[10px] text-amber-700 hover:text-amber-900 underline font-sans"
                              >
                                Enter actual bank INR
                              </button>
                            </div>
                          )
                        ) : (
                          <div>
                            <div className="font-medium text-stone-500">
                              Est. {formatCurrency(amountINR, 'INR', { showDecimals: false })}
                            </div>
                            <div className="text-[10px] text-stone-400 font-sans">
                              Awaiting deposit
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center space-x-1">
                          {inv.status === 'paid' ? (
                            <button
                              type="button"
                              id={`mark-unpaid-${inv.id}`}
                              onClick={() => onMarkInvoiceAsUnpaid(inv.id)}
                              className="px-2 py-1 text-[11px] font-medium text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded transition-colors"
                              title="Revert to Unpaid status"
                            >
                              Revert
                            </button>
                          ) : (
                            <button
                              type="button"
                              id={`mark-paid-${inv.id}`}
                              onClick={() => {
                                setPayingInvoice(inv);
                                setPaidDateInput(new Date().toISOString().split('T')[0]);
                                setPaidAmountInrInput(
                                  String(Math.round(inv.amount * usdToInrRate))
                                );
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors"
                              title="Mark as paid & record actual INR deposited"
                            >
                              Mark Paid
                            </button>
                          )}

                          <button
                            type="button"
                            id={`edit-bill-${inv.id}`}
                            onClick={() => handleOpenEdit(inv)}
                            className="p-1 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded transition-colors"
                            title="Edit bill"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            id={`delete-bill-${inv.id}`}
                            onClick={() => setInvoiceToDelete(inv)}
                            className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                            title="Delete bill"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mark As Paid Receipt Date & Actual INR Deposit Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 p-5">
            <h3 className="font-bold text-stone-900 text-sm">
              Confirm Payment Deposited in India Account
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              Billed <strong>${payingInvoice.amount.toLocaleString()} USD</strong> to{' '}
              <strong>{payingInvoice.clientName}</strong>. Enter the exact INR amount credited to your bank after FX conversion/fees.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Payment Deposit Date *
                </label>
                <input
                  type="date"
                  id="payment-receipt-date-input"
                  required
                  value={paidDateInput}
                  onChange={(e) => setPaidDateInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Actual INR Deposited in Bank (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-bold text-stone-500 font-mono">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    id="payment-deposited-inr-input"
                    required
                    value={paidAmountInrInput}
                    onChange={(e) => setPaidAmountInrInput(e.target.value)}
                    placeholder={String(Math.round(payingInvoice.amount * usdToInrRate))}
                    className="w-full pl-7 pr-3 py-2 text-xs font-bold text-stone-900 bg-emerald-50/40 border border-emerald-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono tabular-nums"
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-stone-500">
                  <span>
                    Market est: ₹{Math.round(payingInvoice.amount * usdToInrRate).toLocaleString('en-IN')} (@ ₹{usdToInrRate.toFixed(2)})
                  </span>
                  {(() => {
                    const parsed = parseInrInput(paidAmountInrInput);
                    if (parsed !== null && payingInvoice.amount > 0) {
                      return (
                        <span className="font-mono font-semibold text-emerald-700">
                          Bank rate: ₹{(parsed / payingInvoice.amount).toFixed(2)}/$
                        </span>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end space-x-2">
              <button
                type="button"
                id="cancel-mark-paid-btn"
                onClick={() => {
                  setPayingInvoice(null);
                  setPaidAmountInrInput('');
                }}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                id="confirm-mark-paid-btn"
                onClick={handleConfirmPaid}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs"
              >
                Confirm INR Deposit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bill Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs">
          <div
            id="bill-form-modal"
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 bg-stone-50/60">
              <h3 className="font-semibold text-stone-900 text-sm sm:text-base">
                {editingInvoice ? 'Edit Client Bill' : 'Create Client Bill ($ USD)'}
              </h3>
              <button
                type="button"
                id="close-bill-modal"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    id="bill-client-input"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Apex Cloud Solutions"
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Invoice Number *
                  </label>
                  <input
                    type="text"
                    id="bill-number-input"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="e.g. INV-2026-001"
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Project Title / Deliverable *
                </label>
                <input
                  type="text"
                  id="bill-project-input"
                  required
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Next.js Web Portal Redesign & 3D Interactive Mockups"
                  className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Amount (USD $) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-stone-500 font-mono">
                      $
                    </span>
                    <input
                      type="number"
                      id="bill-amount-input"
                      step="0.01"
                      min="0.01"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="e.g. 2400"
                      className="w-full pl-7 pr-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Billing Status *
                  </label>
                  <select
                    id="bill-status-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 cursor-pointer"
                  >
                    <option value="unpaid">Unpaid (Awaiting Payment)</option>
                    <option value="paid">Paid (Received into Account)</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Issue Date *
                  </label>
                  <input
                    type="date"
                    id="bill-issue-date-input"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    id="bill-due-date-input"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              {status === 'paid' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-emerald-800 mb-1">
                      Actual Payment Received Date *
                    </label>
                    <input
                      type="date"
                      id="bill-paid-date-input"
                      required
                      value={paidDate || issueDate}
                      onChange={(e) => setPaidDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-emerald-50/50 border border-emerald-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-emerald-800 mb-1">
                      Actual INR Deposited in Bank (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-xs font-bold text-emerald-700 font-mono">
                        ₹
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        id="bill-deposited-inr-input"
                        value={depositedAmountInrInput}
                        onChange={(e) => setDepositedAmountInrInput(e.target.value)}
                        placeholder={
                          parseFloat(amount) > 0
                            ? `Est. ${Math.round(parseFloat(amount) * usdToInrRate).toLocaleString('en-IN')}`
                            : 'Exact INR credited'
                        }
                        className="w-full pl-7 pr-3 py-2 text-xs text-stone-900 bg-emerald-50/50 border border-emerald-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {status !== 'paid' && (
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Expected Payment Date (Used in Cash Flow Forecast)
                  </label>
                  <input
                    type="date"
                    id="bill-expected-date-input"
                    value={expectedPaymentDate}
                    onChange={(e) => setExpectedPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Notes & Contract Terms (Optional)
                </label>
                <textarea
                  id="bill-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Net-15 terms, Milestone 1 of 3, Wire transfer details sent"
                  className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  id="cancel-bill-btn"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="submit-bill-btn"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? 'Saving...' : editingInvoice ? 'Update Bill' : 'Save Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!invoiceToDelete}
        title="Delete Client Bill"
        message="Are you sure you want to delete this client invoice? This action cannot be undone."
        itemName={
          invoiceToDelete
            ? `${invoiceToDelete.clientName} - ${invoiceToDelete.invoiceNumber} ($${invoiceToDelete.amount})`
            : undefined
        }
        isDeleting={isDeleting}
        onConfirm={async () => {
          if (!invoiceToDelete) return;
          setIsDeleting(true);
          try {
            await onDeleteInvoice(invoiceToDelete.id);
            setInvoiceToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
        onCancel={() => setInvoiceToDelete(null)}
      />
    </div>
  );
};
