import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  ImagePlus,
  Loader2,
  ScanLine,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  ProductCategory,
  ProductDraft,
  ProductRecord,
} from '@/src/types/purchase';
import {
  FIELD_LIMITS,
  sanitizeCategory,
  validateProductDraft,
} from '@/src/lib/validation';
import { computeWarrantyEndDate, formatShortDate, getTodayIso } from '@/src/lib/metrics';
import { PRODUCT_ASSET_IMAGES } from '@/src/lib/demoData';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: ProductRecord | null;
  onClose: () => void;
  onSave: (draft: ProductDraft, editingId?: string) => Promise<void>;
}

const IMAGE_PRESETS: Array<{ label: string; path: string }> = [
  { label: 'None', path: '' },
  { label: 'Laptop', path: PRODUCT_ASSET_IMAGES.macbook },
  { label: 'Audio', path: PRODUCT_ASSET_IMAGES.headphones },
  { label: 'Office Chair', path: PRODUCT_ASSET_IMAGES.chair },
  { label: 'Appliance', path: PRODUCT_ASSET_IMAGES.espresso },
  { label: 'Monitor', path: PRODUCT_ASSET_IMAGES.monitor },
  { label: 'Apparel', path: PRODUCT_ASSET_IMAGES.jacket },
];

function createEmptyDraft(): ProductDraft {
  const today = getTodayIso();
  const returnDate = new Date();
  returnDate.setHours(12, 0, 0, 0);
  returnDate.setDate(returnDate.getDate() + 30);
  return {
    name: '',
    category: 'Electronics',
    merchant: '',
    price: '',
    purchaseDate: today,
    warrantyMonths: '12',
    returnDeadline: returnDate.toISOString().slice(0, 10),
    orderNumber: '',
    serialNumber: '',
    notes: '',
    imageUrl: '',
    isDemo: false,
  };
}

