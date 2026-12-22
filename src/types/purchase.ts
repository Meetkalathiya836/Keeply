export const PRODUCT_CATEGORIES = [
  'Electronics',
  'Audio',
  'Office',
  'Home & Kitchen',
  'Apparel',
  'Accessories',
  'Fitness',
  'Other',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'] as const;
export type CurrencyCode = (typeof CURRENCY_OPTIONS)[number];

export interface ProductRecord {
  id: string;
  ownerId: string;
  name: string;
  category: ProductCategory;
  merchant: string;
  price: number;
  purchaseDate: string; // YYYY-MM-DD
  warrantyMonths: number;
  returnDeadline: string; // YYYY-MM-DD or ''
  orderNumber: string;
  serialNumber: string;
  notes: string;
  imageUrl: string;
  isDemo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductDraft {
  name: string;
  category: ProductCategory;
  merchant: string;
  price: string;
  purchaseDate: string;
  warrantyMonths: string;
  returnDeadline: string;
  orderNumber: string;
  serialNumber: string;
  notes: string;
  imageUrl: string;
  isDemo: boolean;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  photoURL?: string;
  currency: CurrencyCode;
  demoSeeded: boolean;
}

export type AppView = 'dashboard' | 'products' | 'warranties' | 'assistant' | 'detail';

export type WarrantyState = 'active' | 'expiring' | 'expired' | 'none';
export type ReturnState = 'urgent' | 'upcoming' | 'closed' | 'none';

export interface WarrantyInfo {
  state: WarrantyState;
  endDate: string | null;
  daysLeft: number | null;
  label: string;
}

export interface ReturnInfo {
  state: ReturnState;
  daysLeft: number | null;
  label: string;
}
