'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '@/lib/firebase';
import { Expense, Invoice, SalaryPayment, Currency, ExchangeRateInfo, ProjectDocument } from '@/lib/types';
import {
  subscribeExpenses,
  subscribeInvoices,
  subscribeSalaries,
  subscribeProjectDocuments,
  addExpense,
  updateExpense,
  deleteExpense,
  addInvoice,
  updateInvoice,
  markInvoiceAsPaid,
  markInvoiceAsUnpaid,
  deleteInvoice,
  addSalary,
  updateSalary,
  deleteSalary,
  addProjectDocument,
  updateProjectDocument,
  deleteProjectDocument,
} from '@/lib/storage';
import { isAuthorizedEmail } from '@/lib/auth-whitelist';
import { fetchUsdToInrRate, DEFAULT_USD_TO_INR_RATE } from '@/lib/currency';
import { Navbar, AppTab } from '@/components/Navbar';
import { Dashboard } from '@/components/Dashboard';
import { ExpenseTracker } from '@/components/ExpenseTracker';
import { SalariesTracker } from '@/components/SalariesTracker';
import { BillingTracker } from '@/components/BillingTracker';
import { CashFlowForecast } from '@/components/CashFlowForecast';
import { MonthlyReports } from '@/components/MonthlyReports';
import { ProjectEstimatesInvoices } from '@/components/ProjectEstimatesInvoices';
import { CurrencyConverterModal } from '@/components/CurrencyConverterModal';
import { FinanceChatbot } from '@/components/FinanceChatbot';
import {
  TrendingUp,
  ShieldAlert,
  ShieldCheck,
  Lock,
  LogOut,
  RefreshCw,
  Users,
  Database,
  ArrowRight,
} from 'lucide-react';

