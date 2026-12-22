import React, { useMemo, useState } from 'react';
import { ArrowUp, Loader2, RotateCcw } from 'lucide-react';
import { usePurchases } from '@/src/context/PurchaseContext';
import { calculateDashboardStats, formatCurrency, getTodayIso } from '@/src/lib/metrics';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
}

const SUGGESTED_PROMPTS = [
  'Which return deadlines are coming up soonest?',
  'Summarize my spending breakdown by category.',
  'Which items are currently out of warranty or expiring soon?',
  'What are my top 3 largest purchases and their protection terms?',
];

export function AssistantView() {
  const { products, currency } = usePurchases();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const today = useMemo(() => getTodayIso(), []);
  const stats = useMemo(() => calculateDashboardStats(products, today), [products, today]);

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || busy) return;

    const userMsg: Message = { id: Date.now(), role: 'user', content: question };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          products,
          currency,
          today,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not reach KEEPly AI.');
      }
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', content: String(data.answer || '') },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Unable to answer right now.',
          error: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <div className="bg-white border border-[#E6E4EC] rounded-2xl overflow-hidden flex flex-col min-h-[560px] max-h-[calc(100vh-140px)]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#EFEDF4] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-[17px] font-semibold text-[#161321]">
            Purchase Assistant
          </h2>
          <p className="text-[12px] text-[#615B73] mt-0.5 tabular-nums">
            Analyzing {products.length} {products.length === 1 ? 'record' : 'records'} ·{' '}
            {formatCurrency(stats.totalSpent, currency)} total spent
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#615B73] hover:text-[#161321] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {/* Conversation Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto py-8 text-center space-y-6">
            <div>
              <h3 className="font-display text-[22px] font-semibold text-[#161321] tracking-tight">
                Ask anything about your purchases
              </h3>
              <p className="mt-2 text-[14px] text-[#615B73] leading-relaxed">
                Get instant answers calculated directly from your tracked products,
                spending history, warranty dates, and return windows.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  className="p-3.5 rounded-xl border border-[#E6E4EC] hover:border-[#C5B4FA] hover:bg-[#FAF8FF] text-[13px] font-medium text-[#2D293B] transition-colors cursor-pointer text-left leading-snug"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#6336E5] text-white'
                      : msg.error
                        ? 'bg-red-50 border border-red-200 text-[#B91C1C]'
                        : 'bg-[#F7F6FA] border border-[#EFEDF4] text-[#161321]'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#F7F6FA] border border-[#EFEDF4] text-[13px] text-[#615B73]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#6336E5]" />
                  Analyzing your purchase records...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-[#EFEDF4] bg-[#FAF9FC] shrink-0"
      >
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about spending, warranties, or return deadlines..."
            disabled={busy}
            className="flex-1 h-11 px-4 text-[14px] text-[#161321] placeholder:text-[#8E889F] bg-white border border-[#DCD8E6] rounded-xl focus:outline-none focus:border-[#6336E5]"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send question"
            className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-[#6336E5] hover:bg-[#5127CC] text-white transition-colors cursor-pointer disabled:opacity-45 shrink-0"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
}
