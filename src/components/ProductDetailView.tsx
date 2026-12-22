import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Mail,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ProductRecord } from '@/src/types/purchase';
import { usePurchases } from '@/src/context/PurchaseContext';
import {
  diffDaysFromToday,
  formatCurrency,
  formatShortDate,
  getReturnInfo,
  getTodayIso,
  getWarrantyInfo,
} from '@/src/lib/metrics';
import { ProductThumbnail } from '@/src/components/ProductThumbnail';

interface ProductDetailViewProps {
  product: ProductRecord;
  onBack: () => void;
  onEdit: (product: ProductRecord) => void;
  onRequestDelete: (product: ProductRecord) => void;
}

export function ProductDetailView({
  product,
  onBack,
  onEdit,
  onRequestDelete,
}: ProductDetailViewProps) {
  const { currency, notify } = usePurchases();
  const today = useMemo(() => getTodayIso(), []);
  const warranty = useMemo(() => getWarrantyInfo(product, today), [product, today]);
  const returnInfo = useMemo(() => getReturnInfo(product, today), [product, today]);

  // AI Email Claim / Return Drafter state
  const [purpose, setPurpose] = useState<'return' | 'warranty'>(
    returnInfo.state === 'upcoming' || returnInfo.state === 'urgent' ? 'return' : 'warranty'
  );
  const [issueDescription, setIssueDescription] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [emailDraft, setEmailDraft] = useState<{ subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const warrantyProgressPct = useMemo(() => {
    if (!warranty.endDate || product.warrantyMonths <= 0) return 0;
    const totalDays = Math.max(1, Math.abs(diffDaysFromToday(warranty.endDate, product.purchaseDate)));
    const elapsedDays = Math.max(0, -diffDaysFromToday(product.purchaseDate, today));
    return Math.min(100, Math.round((elapsedDays / totalDays) * 100));
  }, [product.purchaseDate, product.warrantyMonths, today, warranty.endDate]);

  const handleGenerateDraft = async () => {
    setDrafting(true);
    setDraftError('');
    setEmailDraft(null);
    setCopied(false);
    try {
      const res = await fetch('/api/ai/claim-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product,
          purpose,
          issueDescription,
          currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not draft email.');
      }
      setEmailDraft(data.draft);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Failed to generate draft.');
    } finally {
      setDrafting(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!emailDraft) return;
    const text = `Subject: ${emailDraft.subject}\n\n${emailDraft.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      notify('Draft copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Could not copy automatically. Select the text to copy.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[14px] font-medium text-[#4C475C] hover:text-[#161321] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Products
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#5127CC] bg-[#F4F0FF] hover:bg-[#EBE4FF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-4 h-4" />
            Edit product
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(product)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#B91C1C] bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Hero Split: Image + Core Info */}
      <div className="bg-white border border-[#E6E4EC] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-5 bg-[#ECEEF2] flex items-center justify-center min-h-[240px]">
          <ProductThumbnail
            src={product.imageUrl}
            alt={product.name}
            category={product.category}
            className="w-full h-full min-h-[240px] md:min-h-[300px] border-0 rounded-none"
            iconClassName="w-16 h-16"
          />
        </div>

        <div className="md:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-[13px] text-[#615B73]">
              {product.category}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              {product.merchant}
              {product.isDemo && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#6336E5] font-medium">Demo sample</span>
                </>
              )}
            </p>
            <h1 className="mt-2 font-display text-[28px] font-bold tracking-tight text-[#161321] leading-tight">
              {product.name}
            </h1>
            <p className="mt-3 font-mono text-[26px] font-semibold text-[#161321] tabular-nums">
              {formatCurrency(product.price, currency)}
            </p>
            {product.notes && (
              <p className="mt-4 text-[14px] text-[#4C475C] leading-relaxed max-w-xl">
                {product.notes}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-5 border-t border-[#EFEDF4] text-[13px]">
            <div>
              <dt className="text-[#615B73]">Purchased</dt>
              <dd className="mt-1 font-mono font-medium text-[#161321] tabular-nums">
                {formatShortDate(product.purchaseDate)}
              </dd>
            </div>
            <div>
              <dt className="text-[#615B73]">Order Number</dt>
              <dd className="mt-1 font-mono font-medium text-[#161321] break-all">
                {product.orderNumber || '—'}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-[#615B73]">Serial Number</dt>
              <dd className="mt-1 font-mono font-medium text-[#161321] break-all">
                {product.serialNumber || '—'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Coverage & Return Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Warranty Timeline */}
        <div className="bg-white border border-[#E6E4EC] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                Warranty Coverage
              </h2>
              <p className="text-[13px] text-[#615B73] mt-0.5">
                {product.warrantyMonths > 0
                  ? `${product.warrantyMonths}-month term from purchase date`
                  : 'No warranty recorded for this item'}
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-[#6336E5] shrink-0" />
          </div>

          <div className="pt-1">
            <div className="flex items-baseline justify-between gap-2 text-[13px] mb-2">
              <span
                className={`font-semibold ${
                  warranty.state === 'active'
                    ? 'text-[#15803D]'
                    : warranty.state === 'expiring'
                      ? 'text-[#B45309]'
                      : warranty.state === 'expired'
                        ? 'text-[#B91C1C]'
                        : 'text-[#615B73]'
                }`}
              >
                {warranty.label}
              </span>
              {warranty.endDate && (
                <span className="font-mono text-[12px] text-[#615B73] tabular-nums">
                  {warrantyProgressPct}% elapsed
                </span>
              )}
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#F1EFF6] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${warrantyProgressPct}%`,
                  backgroundColor:
                    warranty.state === 'expired'
                      ? '#B91C1C'
                      : warranty.state === 'expiring'
                        ? '#D97706'
                        : '#6336E5',
                }}
              />
            </div>
            {warranty.endDate && (
              <div className="mt-2 flex items-center justify-between text-[12px] text-[#615B73] font-mono tabular-nums">
                <span>Start {formatShortDate(product.purchaseDate)}</span>
                <span>End {formatShortDate(warranty.endDate)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Return Deadline Summary */}
        <div className="bg-white border border-[#E6E4EC] rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#161321]">
              Return Window
            </h2>
            <p className="text-[13px] text-[#615B73] mt-0.5">
              Merchant eligibility deadline for returns or exchanges
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-mono text-[24px] font-semibold text-[#161321] tabular-nums">
              {product.returnDeadline ? formatShortDate(product.returnDeadline) : 'Not set'}
            </p>
            <p
              className={`text-[14px] font-medium ${
                returnInfo.state === 'urgent'
                  ? 'text-[#B45309]'
                  : returnInfo.state === 'upcoming'
                    ? 'text-[#15803D]'
                    : 'text-[#615B73]'
              }`}
            >
              {returnInfo.label}
            </p>
          </div>

          <p className="text-[12px] text-[#615B73]">
            Need to adjust the return window? Use Edit product above to update dates at any time.
          </p>
        </div>
      </div>

      {/* AI Claim / Return Email Assistant */}
      <div className="bg-white border border-[#E6E4EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#161321]">
              AI Support Email Drafter
            </h2>
            <p className="text-[13px] text-[#615B73] mt-0.5">
              Generate a ready-to-send return request or warranty claim pre-filled with this product’s details.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F2F8] rounded-lg">
            <button
              type="button"
              onClick={() => setPurpose('return')}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                purpose === 'return'
                  ? 'bg-white text-[#161321] shadow-sm'
                  : 'text-[#615B73] hover:text-[#161321]'
              }`}
            >
              Return request
            </button>
            <button
              type="button"
              onClick={() => setPurpose('warranty')}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                purpose === 'warranty'
                  ? 'bg-white text-[#161321] shadow-sm'
                  : 'text-[#615B73] hover:text-[#161321]'
              }`}
            >
              Warranty claim
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={issueDescription}
            onChange={(e) => setIssueDescription(e.target.value)}
            placeholder={
              purpose === 'warranty'
                ? 'Describe the defect or issue (e.g., battery drains in 1 hour)...'
                : 'Optional reason for return (e.g., size mismatch, unused in box)...'
            }
            className="flex-1 h-10 px-3.5 text-[14px] text-[#161321] bg-[#F7F6FA] border border-[#E6E4EC] rounded-lg focus:outline-none focus:border-[#6336E5] focus:bg-white"
          />
          <button
            type="button"
            disabled={drafting}
            onClick={handleGenerateDraft}
            className="h-10 px-4 inline-flex items-center justify-center gap-2 text-[14px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {drafting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            {drafting ? 'Drafting...' : 'Draft email'}
          </button>
        </div>

        {draftError && (
          <p className="text-[13px] text-[#B91C1C] font-medium">{draftError}</p>
        )}

        {emailDraft && (
          <div className="mt-2 pt-4 border-t border-[#EFEDF4] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[14px] font-semibold text-[#161321]">
                Subject: {emailDraft.subject}
              </p>
              <button
                type="button"
                onClick={handleCopyDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#5127CC] bg-[#F4F0FF] hover:bg-[#EBE4FF] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy email'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-[14px] text-[#2D293B] bg-[#F7F6FA] border border-[#EFEDF4] rounded-xl p-4 leading-relaxed">
              {emailDraft.body}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
