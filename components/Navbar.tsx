'use client';

import React from 'react';
import {
  DollarSign,
  TrendingUp,
  Receipt,
  FileSpreadsheet,
  CalendarCheck,
  RefreshCw,
  LogIn,
  LogOut,
  User as UserIcon,
  Sparkles,
  Users,
  Briefcase,
  FileText,
} from 'lucide-react';
import { Currency, ExchangeRateInfo } from '@/lib/types';
import { formatCurrency } from '@/lib/currency';
import { User } from 'firebase/auth';

export type AppTab =
  | 'dashboard'
  | 'expenses'
  | 'salaries'
  | 'billing'
  | 'forecast'
  | 'reports'
  | 'estimates-invoices';

interface NavbarProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  displayCurrency: Currency;
  setDisplayCurrency: (c: Currency) => void;
  rateInfo: ExchangeRateInfo | null;
  isRateLoading: boolean;
  onRefreshRate: () => void;
  onOpenConverter: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  displayCurrency,
  setDisplayCurrency,
  rateInfo,
  isRateLoading,
  onRefreshRate,
  onOpenConverter,
  user,
  onSignIn,
  onSignOut,
}) => {
  const currentRate = rateInfo?.rates?.INR ?? 84.5;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top bar: Brand, Rate Ticker, Currency Toggle, User Auth */}
        <div className="flex items-center justify-between h-16 border-b border-stone-100 sm:border-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-semibold text-lg shadow-sm">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-stone-900 text-base sm:text-lg tracking-tight">
                  Artfulnest Account
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full">
                  Shared Partner Cloud
                </span>
              </div>
              <p className="text-xs text-stone-500 hidden md:block">
                Artfulnest shared partner financial control
              </p>
            </div>
          </div>

          {/* Center / Right controls */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* Frankfurter Live Rate Pill */}
            <div
              id="live-rate-pill"
              className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              onClick={onOpenConverter}
              title="Click to open USD/INR Converter"
            >
              <span className="text-stone-500 font-medium">1 USD =</span>
              <span className="font-semibold text-stone-900">
                ₹{currentRate.toFixed(2)}
              </span>
              <button
                type="button"
                id="refresh-rate-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onRefreshRate();
                }}
                disabled={isRateLoading}
                className="p-0.5 text-stone-400 hover:text-stone-700 disabled:opacity-50 ml-0.5"
                title="Refresh rate from Frankfurter API"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRateLoading ? 'animate-spin text-emerald-600' : ''}`}
                />
              </button>
            </div>

            {/* Display Currency Toggle */}
            <div className="flex items-center bg-stone-100 p-0.5 rounded-lg border border-stone-200">
              <button
                type="button"
                id="currency-usd-toggle"
                onClick={() => setDisplayCurrency('USD')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                  displayCurrency === 'USD'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                $ USD
              </button>
              <button
                type="button"
                id="currency-inr-toggle"
                onClick={() => setDisplayCurrency('INR')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                  displayCurrency === 'INR'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                ₹ INR
              </button>
            </div>

            {/* Auth / Account Profile */}
            {user ? (
              <div className="flex items-center space-x-2 pl-1">
                <div
                  className="flex items-center space-x-1.5 px-2 py-1 bg-stone-100 border border-stone-200 rounded-lg text-xs"
                  title={`Signed in as ${user.email}`}
                >
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    {user.email ? user.email[0].toUpperCase() : 'P'}
                  </div>
                  <span className="hidden md:inline-block font-mono text-[11px] text-stone-700 max-w-[130px] truncate">
                    {user.email}
                  </span>
                </div>
                <button
                  type="button"
                  id="signout-button"
                  onClick={onSignOut}
                  className="flex items-center space-x-1 px-2.5 py-1.5 text-xs text-stone-600 hover:text-rose-700 hover:bg-stone-100 rounded-lg transition-colors"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="google-signin-button"
                onClick={onSignIn}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium rounded-lg shadow-xs transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex space-x-1.5 sm:space-x-2 py-2 overflow-x-auto scrollbar-none border-t border-stone-100">
          <button
            type="button"
            id="tab-dashboard"
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'dashboard'
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-semibold'
                : 'bg-blue-50/70 text-blue-900 hover:bg-blue-100 border-blue-200/70'
            }`}
          >
            <TrendingUp className={`w-4 h-4 ${activeTab === 'dashboard' ? 'text-white' : 'text-blue-600'}`} />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            id="tab-expenses"
            onClick={() => setActiveTab('expenses')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'expenses'
                ? 'bg-rose-600 text-white border-rose-600 shadow-xs font-semibold'
                : 'bg-rose-50/70 text-rose-900 hover:bg-rose-100 border-rose-200/70'
            }`}
          >
            <Receipt className={`w-4 h-4 ${activeTab === 'expenses' ? 'text-white' : 'text-rose-600'}`} />
            <span>Expense Tracker</span>
          </button>

          <button
            type="button"
            id="tab-salaries"
            onClick={() => setActiveTab('salaries')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'salaries'
                ? 'bg-amber-600 text-white border-amber-600 shadow-xs font-semibold'
                : 'bg-amber-50/70 text-amber-900 hover:bg-amber-100 border-amber-200/70'
            }`}
          >
            <Users className={`w-4 h-4 ${activeTab === 'salaries' ? 'text-white' : 'text-amber-600'}`} />
            <span>Salaries</span>
          </button>

          <button
            type="button"
            id="tab-billing"
            onClick={() => setActiveTab('billing')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'billing'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs font-semibold'
                : 'bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 border-emerald-200/70'
            }`}
          >
            <Briefcase className={`w-4 h-4 ${activeTab === 'billing' ? 'text-white' : 'text-emerald-600'}`} />
            <span>Billing</span>
          </button>

          <button
            type="button"
            id="tab-forecast"
            onClick={() => setActiveTab('forecast')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'forecast'
                ? 'bg-violet-600 text-white border-violet-600 shadow-xs font-semibold'
                : 'bg-violet-50/70 text-violet-900 hover:bg-violet-100 border-violet-200/70'
            }`}
          >
            <CalendarCheck className={`w-4 h-4 ${activeTab === 'forecast' ? 'text-white' : 'text-violet-600'}`} />
            <span>Cash Flow Forecast</span>
          </button>

          <button
            type="button"
            id="tab-reports"
            onClick={() => setActiveTab('reports')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'reports'
                ? 'bg-teal-600 text-white border-teal-600 shadow-xs font-semibold'
                : 'bg-teal-50/70 text-teal-900 hover:bg-teal-100 border-teal-200/70'
            }`}
          >
            <FileSpreadsheet className={`w-4 h-4 ${activeTab === 'reports' ? 'text-white' : 'text-teal-600'}`} />
            <span>Monthly Reports</span>
          </button>

          <button
            type="button"
            id="tab-estimates-invoices"
            onClick={() => setActiveTab('estimates-invoices')}
            className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all border ${
              activeTab === 'estimates-invoices'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs font-semibold'
                : 'bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100 border-indigo-200/70'
            }`}
          >
            <FileText className={`w-4 h-4 ${activeTab === 'estimates-invoices' ? 'text-white' : 'text-indigo-600'}`} />
            <span>Estimates &amp; Invoices</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