export function ProductFormModal({
  open,
  editingProduct,
  onClose,
  onSave,
}: ProductFormModalProps) {
  const [draft, setDraft] = useState<ProductDraft>(createEmptyDraft);
  const [errors, setErrors] = useState<Partial<Record<keyof ProductDraft, string>>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // AI Receipt Scanner state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [receiptText, setReceiptText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanSuccess, setScanSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError('');
    setScanError('');
    setScanSuccess('');
    setReceiptText('');
    setScannerOpen(false);
    if (editingProduct) {
      setDraft({
        name: editingProduct.name,
        category: editingProduct.category,
        merchant: editingProduct.merchant,
        price: String(editingProduct.price),
        purchaseDate: editingProduct.purchaseDate,
        warrantyMonths: String(editingProduct.warrantyMonths),
        returnDeadline: editingProduct.returnDeadline || '',
        orderNumber: editingProduct.orderNumber || '',
        serialNumber: editingProduct.serialNumber || '',
        notes: editingProduct.notes || '',
        imageUrl: editingProduct.imageUrl || '',
        isDemo: editingProduct.isDemo,
      });
    } else {
      setDraft(createEmptyDraft());
    }
  }, [open, editingProduct]);

  const warrantyPreview = useMemo(() => {
    const months = Number(draft.warrantyMonths);
    if (!draft.purchaseDate || !Number.isFinite(months) || months <= 0) {
      return null;
    }
    return computeWarrantyEndDate(draft.purchaseDate, months);
  }, [draft.purchaseDate, draft.warrantyMonths]);

  if (!open) return null;

  const updateField = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const applyExtractedFields = (extracted: Record<string, unknown>) => {
    setDraft((prev) => ({
      ...prev,
      name: typeof extracted.name === 'string' && extracted.name.trim()
        ? extracted.name.trim().slice(0, FIELD_LIMITS.nameMax)
        : prev.name,
      category: sanitizeCategory(extracted.category ?? prev.category),
      merchant: typeof extracted.merchant === 'string' && extracted.merchant.trim()
        ? extracted.merchant.trim().slice(0, FIELD_LIMITS.merchantMax)
        : prev.merchant,
      price: Number.isFinite(Number(extracted.price)) && Number(extracted.price) >= 0
        ? String(extracted.price)
        : prev.price,
      purchaseDate:
        typeof extracted.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(extracted.purchaseDate)
          ? extracted.purchaseDate
          : prev.purchaseDate,
      warrantyMonths:
        Number.isFinite(Number(extracted.warrantyMonths)) && Number(extracted.warrantyMonths) >= 0
          ? String(Math.min(240, Math.round(Number(extracted.warrantyMonths))))
          : prev.warrantyMonths,
      returnDeadline:
        typeof extracted.returnDeadline === 'string' &&
        (extracted.returnDeadline === '' || /^\d{4}-\d{2}-\d{2}$/.test(extracted.returnDeadline))
          ? extracted.returnDeadline
          : prev.returnDeadline,
      orderNumber:
        typeof extracted.orderNumber === 'string'
          ? extracted.orderNumber.trim().slice(0, FIELD_LIMITS.orderNumberMax)
          : prev.orderNumber,
      serialNumber:
        typeof extracted.serialNumber === 'string'
          ? extracted.serialNumber.trim().slice(0, FIELD_LIMITS.serialNumberMax)
          : prev.serialNumber,
      notes:
        typeof extracted.notes === 'string' && extracted.notes.trim()
          ? extracted.notes.trim().slice(0, FIELD_LIMITS.notesMax)
          : prev.notes,
      isDemo: false,
    }));
    setErrors({});
    setScanSuccess('Fields extracted. Review the details below before saving.');
  };

  const callParseApi = async (payload: Record<string, unknown>) => {
    setScanning(true);
    setScanError('');
    setScanSuccess('');
    try {
      const res = await fetch('/api/ai/parse-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, today: getTodayIso() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not extract receipt details.');
      }
      if (!data?.extracted) {
        throw new Error('No details found in the receipt.');
      }
      applyExtractedFields(data.extracted);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Receipt scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleScanText = async () => {
    if (!receiptText.trim()) {
      setScanError('Paste receipt or order confirmation text first.');
      return;
    }
    await callParseApi({ text: receiptText.trim() });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScanError('Upload a PNG, JPEG, or WebP receipt image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setScanError('Image file must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      await callParseApi({
        imageBase64: base64,
        imageMimeType: file.type,
        text: receiptText.trim(),
      });
    };
    reader.onerror = () => setScanError('Failed to read the selected image.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const checked = validateProductDraft(draft);
    if (!checked.valid) {
      setErrors(checked.errors);
      return;
    }

    setSaving(true);
    try {
      await onSave(draft, editingProduct?.id);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <div
        className="fixed inset-0 bg-[#161321]/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] bg-white border border-[#E6E4EC] rounded-2xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EFEDF4] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="product-form-title"
              className="font-display text-[18px] font-semibold text-[#161321]"
            >
              {editingProduct ? 'Edit Product' : 'Add Product'}
            </h2>
            <p className="text-[12px] text-[#615B73] mt-0.5">
              {editingProduct
                ? 'Update purchase pricing, warranty terms, or return deadline.'
                : 'Log a purchase manually or extract fields from a receipt with AI.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#615B73] hover:bg-[#F3F1F7] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          {/* AI Receipt Scanner Toggle */}
          {!editingProduct && (
            <div className="rounded-xl border border-[#E4DBFE] bg-[#F8F6FF] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ScanLine className="w-4 h-4 text-[#6336E5] shrink-0" />
                  <span className="text-[13px] font-semibold text-[#2E1A6B]">
                    AI Receipt Scanner
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen((v) => !v)}
                  className="text-[12px] font-semibold text-[#6336E5] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {scannerOpen ? 'Hide scanner' : 'Auto-fill from receipt'}
                </button>
              </div>

              {scannerOpen && (
                <div className="mt-3 pt-3 border-t border-[#E4DBFE] space-y-3">
                  <textarea
                    rows={3}
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder="Paste order confirmation email or receipt text here..."
                    className="w-full px-3 py-2 text-[13px] text-[#161321] bg-white border border-[#DCD3FA] rounded-lg focus:outline-none focus:border-[#6336E5] resize-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={handleScanText}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {scanning ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                      {scanning ? 'Extracting...' : 'Extract from text'}
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#5127CC] bg-white border border-[#D4C8FA] hover:bg-[#F4F0FF] rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Upload receipt image
                    </button>
                  </div>

                  {scanError && (
                    <p className="text-[12px] text-[#B91C1C] font-medium">{scanError}</p>
                  )}
                  {scanSuccess && (
                    <p className="text-[12px] text-[#15803D] font-medium">{scanSuccess}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-[#B91C1C]">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                maxLength={FIELD_LIMITS.nameMax}
                value={draft.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="e.g., Apple AirPods Pro (2nd Gen)"
                className="w-full h-10 px-3 text-[14px] text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.name && <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="prod-category" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Category *
              </label>
              <select
                id="prod-category"
                value={draft.category}
                onChange={(e) => updateField('category', e.target.value as ProductCategory)}
                className="w-full h-10 px-3 text-[14px] text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5] cursor-pointer"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-merchant" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Merchant / Store *
              </label>
              <input
                id="prod-merchant"
                type="text"
                maxLength={FIELD_LIMITS.merchantMax}
                value={draft.merchant}
                onChange={(e) => updateField('merchant', e.target.value)}
                placeholder="e.g., Amazon, Best Buy, Apple"
                className="w-full h-10 px-3 text-[14px] text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.merchant && (
                <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.merchant}</p>
              )}
            </div>

            <div>
              <label htmlFor="prod-price" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Price *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                max={FIELD_LIMITS.priceMax}
                value={draft.price}
                onChange={(e) => updateField('price', e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-[14px] font-mono tabular-nums text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.price && <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.price}</p>}
            </div>

            <div>
              <label htmlFor="prod-date" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Purchase Date *
              </label>
              <input
                id="prod-date"
                type="date"
                value={draft.purchaseDate}
                onChange={(e) => updateField('purchaseDate', e.target.value)}
                className="w-full h-10 px-3 text-[14px] font-mono text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.purchaseDate && (
                <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.purchaseDate}</p>
              )}
            </div>

            <div>
              <label htmlFor="prod-warranty" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Warranty (months)
              </label>
              <input
                id="prod-warranty"
                type="number"
                min="0"
                max={FIELD_LIMITS.warrantyMax}
                value={draft.warrantyMonths}
                onChange={(e) => updateField('warrantyMonths', e.target.value)}
                placeholder="12"
                className="w-full h-10 px-3 text-[14px] font-mono tabular-nums text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.warrantyMonths ? (
                <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.warrantyMonths}</p>
              ) : warrantyPreview ? (
                <p className="mt-1 text-[11px] text-[#615B73]">
                  Covers through {formatShortDate(warrantyPreview)}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-[#615B73]">Enter 0 for no warranty</p>
              )}
            </div>

            <div>
              <label htmlFor="prod-return" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Return Deadline
              </label>
              <input
                id="prod-return"
                type="date"
                value={draft.returnDeadline}
                onChange={(e) => updateField('returnDeadline', e.target.value)}
                className="w-full h-10 px-3 text-[14px] font-mono text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
              {errors.returnDeadline && (
                <p className="mt-1 text-[12px] text-[#B91C1C]">{errors.returnDeadline}</p>
              )}
            </div>

            <div>
              <label htmlFor="prod-order" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Order Number
              </label>
              <input
                id="prod-order"
                type="text"
                maxLength={FIELD_LIMITS.orderNumberMax}
                value={draft.orderNumber}
                onChange={(e) => updateField('orderNumber', e.target.value)}
                placeholder="Optional"
                className="w-full h-10 px-3 text-[14px] font-mono text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
            </div>

            <div>
              <label htmlFor="prod-serial" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Serial Number
              </label>
              <input
                id="prod-serial"
                type="text"
                maxLength={FIELD_LIMITS.serialNumberMax}
                value={draft.serialNumber}
                onChange={(e) => updateField('serialNumber', e.target.value)}
                placeholder="Optional"
                className="w-full h-10 px-3 text-[14px] font-mono text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prod-notes" className="block text-[13px] font-medium text-[#2D293B] mb-1.5">
                Notes & Warranty Terms
              </label>
              <textarea
                id="prod-notes"
                rows={3}
                maxLength={FIELD_LIMITS.notesMax}
                value={draft.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Add coverage exclusions, extended protection plans, or care notes..."
                className="w-full px-3 py-2 text-[14px] text-[#161321] bg-white border border-[#DCD8E6] rounded-lg focus:outline-none focus:border-[#6336E5] resize-none"
              />
            </div>

            <div className="sm:col-span-2">
              <p className="block text-[13px] font-medium text-[#2D293B] mb-2">
                Thumbnail style
              </p>
              <div className="flex flex-wrap gap-2">
                {IMAGE_PRESETS.map((preset) => {
                  const active = draft.imageUrl === preset.path;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => updateField('imageUrl', preset.path)}
                      className={`px-3 py-1.5 text-[12px] font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#F4F0FF] border-[#6336E5] text-[#5127CC]'
                          : 'bg-white border-[#E6E4EC] text-[#615B73] hover:text-[#161321]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sticky-style footer inside form */}
          <div className="pt-4 border-t border-[#EFEDF4] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-[14px] font-medium text-[#4C475C] border border-[#E6E4EC] hover:bg-[#F7F6FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-[14px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingProduct ? 'Save changes' : 'Save product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
