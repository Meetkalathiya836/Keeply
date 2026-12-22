import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppView, ProductRecord } from '@/src/types/purchase';
import { usePurchases } from '@/src/context/PurchaseContext';
import {
  calculateCategorySpending,
  calculateDashboardStats,
  calculateMonthlySpending,
  formatCurrency,
  formatShortDate,
  getReturnInfo,
  getTodayIso,
  getWarrantyInfo,
} from '@/src/lib/metrics';
import { ProductThumbnail } from '@/src/components/ProductThumbnail';

interface DashboardViewProps {
  onNavigate: (view: AppView) => void;
  onAddProduct: () => void;
  onSelectProduct: (id: string) => void;
  onEditProduct: (product: ProductRecord) => void;
  onRequestDelete: (product: ProductRecord) => void;
}

export function DashboardView({
  onNavigate,
  onAddProduct,
  onSelectProduct,
  onEditProduct,
  onRequestDelete,
}: DashboardViewProps) {
  const {
    products,
    loading,
    isCloudMode,
    currency,
    localBackupCount,
    importDemoProducts,
    importLocalProductsToCloud,
    resetDemoWorkspace,
    signInWithGoogle,
  } = usePurchases();

  const today = useMemo(() => getTodayIso(), []);
  const stats = useMemo(() => calculateDashboardStats(products, today), [products, today]);
  const monthlyData = useMemo(
    () => calculateMonthlySpending(products, today, 6),
    [products, today]
  );
  const categoryData = useMemo(() => calculateCategorySpending(products), [products]);

  const recentProducts = useMemo(
    () =>
      [...products]
        .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
        .slice(0, 5),
    [products]
  );

  const upcomingReturnItems = useMemo(
    () =>
      products
        .map((p) => ({ product: p, info: getReturnInfo(p, today) }))
        .filter((x) => x.info.state === 'urgent' || x.info.state === 'upcoming')
        .sort((a, b) => (a.info.daysLeft ?? 999) - (b.info.daysLeft ?? 999)),
    [products, today]
  );

  const hasDemoItems = useMemo(() => products.some((p) => p.isDemo), [products]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-[118px] rounded-xl bg-white border border-[#E6E4EC] p-5"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-[340px] rounded-xl bg-white border border-[#E6E4EC]" />
          <div className="h-[340px] rounded-xl bg-white border border-[#E6E4EC]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Contextual Demo / Cloud Workspace Notice */}
      {!isCloudMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F4F0FF] border border-[#E4DBFE] text-[13px] text-[#3F2885]">
          <p className="leading-snug">
            <span className="font-semibold">Demo workspace</span>
            <span className="mx-1.5 text-[#8A76C9]" aria-hidden="true">
              ·
            </span>
            <span>
              Sample purchases are fully editable and saved locally in this browser.
            </span>
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={resetDemoWorkspace}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#5127CC] hover:underline cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset demo
            </button>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="text-[13px] font-semibold text-[#5127CC] hover:underline cursor-pointer whitespace-nowrap"
            >
              Sync with Google
            </button>
          </div>
        </div>
      ) : hasDemoItems ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#F4F0FF] border border-[#E4DBFE] text-[13px] text-[#3F2885]">
          <p>
            Cloud workspace includes sample demo items marked for easy editing or removal.
          </p>
        </div>
      ) : null}

      {/* KPI Strip — 100% derived from live product records */}
      <section aria-label="Purchase summary metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E6E4EC] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-[13px] font-medium text-[#615B73]">Total Purchases</p>
            <p className="mt-2 font-display text-[32px] font-semibold tracking-tight text-[#161321] tabular-nums leading-none">
              {stats.totalPurchases}
            </p>
            <p className="mt-3 text-[12px] text-[#615B73] tabular-nums">
              Avg {formatCurrency(stats.averageSpend, currency)} per item
            </p>
          </div>

          <div className="bg-white border border-[#E6E4EC] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-[13px] font-medium text-[#615B73]">Total Spent</p>
            <p className="mt-2 font-display text-[32px] font-semibold tracking-tight text-[#161321] tabular-nums leading-none">
              {formatCurrency(stats.totalSpent, currency)}
            </p>
            <p className="mt-3 text-[12px] text-[#615B73]">
              Calculated from {stats.totalPurchases} recorded{' '}
              {stats.totalPurchases === 1 ? 'price' : 'prices'}
            </p>
          </div>

          <div className="bg-white border border-[#E6E4EC] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-[13px] font-medium text-[#615B73]">Active Warranties</p>
            <p className="mt-2 font-display text-[32px] font-semibold tracking-tight text-[#161321] tabular-nums leading-none">
              {stats.activeWarranties}
            </p>
            <p className="mt-3 text-[12px] text-[#615B73] tabular-nums">
              {stats.expiringWarranties > 0 ? (
                <span className="text-[#B45309] font-medium">
                  {stats.expiringWarranties} expiring within 60d
                </span>
              ) : (
                <span className="text-[#15803D]">No near-term expirations</span>
              )}
            </p>
          </div>

          <div className="bg-white border border-[#E6E4EC] rounded-xl p-5 flex flex-col justify-between">
            <p className="text-[13px] font-medium text-[#615B73]">
              Upcoming Return Deadlines
            </p>
            <p className="mt-2 font-display text-[32px] font-semibold tracking-tight text-[#161321] tabular-nums leading-none">
              {stats.upcomingReturns}
            </p>
            <p className="mt-3 text-[12px] text-[#615B73] tabular-nums">
              {stats.urgentReturns > 0 ? (
                <span className="text-[#B45309] font-medium">
                  {stats.urgentReturns} due within 7 days
                </span>
              ) : stats.upcomingReturns > 0 ? (
                'All windows over 7 days left'
              ) : (
                'No open return windows'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Empty State when user has deleted all products or just signed in */}
      {products.length === 0 ? (
        <div className="bg-white border border-[#E6E4EC] rounded-xl p-10 text-center">
          <h2 className="font-display text-[20px] font-semibold text-[#161321]">
            No purchases tracked yet
          </h2>
          <p className="mt-2 text-[14px] text-[#615B73] max-w-md mx-auto leading-relaxed">
            Add your first purchase manually or scan a receipt with AI. You can also load
            6 editable sample products to explore the dashboard.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add first product
            </button>
            <button
              type="button"
              onClick={importDemoProducts}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-medium text-[#5127CC] bg-[#F4F0FF] hover:bg-[#EBE4FF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Load 6 demo products
            </button>
            {isCloudMode && localBackupCount > 0 && (
              <button
                type="button"
                onClick={importLocalProductsToCloud}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-medium text-[#4C475C] border border-[#E6E4EC] hover:bg-[#F7F6FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Import {localBackupCount} local items
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Monthly Spending Bar Chart */}
            <div className="lg:col-span-2 bg-white border border-[#E6E4EC] rounded-xl p-6 flex flex-col">
              <div className="flex items-baseline justify-between gap-4 mb-5">
                <div>
                  <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                    Monthly Spending
                  </h2>
                  <p className="text-[13px] text-[#615B73] mt-0.5">
                    Last 6 months based on purchase dates
                  </p>
                </div>
                <span className="text-[13px] font-mono tabular-nums text-[#615B73] shrink-0">
                  {formatCurrency(
                    monthlyData.reduce((s, d) => s + d.amount, 0),
                    currency
                  )}{' '}
                  total
                </span>
              </div>

              <div className="h-[250px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EFEDF4"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#615B73', fontSize: 12 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#615B73', fontSize: 12 }}
                      tickFormatter={(v) =>
                        v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`
                      }
                    />
                    <Tooltip
                      cursor={{ fill: '#F4F0FF' }}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E6E4EC',
                        borderRadius: '10px',
                        boxShadow: '0 8px 24px -6px rgba(22, 19, 33, 0.1)',
                        fontSize: '13px',
                      }}
                      formatter={(value: unknown, _name: unknown, entry: { payload?: { count?: number } }) => {
                        const num = Number(value ?? 0);
                        const cnt = entry?.payload?.count ?? 0;
                        return [
                          `${formatCurrency(num, currency)} (${cnt} ${
                            cnt === 1 ? 'item' : 'items'
                          })`,
                          'Spent',
                        ];
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill="#6336E5"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Breakdown Donut Chart */}
            <div className="bg-white border border-[#E6E4EC] rounded-xl p-6 flex flex-col">
              <div className="mb-4">
                <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                  Spending by Category
                </h2>
                <p className="text-[13px] text-[#615B73] mt-0.5">
                  Share across {categoryData.length}{' '}
                  {categoryData.length === 1 ? 'category' : 'categories'}
                </p>
              </div>

              <div className="h-[175px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E6E4EC',
                        borderRadius: '10px',
                        fontSize: '13px',
                      }}
                      formatter={(value: unknown) => [
                        formatCurrency(Number(value ?? 0), currency),
                        'Spent',
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="mt-3 space-y-2.5 flex-1">
                {categoryData.slice(0, 5).map((item) => (
                  <li
                    key={item.category}
                    className="flex items-center justify-between gap-2 text-[13px]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="text-[#2D293B] truncate">{item.category}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#615B73] shrink-0">
                      {item.share.toFixed(0)}% · {formatCurrency(item.amount, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom Split: Recent Purchases + Upcoming Return Deadlines */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Recent Purchases */}
            <div className="lg:col-span-2 bg-white border border-[#E6E4EC] rounded-xl overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-[#EFEDF4] flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                    Recent Purchases
                  </h2>
                  <p className="text-[12px] text-[#615B73] mt-0.5">
                    Click any item to view full details, serial numbers, and warranty info
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6336E5] hover:text-[#5127CC] cursor-pointer whitespace-nowrap shrink-0"
                >
                  View all
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEDF4] text-[12px] font-medium text-[#615B73]">
                      <th className="py-3 pl-6 pr-3">Product</th>
                      <th className="py-3 px-3 hidden sm:table-cell">Purchased</th>
                      <th className="py-3 px-3 hidden md:table-cell">Warranty</th>
                      <th className="py-3 px-3 text-right">Price</th>
                      <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F0F7]">
                    {recentProducts.map((product) => {
                      const warranty = getWarrantyInfo(product, today);
                      return (
                        <tr
                          key={product.id}
                          className="hover:bg-[#FAF9FC] transition-colors group"
                        >
                          <td className="py-3 pl-6 pr-3">
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product.id)}
                              className="flex items-center gap-3 text-left cursor-pointer min-w-0"
                            >
                              <ProductThumbnail
                                src={product.imageUrl}
                                alt={product.name}
                                category={product.category}
                                className="w-10 h-10 rounded-lg"
                              />
                              <div className="min-w-0">
                                <p className="text-[14px] font-medium text-[#161321] group-hover:text-[#5127CC] truncate transition-colors">
                                  {product.name}
                                </p>
                                <p className="text-[12px] text-[#615B73] truncate">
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
                                      <span className="text-[#6336E5]">Demo</span>
                                    </>
                                  )}
                                </p>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-3 text-[13px] text-[#615B73] font-mono tabular-nums whitespace-nowrap hidden sm:table-cell">
                            {formatShortDate(product.purchaseDate)}
                          </td>
                          <td className="py-3 px-3 text-[13px] whitespace-nowrap hidden md:table-cell">
                            <span
                              className={
                                warranty.state === 'active'
                                  ? 'text-[#15803D]'
                                  : warranty.state === 'expiring'
                                    ? 'text-[#B45309] font-medium'
                                    : warranty.state === 'expired'
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#615B73]'
                              }
                            >
                              {warranty.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[14px] font-mono font-medium text-[#161321] tabular-nums text-right whitespace-nowrap">
                            {formatCurrency(product.price, currency)}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditProduct(product)}
                                aria-label={`Edit ${product.name}`}
                                className="p-1.5 rounded-md text-[#615B73] hover:text-[#5127CC] hover:bg-[#F4F0FF] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestDelete(product)}
                                aria-label={`Delete ${product.name}`}
                                className="p-1.5 rounded-md text-[#615B73] hover:text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Upcoming Return Deadlines */}
            <div className="bg-white border border-[#E6E4EC] rounded-xl p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                    Return Deadlines
                  </h2>
                  <p className="text-[12px] text-[#615B73] mt-0.5">
                    Open return windows sorted by urgency
                  </p>
                </div>
                <Clock className="w-4 h-4 text-[#7A748B] shrink-0" />
              </div>

              {upcomingReturnItems.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-[14px] font-medium text-[#161321]">
                    All return windows closed
                  </p>
                  <p className="text-[12px] text-[#615B73] mt-1 max-w-[210px]">
                    Add a return deadline to any product to track it here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#F2F0F7] flex-1">
                  {upcomingReturnItems.slice(0, 5).map(({ product, info }) => (
                    <li key={product.id} className="py-3 first:pt-1 last:pb-1">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="w-full text-left flex items-start justify-between gap-3 group cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#161321] group-hover:text-[#5127CC] truncate transition-colors">
                            {product.name}
                          </p>
                          <p className="text-[12px] text-[#615B73] mt-0.5 font-mono tabular-nums">
                            Due {formatShortDate(product.returnDeadline)}
                          </p>
                        </div>
                        <span
                          className={`text-[12px] font-mono tabular-nums shrink-0 font-medium ${
                            info.state === 'urgent'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {info.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => onNavigate('warranties')}
                className="mt-4 pt-3 border-t border-[#EFEDF4] inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6336E5] hover:text-[#5127CC] cursor-pointer"
              >
                Manage warranties & returns
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
