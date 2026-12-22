import {
  CurrencyCode,
  ProductCategory,
  ProductRecord,
  ReturnInfo,
  WarrantyInfo,
} from '@/src/types/purchase';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export const CATEGORY_CHART_COLORS: Record<ProductCategory, string> = {
  Electronics: '#6336E5',
  Office: '#8B68F2',
  'Home & Kitchen': '#A891F7',
  Audio: '#42209E',
  Apparel: '#C4B5FD',
  Accessories: '#5B4D8A',
  Fitness: '#7E6BA8',
  Other: '#9CA3AF',
};

export function getTodayIso(): string {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return now.toISOString().slice(0, 10);
}

function parseIsoNoon(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function diffDaysFromToday(isoDate: string, todayIso = getTodayIso()): number {
  const target = parseIsoNoon(isoDate).getTime();
  const base = parseIsoNoon(todayIso).getTime();
  return Math.round((target - base) / MS_PER_DAY);
}

export function computeWarrantyEndDate(
  purchaseDate: string,
  warrantyMonths: number
): string | null {
  if (!purchaseDate || warrantyMonths <= 0) return null;
  const d = parseIsoNoon(purchaseDate);
  d.setMonth(d.getMonth() + Math.round(warrantyMonths));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWarrantyInfo(
  product: ProductRecord,
  todayIso = getTodayIso()
): WarrantyInfo {
  const endDate = computeWarrantyEndDate(product.purchaseDate, product.warrantyMonths);
  if (!endDate) {
    return {
      state: 'none',
      endDate: null,
      daysLeft: null,
      label: 'No warranty',
    };
  }
  const daysLeft = diffDaysFromToday(endDate, todayIso);
  if (daysLeft < 0) {
    return {
      state: 'expired',
      endDate,
      daysLeft,
      label: `Expired ${Math.abs(daysLeft)}d ago`,
    };
  }
  if (daysLeft <= 60) {
    return {
      state: 'expiring',
      endDate,
      daysLeft,
      label: daysLeft === 0 ? 'Expires today' : `Expires in ${daysLeft}d`,
    };
  }
  return {
    state: 'active',
    endDate,
    daysLeft,
    label: `Active until ${formatShortDate(endDate)}`,
  };
}

export function getReturnInfo(
  product: ProductRecord,
  todayIso = getTodayIso()
): ReturnInfo {
  if (!product.returnDeadline) {
    return { state: 'none', daysLeft: null, label: 'No return window' };
  }
  const daysLeft = diffDaysFromToday(product.returnDeadline, todayIso);
  if (daysLeft < 0) {
    return { state: 'closed', daysLeft, label: 'Return closed' };
  }
  if (daysLeft <= 7) {
    return {
      state: 'urgent',
      daysLeft,
      label: daysLeft === 0 ? 'Due today' : `${daysLeft}d left`,
    };
  }
  return {
    state: 'upcoming',
    daysLeft,
    label: `${daysLeft}d left`,
  };
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const d = parseIsoNoon(isoDate);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface DashboardStats {
  totalPurchases: number;
  totalSpent: number;
  activeWarranties: number;
  expiringWarranties: number;
  upcomingReturns: number;
  urgentReturns: number;
  averageSpend: number;
}

export function calculateDashboardStats(
  products: ProductRecord[],
  todayIso = getTodayIso()
): DashboardStats {
  let totalSpent = 0;
  let activeWarranties = 0;
  let expiringWarranties = 0;
  let upcomingReturns = 0;
  let urgentReturns = 0;

  for (const product of products) {
    totalSpent += Number.isFinite(product.price) ? product.price : 0;
    const warranty = getWarrantyInfo(product, todayIso);
    if (warranty.state === 'active' || warranty.state === 'expiring') {
      activeWarranties += 1;
    }
    if (warranty.state === 'expiring') {
      expiringWarranties += 1;
    }
    const ret = getReturnInfo(product, todayIso);
    if (ret.state === 'upcoming' || ret.state === 'urgent') {
      upcomingReturns += 1;
    }
    if (ret.state === 'urgent') {
      urgentReturns += 1;
    }
  }

  return {
    totalPurchases: products.length,
    totalSpent: Math.round(totalSpent * 100) / 100,
    activeWarranties,
    expiringWarranties,
    upcomingReturns,
    urgentReturns,
    averageSpend: products.length > 0 ? totalSpent / products.length : 0,
  };
}

export interface MonthlySpendPoint {
  key: string;
  label: string;
  amount: number;
  count: number;
}

export function calculateMonthlySpending(
  products: ProductRecord[],
  todayIso = getTodayIso(),
  monthsCount = 6
): MonthlySpendPoint[] {
  const base = parseIsoNoon(todayIso);
  const buckets: MonthlySpendPoint[] = [];
  const bucketMap = new Map<string, MonthlySpendPoint>();

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1, 12, 0, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    const point: MonthlySpendPoint = { key, label, amount: 0, count: 0 };
    buckets.push(point);
    bucketMap.set(key, point);
  }

  for (const p of products) {
    const key = p.purchaseDate.slice(0, 7);
    const target = bucketMap.get(key);
    if (target) {
      target.amount = Math.round((target.amount + p.price) * 100) / 100;
      target.count += 1;
    }
  }

  return buckets;
}

export interface CategorySpendPoint {
  category: ProductCategory;
  amount: number;
  count: number;
  share: number;
  color: string;
}

export function calculateCategorySpending(products: ProductRecord[]): CategorySpendPoint[] {
  const total = products.reduce((sum, p) => sum + p.price, 0);
  const grouped = new Map<ProductCategory, { amount: number; count: number }>();

  for (const p of products) {
    const curr = grouped.get(p.category) ?? { amount: 0, count: 0 };
    curr.amount = Math.round((curr.amount + p.price) * 100) / 100;
    curr.count += 1;
    grouped.set(p.category, curr);
  }

  return Array.from(grouped.entries())
    .map(([category, { amount, count }]) => ({
      category,
      amount,
      count,
      share: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      color: CATEGORY_CHART_COLORS[category] || '#9CA3AF',
    }))
    .sort((a, b) => b.amount - a.amount);
}