export default function Home() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [displayCurrency, setDisplayCurrency] = useState<Currency>('INR');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Data state (shared across all authorized partners)
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [salaries, setSalaries] = useState<SalaryPayment[]>([]);
  const [projectDocuments, setProjectDocuments] = useState<ProjectDocument[]>([]);

  // Exchange rate state (Frankfurter API)
  const [rateInfo, setRateInfo] = useState<ExchangeRateInfo | null>(null);
  const [isRateLoading, setIsRateLoading] = useState<boolean>(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Fetch Frankfurter Exchange Rate
  const loadRate = useCallback(async () => {
    setIsRateLoading(true);
    try {
      const data = await fetchUsdToInrRate();
      setRateInfo(data);
    } catch (e) {
      console.error('Failed to load exchange rate:', e);
    } finally {
      setIsRateLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        const data = await fetchUsdToInrRate();
        if (!isCancelled) {
          setRateInfo(data);
        }
      } catch (e) {
        console.error('Failed to load exchange rate:', e);
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Firebase Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 3. Subscriptions to Shared Collections (/company/data/...)
  // Strictly protected: ONLY execute if user is logged in AND verified in whitelist
  useEffect(() => {
    if (!user || !isAuthorizedEmail(user.email)) {
      return;
    }

    const unsubExpenses = subscribeExpenses(user.email, (data) => {
      setExpenses(data);
    });
    const unsubInvoices = subscribeInvoices(user.email, (data) => {
      setInvoices(data);
    });
    const unsubSalaries = subscribeSalaries(user.email, (data) => {
      setSalaries(data);
    });
    const unsubDocs = subscribeProjectDocuments(user.email, (data) => {
      setProjectDocuments(data);
    });

    return () => {
      unsubExpenses();
      unsubInvoices();
      unsubSalaries();
      unsubDocs();
    };
  }, [user]);

  // Auth actions
  const [signInError, setSignInError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const describeSignInError = (err: any): string => {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this site';
    switch (err?.code) {
      case 'auth/unauthorized-domain':
        return `This website (${host}) is not yet allowed to use Google sign-in. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then try again.`;
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google sign-in popup. Allow popups for this site (icon at the right of the address bar), then click the button again.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'The Google sign-in window was closed before finishing. Please try again.';
      case 'auth/operation-not-allowed':
        return 'Google sign-in is turned off for this Firebase project. Enable it in Firebase Console → Authentication → Sign-in method.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Google. Check your connection and try again.';
      default:
        return err?.message || 'Could not complete Google sign-in.';
    }
  };

  const handleSignIn = async () => {
    setSignInError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user && isAuthorizedEmail(result.user.email)) {
        showToast(`Welcome ${result.user.displayName || result.user.email}! Shared partner ledger connected.`);
      }
    } catch (err: any) {
      console.warn('Google sign-in popup error or closed:', err);
      const message = describeSignInError(err);
      setSignInError(message);
      showToast(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setExpenses([]);
      setInvoices([]);
      setSalaries([]);
      setProjectDocuments([]);
      showToast('Signed out of partner portal.');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleSwitchAccount = async () => {
    try {
      await signOut(auth);
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.warn('Switch account error:', err);
      showToast(err?.message || 'Could not switch accounts.');
    }
  };

  // Runs a shared-database save; on failure shows the error instead of a false success.
  // rethrow=true keeps the calling form open so the user can retry.
  const runSave = async (save: () => Promise<unknown>, successMessage: string, rethrow: boolean) => {
    try {
      await save();
      showToast(successMessage);
    } catch (err: any) {
      console.error('Shared ledger save failed:', err);
      showToast(err?.message || 'Could not save to the shared database. Please try again.');
      if (rethrow) throw err;
    }
  };

  // CRUD Handlers: Shared Company Expenses
  const handleAddExpense = async (
    item: Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    await runSave(() => addExpense(user!.email!, item), 'Company expense recorded to shared ledger', true);
  };

  const handleUpdateExpense = async (id: string, updates: Partial<Expense>) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setExpenses((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates, updatedAt: new Date().toISOString() } : e))
    );
    await runSave(() => updateExpense(user!.email!, id, updates), 'Company expense updated', true);
  };

  const handleDeleteExpense = async (id: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    await runSave(() => deleteExpense(user!.email!, id), 'Expense removed from shared ledger', false);
  };

  // CRUD Handlers: Shared Company Salaries
  const handleAddSalary = async (
    item: Omit<SalaryPayment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    await runSave(() => addSalary(user!.email!, item), `Salary payment to ${item.freelancerName} recorded in shared ledger`, true);
  };

  const handleUpdateSalary = async (id: string, updates: Partial<SalaryPayment>) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setSalaries((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s))
    );
    await runSave(() => updateSalary(user!.email!, id, updates), 'Salary record updated', true);
  };

  const handleDeleteSalary = async (id: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setSalaries((prev) => prev.filter((s) => s.id !== id));
    await runSave(() => deleteSalary(user!.email!, id), 'Salary record removed', false);
  };

  // CRUD Handlers: Shared Company Client Billing
  const handleAddInvoice = async (
    item: Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    await runSave(() => addInvoice(user!.email!, item), 'Client project bill added to shared ledger', true);
  };

  const handleUpdateInvoice = async (id: string, updates: Partial<Invoice>) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setInvoices((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...updates, updatedAt: new Date().toISOString() } : i))
    );
    await runSave(() => updateInvoice(user!.email!, id, updates), 'Client bill updated', true);
  };

  const handleMarkInvoicePaid = async (
    id: string,
    paidDate: string,
    depositedAmountINR?: number | null
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setInvoices((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              status: 'paid',
              paidDate,
              ...(typeof depositedAmountINR === 'number' && depositedAmountINR >= 0
                ? { depositedAmountINR }
                : {}),
            }
          : i
      )
    );
    await runSave(() => markInvoiceAsPaid(user!.email!, id, paidDate, depositedAmountINR), 'Payment received! Credited actual INR deposit to shared accounting.', true);
  };

  const handleMarkInvoiceUnpaid = async (id: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setInvoices((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, status: 'unpaid', paidDate: null, depositedAmountINR: null } : i
      )
    );
    await runSave(() => markInvoiceAsUnpaid(user!.email!, id), 'Bill marked as pending in shared ledger', false);
  };

  const handleDeleteInvoice = async (id: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setInvoices((prev) => prev.filter((i) => i.id !== id));
    await runSave(() => deleteInvoice(user!.email!, id), 'Client bill removed from shared ledger', false);
  };

  // CRUD Handlers: Shared Project Estimates & Invoices
  const handleAddProjectDocument = async (
    docItem: Omit<ProjectDocument, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<string> => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return '';
    try {
      const id = await addProjectDocument(user.email, docItem);
      showToast(`${docItem.type === 'estimate' ? 'Estimate' : 'Invoice'} ${docItem.docNumber} saved to shared ledger!`);
      return id;
    } catch (err: any) {
      showToast(err?.message || 'Could not save document.');
      throw err;
    }
  };

  const handleUpdateProjectDocument = async (id: string, updates: Partial<ProjectDocument>) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setProjectDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...updates, updatedAt: new Date().toISOString() } : d))
    );
    try {
      await updateProjectDocument(user.email, id, updates);
      showToast('Document updated');
    } catch (err: any) {
      showToast(err?.message || 'Could not update document.');
      throw err;
    }
  };

  const handleDeleteProjectDocument = async (id: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    setProjectDocuments((prev) => prev.filter((d) => d.id !== id));
    try {
      await deleteProjectDocument(user.email, id);
      showToast('Document removed');
    } catch (err: any) {
      showToast(err?.message || 'Could not delete document.');
    }
  };

  const currentRate = rateInfo?.rates?.INR ?? DEFAULT_USD_TO_INR_RATE;

  // =========================================================================
  // VIEW 1: AUTH LOADING STATE
  // =========================================================================
  if (authLoading) {
    return (
      <div className="min-h-screen bg-stone-900 text-stone-100 flex flex-col items-center justify-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-stone-800 border border-stone-700 flex items-center justify-center mb-4 shadow-xl">
          <TrendingUp className="w-7 h-7 text-emerald-400 animate-pulse" />
        </div>
        <div className="flex items-center space-x-2 text-stone-300 font-mono text-xs">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
          <span>Verifying partner credentials...</span>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: ACCESS DENIED SCREEN (Logged in with unauthorized email)
  // =========================================================================
  if (user && !isAuthorizedEmail(user.email)) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-rose-500/30">
        <div className="max-w-md w-full bg-stone-900/90 border border-rose-900/50 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-md text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto mb-5 shadow-inner">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-950/80 border border-rose-800/60 text-rose-400 text-xs font-semibold uppercase tracking-wider mb-3">
            <span>Access Denied</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mb-2">
            Unauthorized Google Account
          </h1>

          <p className="text-xs sm:text-sm text-stone-400 mb-5 leading-relaxed">
            You are signed in as <strong className="text-stone-200 font-mono bg-stone-800 px-1.5 py-0.5 rounded">{user.email}</strong>.
            This account is not on the approved Artfulnest partner whitelist. Access to company financial records, client billing, and salaries is strictly prohibited.
          </p>

          <div className="bg-stone-950/70 border border-stone-800 rounded-2xl p-4 mb-6 text-left space-y-2">
            <div className="flex items-center space-x-2 text-xs text-stone-300 font-semibold">
              <Lock className="w-3.5 h-3.5 text-rose-400" />
              <span>Security Policy Enforced</span>
            </div>
            <p className="text-[11px] text-stone-500 leading-normal">
              No financial data was retrieved. Firestore security rules prevent all unauthorized read and write access to the shared company ledger.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              id="switch-account-btn"
              onClick={handleSwitchAccount}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-md flex items-center justify-center space-x-2"
            >
              <span>Sign In With Approved Partner Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              id="denied-signout-btn"
              onClick={handleSignOut}
              className="w-full py-2.5 px-4 bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-medium rounded-xl transition-colors flex items-center justify-center space-x-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        <p className="text-stone-500 text-xs mt-6 text-center">
          Need access? Contact the primary account owner at <span className="font-mono text-stone-400">bufftough@gmail.com</span>
        </p>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: MAIN PAGE LOGIN SCREEN (Not signed in - "without login nothing shows")
  // =========================================================================
  if (!user) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col justify-between selection:bg-emerald-500/30">
        {/* Subtle decorative background gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none" />

        {/* Minimal Header */}
        <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-stone-900 border border-stone-800 flex items-center justify-center shadow-lg">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <span className="font-bold text-white text-base tracking-tight block">
                Artfulnest Account
              </span>
              <span className="text-[11px] text-stone-400 block">
                Shared Partner Financial Portal
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 text-xs font-mono text-stone-400 bg-stone-900/60 border border-stone-800 px-3 py-1.5 rounded-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>1 USD = ₹{currentRate.toFixed(2)}</span>
          </div>
        </header>

        {/* Central Sign-In Card */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-stone-900/80 border border-stone-800 rounded-3xl p-7 sm:p-9 shadow-2xl backdrop-blur-xl text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-5 shadow-inner">
              <Lock className="w-7 h-7 text-emerald-400" />
            </div>

            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-stone-800/80 border border-stone-700/60 text-emerald-400 text-xs font-semibold mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Restricted Partner Access</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2">
              Sign In with Google
            </h1>

            <p className="text-xs sm:text-sm text-stone-400 mb-6 leading-relaxed">
              Welcome to the shared Artfulnest financial control portal. Please authenticate with your approved Google account to view live revenue, cash balance, expenses, and freelancer salaries.
            </p>

            {/* Google Sign-in CTA */}
            <button
              type="button"
              id="main-google-login-btn"
              onClick={handleSignIn}
              disabled={isSigningIn}
              className="w-full py-3.5 px-5 bg-white hover:bg-stone-100 disabled:opacity-60 disabled:cursor-wait text-stone-950 text-sm font-semibold rounded-2xl transition-all shadow-lg hover:shadow-xl flex items-center justify-center space-x-3 group"
            >
              {/* Google G SVG */}
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{isSigningIn ? 'Opening Google sign-in…' : 'Continue with Google'}</span>
            </button>

            {signInError && (
              <div
                role="alert"
                className="mt-4 text-left text-xs leading-relaxed text-red-300 bg-red-950/40 border border-red-900/60 rounded-xl px-4 py-3"
              >
                {signInError}
              </div>
            )}

            {/* Whitelist and Security Indicators */}
            <div className="mt-7 pt-6 border-t border-stone-800/80 text-left space-y-2.5">
              <div className="flex items-center space-x-2 text-xs text-stone-300 font-semibold">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                <span>Shared Partner Cloud Ledger</span>
              </div>
              <p className="text-[11px] text-stone-500 leading-normal">
                All business partners access and synchronize the same real-time live company dataset stored securely under <span className="font-mono text-stone-400">/company/data</span>.
              </p>
              <div className="flex items-center space-x-1.5 text-[11px] text-stone-500 pt-1">
                <Database className="w-3 h-3 text-stone-400" />
                <span>Protected by Cloud Firestore & Google OAuth whitelist</span>
              </div>
            </div>
          </div>
        </main>

        {/* Minimal Footer */}
        <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 text-center text-xs text-stone-500 border-t border-stone-900">
          <span>Artfulnest Financial Portal • Authorized Partner Access Only</span>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // VIEW 4: AUTHORIZED PARTNER PORTAL (Full Dashboard & Management Tabs)
  // =========================================================================
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col selection:bg-stone-200">
      {/* Navbar with Verified Partner Badge */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        displayCurrency={displayCurrency}
        setDisplayCurrency={setDisplayCurrency}
        rateInfo={rateInfo}
        isRateLoading={isRateLoading}
        onRefreshRate={loadRate}
        onOpenConverter={() => setIsConverterOpen(true)}
        user={user}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* View Switcher */}
        {activeTab === 'dashboard' && (
          <Dashboard
            expenses={expenses}
            invoices={invoices}
            salaries={salaries}
            projectDocuments={projectDocuments}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
            rateInfo={rateInfo}
            onOpenAddExpense={() => setActiveTab('expenses')}
            onOpenAddSalary={() => setActiveTab('salaries')}
            onOpenAddInvoice={() => setActiveTab('billing')}
            onOpenConverter={() => setIsConverterOpen(true)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpenseTracker
            expenses={expenses}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
            onAddExpense={handleAddExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === 'salaries' && (
          <SalariesTracker
            salaries={salaries}
            invoices={invoices}
            expenses={expenses}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
            onAddSalary={handleAddSalary}
            onUpdateSalary={handleUpdateSalary}
            onDeleteSalary={handleDeleteSalary}
            onUpdateInvoice={handleUpdateInvoice}
            onUpdateExpense={handleUpdateExpense}
          />
        )}

        {activeTab === 'billing' && (
          <BillingTracker
            invoices={invoices}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
            onAddInvoice={handleAddInvoice}
            onUpdateInvoice={handleUpdateInvoice}
            onMarkInvoiceAsPaid={handleMarkInvoicePaid}
            onMarkInvoiceAsUnpaid={handleMarkInvoiceUnpaid}
            onDeleteInvoice={handleDeleteInvoice}
          />
        )}

        {activeTab === 'forecast' && (
          <CashFlowForecast
            expenses={expenses}
            invoices={invoices}
            salaries={salaries}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
          />
        )}

        {activeTab === 'reports' && (
          <MonthlyReports
            expenses={expenses}
            invoices={invoices}
            salaries={salaries}
            displayCurrency={displayCurrency}
            usdToInrRate={currentRate}
          />
        )}

        {activeTab === 'estimates-invoices' && (
          <ProjectEstimatesInvoices
            documents={projectDocuments}
            usdToInrRate={currentRate}
            onAddDocument={handleAddProjectDocument}
            onUpdateDocument={handleUpdateProjectDocument}
            onDeleteDocument={handleDeleteProjectDocument}
          />
        )}
      </main>

      {/* Currency Converter Modal */}
      <CurrencyConverterModal
        isOpen={isConverterOpen}
        onClose={() => setIsConverterOpen(false)}
        rateInfo={rateInfo}
        isRateLoading={isRateLoading}
        onRefreshRate={loadRate}
      />

      {/* AI Financial Assistant Chatbot */}
      <FinanceChatbot
        expenses={expenses}
        invoices={invoices}
        salaries={salaries}
        projectDocuments={projectDocuments}
        usdToInrRate={currentRate}
        displayCurrency={displayCurrency}
        userEmail={user.email}
        isOpen={isChatbotOpen}
        onOpen={() => setIsChatbotOpen(true)}
        onClose={() => setIsChatbotOpen(false)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-28 right-5 z-50 bg-stone-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl border border-stone-800 animate-in fade-in slide-in-from-bottom-2 duration-150">
          {toastMessage}
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-stone-400 gap-2">
          <div className="flex items-center space-x-2">
            <span className="font-semibold text-stone-700">Artfulnest Account</span>
            <span>•</span>
            <span>Shared Cloud: /company/data</span>
            <span>•</span>
            <span>Frankfurter Live ECB Rates</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-emerald-700 font-medium">Partner Whitelist Active</span>
            <span>•</span>
            <span>Signed in as {user.email}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
