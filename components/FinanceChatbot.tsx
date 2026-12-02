'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import {
  MessageSquareText,
  X,
  SendHorizontal,
  RotateCcw,
  Copy,
  Check,
  ArrowUpRight,
  Square,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  Expense,
  Invoice,
  SalaryPayment,
  ProjectDocument,
  Currency,
} from '@/lib/types';
import { buildFinancialContext } from '@/lib/financeContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  error?: boolean;
}

interface FinanceChatbotProps {
  expenses: Expense[];
  invoices: Invoice[];
  salaries: SalaryPayment[];
  projectDocuments: ProjectDocument[];
  usdToInrRate: number;
  displayCurrency: Currency;
  userEmail: string | null;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  'Give me a complete report on this month’s payments, who paid for which expenses, and how much goes to each partner.',
  'Look at all expenses and break down who paid for what and who needs reimbursement.',
  'Suppose we receive $6,000 this month: deduct unused expenses first, then split the net profit 20/20/30/30 across Neha, Raj, Prateek, and Sidhu.',
  'Summarize all unpaid/overdue invoices and compare total payouts already paid to each partner.',
];

export const FinanceChatbot: React.FC<FinanceChatbotProps> = ({
  expenses,
  invoices,
  salaries,
  projectDocuments,
  usdToInrRate,
  displayCurrency,
  userEmail,
  isOpen,
  onOpen,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const msgCounterRef = useRef(0);

  const financialContext = useMemo(() => {
    return buildFinancialContext({
      expenses,
      invoices,
      salaries,
      projectDocuments,
      usdToInrRate,
      displayCurrency,
      currentUserEmail: userEmail,
    });
  }, [
    expenses,
    invoices,
    salaries,
    projectDocuments,
    usdToInrRate,
    displayCurrency,
    userEmail,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleClearChat = () => {
    handleStopStreaming();
    setMessages([]);
    setInput('');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const promptText = (textOverride ?? input).trim();
    if (!promptText || isStreaming) return;

    msgCounterRef.current += 1;
    const userMsg: ChatMessage = {
      id: `u_${msgCounterRef.current}`,
      role: 'user',
      text: promptText,
    };

    msgCounterRef.current += 1;
    const assistantMsgId = `m_${msgCounterRef.current}`;
    const placeholderAssistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'model',
      text: '',
    };

    const nextHistory = [...messages.filter((m) => !m.error), userMsg];
    setMessages([...nextHistory, placeholderAssistantMsg]);
    if (!textOverride) {
      setInput('');
    }
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          financialContext,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || `Request failed (${res.status})`);
      }

      if (!res.body) {
        throw new Error('No response stream received.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, text: m.text + chunk } : m))
          );
        }
      }

      const remaining = decoder.decode();
      if (remaining) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, text: m.text + remaining } : m))
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      const errMessage = err?.message || 'Unable to generate report right now.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, text: errMessage, error: true }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <>
      {/* Floating Trigger Button (visible when drawer is closed) */}
      {!isOpen && (
        <button
          type="button"
          id="open-finance-chatbot-btn"
          onClick={onOpen}
          className="no-print fixed bottom-16 right-5 z-40 flex items-center space-x-2 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-xl shadow-lg border border-stone-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <MessageSquareText className="w-4 h-4 text-emerald-400" />
          <span>Finance Assistant</span>
        </button>
      )}

      {/* Slide-Over Financial Assistant Drawer */}
      <AnimatePresence>
        {isOpen && (
          <div className="no-print fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              className="fixed inset-0 bg-stone-900/25 backdrop-blur-[1px]"
            />

            <motion.aside
              id="finance-chatbot-drawer"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-xl h-full bg-white border-l border-stone-200 shadow-2xl flex flex-col"
            >
              {/* Drawer Header */}
              <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-4 shrink-0 bg-white">
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <MessageSquareText className="w-4 h-4 text-stone-900 shrink-0" />
                    <h2 className="text-sm font-bold text-stone-900 tracking-tight truncate">
                      Financial Assistant
                    </h2>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5 font-mono tabular-nums truncate">
                    Live tracker context · 1 USD = ₹{usdToInrRate.toFixed(2)}
                  </p>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      id="clear-chat-btn"
                      onClick={handleClearChat}
                      className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap"
                      title="Start a fresh conversation"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>New Chat</span>
                    </button>
                  )}
                  <button
                    type="button"
                    id="close-finance-chatbot-btn"
                    onClick={onClose}
                    className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors"
                    aria-label="Close Financial Assistant"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Quiet Live Data Summary Strip */}
              <div className="px-5 py-2 bg-stone-50 border-b border-stone-200 text-[11px] text-stone-600 flex items-center gap-2 overflow-x-auto whitespace-nowrap shrink-0 font-mono tabular-nums">
                <span>{expenses.length} expenses</span>
                <span aria-hidden="true">·</span>
                <span>{invoices.length} invoices</span>
                <span aria-hidden="true">·</span>
                <span>{salaries.length} payouts</span>
                <span aria-hidden="true">·</span>
                <span>{projectDocuments.length} estimates/docs</span>
              </div>

              {/* Messages Viewport */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-white">
                {messages.length === 0 ? (
                  <div className="space-y-5 pt-2">
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold text-stone-900">
                        Ask anything about your expenses, invoices, or partner splits
                      </h3>
                      <p className="text-xs text-stone-500 leading-relaxed">
                        Connected directly to your live Expenses, Billing, Salaries, and Estimates &amp; Invoices records. Enter an expected payment amount for the month to get an instant expense audit, reimbursement list, and 20/20/30/30 payout breakdown.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                        Suggested Reports
                      </p>
                      <div className="space-y-2">
                        {STARTER_PROMPTS.map((prompt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => sendMessage(prompt)}
                            className="w-full text-left p-3 rounded-xl border border-stone-200 bg-stone-50/70 hover:bg-stone-100/80 hover:border-stone-300 transition-colors flex items-start justify-between gap-3 group cursor-pointer"
                          >
                            <span className="text-xs text-stone-800 leading-relaxed">
                              {prompt}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-stone-800 shrink-0 mt-0.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    if (msg.role === 'user') {
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="bg-stone-900 text-white rounded-xl px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed max-w-[85%] whitespace-pre-wrap">
                            {msg.text}
                          </div>
                        </div>
                      );
                    }

                    if (msg.error) {
                      return (
                        <div
                          key={msg.id}
                          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start justify-between gap-3"
                        >
                          <div className="flex items-start space-x-2">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>{msg.text}</span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className="rounded-xl border border-stone-200 bg-stone-50/60 px-4 py-3.5 text-xs sm:text-[13px] text-stone-800"
                      >
                        {msg.text ? (
                          <div className="markdown-body">
                            <Markdown>{msg.text}</Markdown>
                          </div>
                        ) : (
                          <div className="flex items-center space-x-2 text-stone-500 text-xs py-1">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Analyzing tracker records...</span>
                          </div>
                        )}

                        {msg.text && !isStreaming && (
                          <div className="mt-3 pt-2 border-t border-stone-200/80 flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.text)}
                              className="flex items-center space-x-1 px-2 py-1 text-[11px] font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-200/50 rounded-md transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-700">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy report</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Footer */}
              <div className="p-4 border-t border-stone-200 bg-white shrink-0">
                <div className="flex items-end gap-2 bg-stone-50 border border-stone-200 rounded-xl p-2 focus-within:bg-white focus-within:border-stone-400 focus-within:ring-1 focus-within:ring-stone-900/10 transition-colors">
                  <textarea
                    ref={inputRef}
                    id="finance-chat-input"
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="e.g. This month we are getting $5,500 — check who paid what in expenses and calculate partner payouts..."
                    className="flex-1 bg-transparent resize-none text-xs sm:text-[13px] text-stone-900 placeholder:text-stone-400 focus:outline-none px-1.5 py-1"
                  />
                  {isStreaming ? (
                    <button
                      type="button"
                      id="stop-finance-chat-btn"
                      onClick={handleStopStreaming}
                      className="p-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors shrink-0"
                      title="Stop generating"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="send-finance-chat-btn"
                      onClick={() => sendMessage()}
                      disabled={!input.trim()}
                      className="p-2.5 bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white rounded-lg transition-colors shrink-0"
                      title="Send message"
                    >
                      <SendHorizontal className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-400 px-1">
                  <span>Enter to send · Shift+Enter for new line</span>
                  <span>Esc to close</span>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
