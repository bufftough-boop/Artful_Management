'use client';

import React, { useState } from 'react';
import { X, ArrowRightLeft, RefreshCw, Check, Copy } from 'lucide-react';
import { ExchangeRateInfo } from '@/lib/types';
import { convertCurrency, formatCurrency } from '@/lib/currency';

interface CurrencyConverterModalProps {
  isOpen: boolean;
  onClose: () => void;
  rateInfo: ExchangeRateInfo | null;
  isRateLoading: boolean;
  onRefreshRate: () => void;
}

export const CurrencyConverterModal: React.FC<CurrencyConverterModalProps> = ({
  isOpen,
  onClose,
  rateInfo,
  isRateLoading,
  onRefreshRate,
}) => {
  const currentRate = rateInfo?.rates?.INR ?? 84.5;
  const [direction, setDirection] = useState<'USD_TO_INR' | 'INR_TO_USD'>('USD_TO_INR');
  const [amountInput, setAmountInput] = useState<string>('1000');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const numAmount = parseFloat(amountInput) || 0;
  const convertedValue =
    direction === 'USD_TO_INR'
      ? convertCurrency(numAmount, 'USD', 'INR', currentRate)
      : convertCurrency(numAmount, 'INR', 'USD', currentRate);

  const handleCopy = () => {
    const formatted =
      direction === 'USD_TO_INR'
        ? formatCurrency(convertedValue, 'INR')
        : formatCurrency(convertedValue, 'USD');
    navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleDirection = () => {
    setDirection((prev) => (prev === 'USD_TO_INR' ? 'INR_TO_USD' : 'USD_TO_INR'));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        id="converter-modal-card"
        className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 bg-stone-50/50">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center">
              <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-semibold text-stone-900 text-sm sm:text-base">
                Frankfurter Currency Converter
              </h3>
              <p className="text-xs text-stone-500">Live European Central Bank rates</p>
            </div>
          </div>
          <button
            type="button"
            id="close-converter-modal"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Rate status badge */}
          <div className="flex items-center justify-between p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-600">
            <div>
              <span className="font-medium text-stone-900">1 USD = ₹{currentRate.toFixed(2)}</span>
              <span className="text-stone-400 mx-1.5">|</span>
              <span className="text-stone-500">1 INR = ${(1 / currentRate).toFixed(4)}</span>
            </div>
            <button
              type="button"
              id="refresh-frankfurter-btn"
              onClick={onRefreshRate}
              disabled={isRateLoading}
              className="flex items-center space-x-1 text-emerald-700 hover:text-emerald-800 font-medium text-xs disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRateLoading ? 'animate-spin' : ''}`}
              />
              <span>{isRateLoading ? 'Fetching...' : 'Refresh'}</span>
            </button>
          </div>

          {/* Direction toggle & Inputs */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {direction === 'USD_TO_INR' ? 'You convert (USD $)' : 'You convert (INR ₹)'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 font-semibold text-sm">
                  {direction === 'USD_TO_INR' ? '$' : '₹'}
                </div>
                <input
                  type="number"
                  id="converter-input-amount"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 font-semibold text-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900 transition-all"
                  placeholder="0.00"
                  min="0"
                  step="any"
                />
              </div>
            </div>

            {/* Swap Button */}
            <div className="flex justify-center">
              <button
                type="button"
                id="swap-currency-direction-btn"
                onClick={toggleDirection}
                className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-full border border-stone-200 shadow-xs transition-colors"
                title="Switch conversion direction"
              >
                <ArrowRightLeft className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                {direction === 'USD_TO_INR' ? 'Converted result (INR ₹)' : 'Converted result (USD $)'}
              </label>
              <div className="flex items-center justify-between p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                <span className="text-xl sm:text-2xl font-bold text-emerald-950 font-mono">
                  {direction === 'USD_TO_INR'
                    ? formatCurrency(convertedValue, 'INR')
                    : formatCurrency(convertedValue, 'USD')}
                </span>
                <button
                  type="button"
                  id="copy-converted-value-btn"
                  onClick={handleCopy}
                  className="flex items-center space-x-1 px-2.5 py-1.5 bg-white text-stone-700 text-xs font-medium rounded-lg border border-emerald-200 hover:bg-emerald-50 transition-colors shadow-xs"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-stone-500" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Quick presets */}
          <div>
            <span className="block text-xs font-medium text-stone-500 mb-2">
              Quick presets:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {direction === 'USD_TO_INR'
                ? ['50', '250', '500', '1000', '2500', '5000'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountInput(val)}
                      className="px-2.5 py-1 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg transition-colors"
                    >
                      ${val}
                    </button>
                  ))
                : ['5000', '15000', '50000', '100000', '250000'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmountInput(val)}
                      className="px-2.5 py-1 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg transition-colors"
                    >
                      ₹{val}
                    </button>
                  ))}
            </div>
          </div>

          <div className="text-[11px] text-stone-400 border-t border-stone-100 pt-3">
            Source: Frankfurter API (European Central Bank Reference Rates). Updated for {rateInfo?.date || 'latest available date'}.
          </div>
        </div>
      </div>
    </div>
  );
};
