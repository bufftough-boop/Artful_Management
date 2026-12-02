'use client';

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Filter,
  Trash2,
  Edit2,
  Calendar,
  DollarSign,
  Tag,
  CreditCard,
  X,
  TrendingDown,
  Download,
  Receipt,
} from 'lucide-react';
import { Expense, ExpenseCategory, PaymentMethod, Currency, FREELANCERS } from '@/lib/types';
import { formatCurrency, convertCurrency } from '@/lib/currency';
import { detectExpensePayer } from '@/lib/financeContext';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';

interface ExpenseTrackerProps {
  expenses: Expense[];
  displayCurrency: Currency;
  usdToInrRate: number;
  onAddExpense: (expense: Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
}

const CATEGORIES: ExpenseCategory[] = [
  'Software & Subscriptions',
  'Cloud & Hosting',
  'Hardware & Equipment',
  'Office & Coworking',
  'Marketing & Ads',
  'Professional Services',
  'Travel & Meals',
  'Utilities & Internet',
  'Taxes & Banking',
  'Other Expenses',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'Bank Transfer',
  'Credit Card',
  'Debit Card',
  'UPI',
  'PayPal',
  'Stripe / Wise',
  'Cash',
  'Other',
];

export const ExpenseTracker: React.FC<ExpenseTrackerProps> = ({
  expenses,
  displayCurrency,
  usdToInrRate,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('ALL');
  const [selectedPayer, setSelectedPayer] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [units, setUnits] = useState<string>('1');
  const [category, setCategory] = useState<ExpenseCategory>('Software & Subscriptions');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Credit Card');
  const [paidBy, setPaidBy] = useState<string>('Company Account');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filtered expenses
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const detected = detectExpensePayer(exp);
      const matchesSearch =
        exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (exp.notes && exp.notes.toLowerCase().includes(searchTerm.toLowerCase())) ||
        detected.payer.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory =
        selectedCategory === 'ALL' || exp.category === selectedCategory;
      const matchesCurrency =
        selectedCurrency === 'ALL' || exp.currency === selectedCurrency;
      const matchesPayer =
        selectedPayer === 'ALL' || detected.payer === selectedPayer;
      return matchesSearch && matchesCategory && matchesCurrency && matchesPayer;
    });
  }, [expenses, searchTerm, selectedCategory, selectedCurrency, selectedPayer]);

  // 1. Total spent strictly in USD ($)
  const totalSpentUSD = useMemo(() => {
    return filteredExpenses
      .filter((e) => e.currency === 'USD')
      .reduce((sum, e) => {
        const u = e.units && e.units > 0 ? e.units : 1;
        return sum + e.amount * u;
      }, 0);
  }, [filteredExpenses]);

  // 2. Total spent strictly in INR (₹)
  const totalSpentINR = useMemo(() => {
    return filteredExpenses
      .filter((e) => e.currency === 'INR')
      .reduce((sum, e) => {
        const u = e.units && e.units > 0 ? e.units : 1;
        return sum + e.amount * u;
      }, 0);
  }, [filteredExpenses]);

  // 3. Combined total ($ plus INR) converted to INR only
  const totalCombinedINR = useMemo(() => {
    const usdConvertedToInr = convertCurrency(totalSpentUSD, 'USD', 'INR', usdToInrRate);
    return totalSpentINR + usdConvertedToInr;
  }, [totalSpentUSD, totalSpentINR, usdToInrRate]);

  // Delete confirmation state
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingExpense(null);
  };

  const handleOpenAdd = () => {
    setEditingExpense(null);
    setTitle('');
    setAmount('');
    setCurrency('USD');
    setUnits('1');
    setCategory('Software & Subscriptions');
    setPaymentMethod('Credit Card');
    setPaidBy('Company Account');
    setDate(new Date().toISOString().split('T')[0]);
    setNotes('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (exp: Expense) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmount(exp.amount.toString());
    setCurrency(exp.currency);
    setUnits((exp.units && exp.units > 0 ? exp.units : 1).toString());
    setCategory(exp.category);
    setPaymentMethod(exp.paymentMethod);
    setPaidBy(exp.paidBy || 'Company Account');
    setDate(exp.date);
    setNotes(exp.notes || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !amount || parseFloat(amount) <= 0) return;

    const parsedUnits = parseInt(units, 10);
    const validUnits = isNaN(parsedUnits) || parsedUnits < 1 ? 1 : parsedUnits;

    setIsSubmitting(true);
    try {
      if (editingExpense) {
        await onUpdateExpense(editingExpense.id, {
          title: title.trim(),
          amount: parseFloat(amount),
          currency,
          units: validUnits,
          category,
          paymentMethod,
          paidBy: paidBy.trim() || 'Company Account',
          date,
          notes: notes.trim(),
        });
      } else {
        await onAddExpense({
          title: title.trim(),
          amount: parseFloat(amount),
          currency,
          units: validUnits,
          category,
          paymentMethod,
          paidBy: paidBy.trim() || 'Company Account',
          date,
          notes: notes.trim(),
        });
      }
      handleCloseModal();
    } catch (err) {
      console.error('Error saving expense:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const exportCSV = () => {
    const headers = ['Date', 'Title', 'Category', 'Units', 'Amount', 'Total', 'Currency', 'Payment Method', 'Paid By', 'Notes'];
    const rows = filteredExpenses.map((e) => {
      const u = e.units && e.units > 0 ? e.units : 1;
      const detected = detectExpensePayer(e);
      return [
        e.date,
        `"${e.title.replace(/"/g, '""')}"`,
        `"${e.category}"`,
        u,
        e.amount,
        (e.amount * u).toFixed(2),
        e.currency,
        e.paymentMethod,
        `"${detected.payer.replace(/"/g, '""')}"`,
        `"${(e.notes || '').replace(/"/g, '""')}"`,
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `expenses_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header & Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 tracking-tight">Expense Tracker</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Record operating costs, SaaS tools, and business overhead
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            id="export-expenses-csv"
            onClick={exportCSV}
            className="flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-stone-500" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            id="add-expense-modal-trigger"
            onClick={handleOpenAdd}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row: Total Spent (USD), Total Spent (INR), and Total Combined Expenses (INR) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Block 1: Total Spent in USD */}
        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-600">Total Spent (USD)</span>
            <span className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-stone-900">
            ${totalSpentUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-stone-400 mt-1">
            Sum of all expenses paid in $
          </p>
        </div>

        {/* Block 2: Total Spent in INR */}
        <div className="p-4 bg-white border border-stone-200 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-600">Total Spent (INR)</span>
            <span className="p-1.5 bg-amber-50 text-amber-700 rounded-lg font-mono font-bold text-xs flex items-center justify-center">
              ₹
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-stone-900">
            ₹{totalSpentINR.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-stone-400 mt-1">
            Sum of all expenses paid in ₹
          </p>
        </div>

        {/* Block 3: Total Combined Expenses in INR */}
        <div className="p-4 bg-white border border-stone-300 rounded-xl shadow-2xs ring-1 ring-stone-900/5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-900">Total Combined Expenses (INR)</span>
            <span className="p-1.5 bg-stone-900 text-white rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-stone-950">
            ₹{totalCombinedINR.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-stone-500 mt-1">
            Combined ($ + ₹) at ₹{usdToInrRate.toFixed(2)}/USD
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-2xs flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            id="expense-search-input"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search expenses by title or note..."
            className="w-full pl-9 pr-3 py-1.5 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Category filter */}
          <select
            id="expense-category-filter"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-2.5 py-1.5 text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Paid By filter */}
          <select
            id="expense-payer-filter"
            value={selectedPayer}
            onChange={(e) => setSelectedPayer(e.target.value)}
            className="px-2.5 py-1.5 text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
          >
            <option value="ALL">All Payers</option>
            <option value="Company Account">Company Account</option>
            <option value="Company Account / Unspecified">Unspecified</option>
            {FREELANCERS.map((partner) => (
              <option key={partner} value={partner}>
                {partner}
              </option>
            ))}
          </select>

          {/* Currency filter */}
          <select
            id="expense-currency-filter"
            value={selectedCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value)}
            className="px-2.5 py-1.5 text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
          >
            <option value="ALL">All Currencies</option>
            <option value="USD">USD ($)</option>
            <option value="INR">INR (₹)</option>
          </select>

          {(searchTerm || selectedCategory !== 'ALL' || selectedCurrency !== 'ALL' || selectedPayer !== 'ALL') && (
            <button
              type="button"
              id="clear-expense-filters"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('ALL');
                setSelectedCurrency('ALL');
                setSelectedPayer('ALL');
              }}
              className="px-2 py-1 text-xs text-stone-500 hover:text-stone-900 underline whitespace-nowrap"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Expenses List / Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-2xs">
        {filteredExpenses.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-stone-100 text-stone-400 flex items-center justify-center mx-auto mb-3">
              <Receipt className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-stone-900">No expenses found</h4>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              {expenses.length === 0
                ? 'Get started by adding your first business expense or tool subscription.'
                : 'Try adjusting your search query or filters to find what you need.'}
            </p>
            {expenses.length === 0 && (
              <button
                type="button"
                id="empty-state-add-expense"
                onClick={handleOpenAdd}
                className="mt-4 px-3.5 py-1.5 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 transition-colors"
              >
                + Add First Expense
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-600 border-b border-stone-200 font-medium">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Expense Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-center">Units</th>
                  <th className="py-3 px-4">Method &amp; Paid By</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredExpenses.map((exp) => {
                  const unitsCount = exp.units && exp.units > 0 ? exp.units : 1;
                  const totalAmount = exp.amount * unitsCount;
                  const detectedPayer = detectExpensePayer(exp);
                  return (
                    <tr
                      key={exp.id}
                      className="hover:bg-stone-50/70 transition-colors group"
                    >
                      <td className="py-3 px-4 text-stone-500 whitespace-nowrap font-mono">
                        {exp.date}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-stone-900">{exp.title}</span>
                          {exp.usedInPayout && (
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              Covered in Payout
                            </span>
                          )}
                        </div>
                        {exp.notes && (
                          <div className="text-[11px] text-stone-400 truncate max-w-xs">
                            {exp.notes}
                          </div>
                        )}
                        {exp.usedInPayout && (
                          <div className="mt-0.5">
                            <button
                              type="button"
                              title="Unmark from covered salary payout"
                              onClick={() => onUpdateExpense(exp.id, { usedInPayout: false, payoutBatchName: undefined })}
                              className="text-[10px] text-purple-600 hover:text-purple-900 underline"
                            >
                              Unmark
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium bg-stone-100 text-stone-700">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-full font-mono text-xs font-semibold bg-stone-100 text-stone-800 border border-stone-200"
                          title={`${unitsCount} ${unitsCount > 1 ? 'units / licenses' : 'unit / license'}`}
                        >
                          {unitsCount}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-stone-700 font-medium">
                          {detectedPayer.payer === 'Company Account / Unspecified' ? 'Company Account' : detectedPayer.payer}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {exp.paymentMethod}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-stone-700 whitespace-nowrap">
                        {formatCurrency(exp.amount, exp.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-stone-950 whitespace-nowrap">
                        {formatCurrency(totalAmount, exp.currency)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            type="button"
                            id={`edit-expense-${exp.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEdit(exp);
                            }}
                            className="p-1 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded transition-colors"
                            title="Edit expense"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            id={`delete-expense-${exp.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpenseToDelete(exp);
                            }}
                            className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                            title="Delete expense"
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

      {/* Add / Edit Expense Modal */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs"
          onClick={handleCloseModal}
        >
          <div
            id="expense-form-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 bg-stone-50/60">
              <h3 className="font-semibold text-stone-900 text-sm sm:text-base">
                {editingExpense ? 'Edit Expense' : 'Log New Expense'}
              </h3>
              <button
                type="button"
                id="close-expense-modal"
                onClick={handleCloseModal}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Expense Title / Vendor *
                </label>
                <input
                  type="text"
                  id="expense-title-input"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Figma Subscription, AWS Hosting, Coworking desk"
                  className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Amount *
                  </label>
                  <input
                    type="number"
                    id="expense-amount-input"
                    required
                    min="0.01"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-xs font-mono font-semibold text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Currency *
                  </label>
                  <div className="grid grid-cols-2 gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200">
                    <button
                      type="button"
                      id="expense-currency-usd-btn"
                      onClick={() => setCurrency('USD')}
                      className={`py-1.5 text-xs font-medium rounded-md transition-all ${
                        currency === 'USD'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      $ USD
                    </button>
                    <button
                      type="button"
                      id="expense-currency-inr-btn"
                      onClick={() => setCurrency('INR')}
                      className={`py-1.5 text-xs font-medium rounded-md transition-all ${
                        currency === 'INR'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      ₹ INR
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Units / Licenses *
                  </label>
                  <input
                    type="number"
                    id="expense-units-input"
                    required
                    min="1"
                    step="1"
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                    placeholder="1"
                    className="w-full px-3 py-2 text-xs font-mono font-semibold text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              {parseFloat(amount) > 0 && parseInt(units, 10) > 1 && (
                <div className="text-[11px] text-stone-600 bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-200/80 flex items-center justify-between">
                  <span>Unit cost breakdown:</span>
                  <span className="font-mono font-semibold text-stone-900">
                    {currency === 'USD' ? '$' : '₹'}
                    {(parseFloat(amount) / Math.max(1, parseInt(units, 10))).toFixed(2)} / unit across {units} units
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Category
                  </label>
                  <select
                    id="expense-category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    id="expense-payment-method-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Paid By (Who Paid)
                  </label>
                  <select
                    id="expense-paid-by-select"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    <option value="Company Account">Company Account</option>
                    {FREELANCERS.map((partner) => (
                      <option key={partner} value={partner}>
                        {partner}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Expense Date *
                  </label>
                  <input
                    type="date"
                    id="expense-date-input"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Notes / Receipt Reference (Optional)
                </label>
                <textarea
                  id="expense-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Monthly recurring bill, hardware serial, tax deductible"
                  className="w-full px-3 py-2 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  id="cancel-expense-btn"
                  onClick={handleCloseModal}
                  className="px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="submit-expense-btn"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-colors"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingExpense
                    ? 'Update Expense'
                    : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Confirmation Modal when user deletes any expense */}
      <ConfirmDeleteModal
        isOpen={!!expenseToDelete}
        title="Delete Expense"
        message="Are you sure you want to delete this expense record? This action cannot be undone."
        itemName={
          expenseToDelete
            ? `${expenseToDelete.title} (${expenseToDelete.units && expenseToDelete.units > 1 ? `${expenseToDelete.units} units • ` : ''}${expenseToDelete.currency === 'USD' ? '$' : '₹'}${expenseToDelete.amount})`
            : undefined
        }
        isDeleting={isDeleting}
        onConfirm={async () => {
          if (!expenseToDelete) return;
          setIsDeleting(true);
          try {
            await onDeleteExpense(expenseToDelete.id);
            setExpenseToDelete(null);
          } finally {
            setIsDeleting(false);
          }
        }}
        onCancel={() => setExpenseToDelete(null)}
      />
    </div>
  );
};
