import {
  CURRENCY_OPTIONS,
  CurrencyCode,
  PRODUCT_CATEGORIES,
  ProductCategory,
  ProductDraft,
  ProductRecord,
} from '@/src/types/purchase';

// Exact constraints mirrored verbatim from firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idMax: 128,
  nameMin: 1,
  nameMax: 120,
  merchantMin: 1,
  merchantMax: 80,
  priceMin: 0,
  priceMax: 10_000_000,
  warrantyMin: 0,
  warrantyMax: 240,
  orderNumberMax: 60,
  serialNumberMax: 80,
  notesMax: 1000,
  imageUrlMax: 300,
  displayNameMax: 100,
  photoUrlMax: 500,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const OPTIONAL_DATE_PATTERN = /^$|^\d{4}-\d{2}-\d{2}$/;
export const IMAGE_PATH_PATTERN = /^\/src\/assets\/images\/[a-zA-Z0-9_\-\.]+$/;

export function generateSafeId(prefix = 'prod'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, FIELD_LIMITS.idMax);
}

export function sanitizeCategory(input: unknown): ProductCategory {
  if (typeof input === 'string' && (PRODUCT_CATEGORIES as readonly string[]).includes(input)) {
    return input as ProductCategory;
  }
  return 'Other';
}

export function sanitizeCurrency(input: unknown): CurrencyCode {
  if (typeof input === 'string' && (CURRENCY_OPTIONS as readonly string[]).includes(input)) {
    return input as CurrencyCode;
  }
  return 'USD';
}

export function sanitizeImagePath(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim().slice(0, FIELD_LIMITS.imageUrlMax);
  if (trimmed === '' || IMAGE_PATH_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function validateProductDraft(draft: ProductDraft): {
  valid: boolean;
  errors: Partial<Record<keyof ProductDraft, string>>;
  sanitized?: Omit<ProductRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;
} {
  const errors: Partial<Record<keyof ProductDraft, string>> = {};

  const name = draft.name.trim().slice(0, FIELD_LIMITS.nameMax);
  if (name.length < FIELD_LIMITS.nameMin) {
    errors.name = 'Product name is required.';
  }

  const merchant = draft.merchant.trim().slice(0, FIELD_LIMITS.merchantMax);
  if (merchant.length < FIELD_LIMITS.merchantMin) {
    errors.merchant = 'Merchant or store name is required.';
  }

  const parsedPrice = Number(draft.price);
  if (draft.price.trim() === '' || !Number.isFinite(parsedPrice)) {
    errors.price = 'Enter a valid numeric price.';
  } else if (parsedPrice < FIELD_LIMITS.priceMin || parsedPrice > FIELD_LIMITS.priceMax) {
    errors.price = `Price must be between 0 and ${FIELD_LIMITS.priceMax.toLocaleString()}.`;
  }

  const purchaseDate = draft.purchaseDate.trim();
  if (!DATE_PATTERN.test(purchaseDate)) {
    errors.purchaseDate = 'Use a valid date (YYYY-MM-DD).';
  }

  const parsedWarranty = draft.warrantyMonths.trim() === '' ? 0 : Number(draft.warrantyMonths);
  if (!Number.isFinite(parsedWarranty) || parsedWarranty < FIELD_LIMITS.warrantyMin || parsedWarranty > FIELD_LIMITS.warrantyMax) {
    errors.warrantyMonths = `Warranty must be between 0 and ${FIELD_LIMITS.warrantyMax} months.`;
  }

  const returnDeadline = draft.returnDeadline.trim();
  if (!OPTIONAL_DATE_PATTERN.test(returnDeadline)) {
    errors.returnDeadline = 'Use a valid date (YYYY-MM-DD) or leave blank.';
  } else if (returnDeadline && DATE_PATTERN.test(purchaseDate) && returnDeadline < purchaseDate) {
    errors.returnDeadline = 'Return deadline cannot be earlier than purchase date.';
  }

  if (draft.orderNumber.trim().length > FIELD_LIMITS.orderNumberMax) {
    errors.orderNumber = `Max ${FIELD_LIMITS.orderNumberMax} characters.`;
  }

  if (draft.serialNumber.trim().length > FIELD_LIMITS.serialNumberMax) {
    errors.serialNumber = `Max ${FIELD_LIMITS.serialNumberMax} characters.`;
  }

  if (draft.notes.trim().length > FIELD_LIMITS.notesMax) {
    errors.notes = `Max ${FIELD_LIMITS.notesMax} characters.`;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      name,
      category: sanitizeCategory(draft.category),
      merchant,
      price: Math.round(parsedPrice * 100) / 100,
      purchaseDate,
      warrantyMonths: Math.round(parsedWarranty),
      returnDeadline,
      orderNumber: draft.orderNumber.trim().slice(0, FIELD_LIMITS.orderNumberMax),
      serialNumber: draft.serialNumber.trim().slice(0, FIELD_LIMITS.serialNumberMax),
      notes: draft.notes.trim().slice(0, FIELD_LIMITS.notesMax),
      imageUrl: sanitizeImagePath(draft.imageUrl),
      isDemo: Boolean(draft.isDemo),
    },
  };
}
