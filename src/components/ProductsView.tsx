import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  ProductCategory,
  ProductRecord,
} from '@/src/types/purchase';
import { usePurchases } from '@/src/context/PurchaseContext';
import {
  formatCurrency,
  formatShortDate,
  getReturnInfo,
  getTodayIso,
  getWarrantyInfo,
} from '@/src/lib/metrics';
import { ProductThumbnail } from '@/src/components/ProductThumbnail';

interface ProductsViewProps {
  onAddProduct: () => void;
  onSelectProduct: (id: string) => void;
  onEditProduct: (product: ProductRecord) => void;
  onRequestDelete: (product: ProductRecord) => void;
}

type StatusFilter = 'all' | 'active_warranty' | 'expiring_warranty' | 'open_return';
type SortOption = 'date_desc' | 'date_asc' | 'price_desc' | 'price_asc' | 'name_asc';

export function ProductsView({
  onAddProduct,
  onSelectProduct,
  onEditProduct,
  onRequestDelete,
}: ProductsViewProps) {
  const { products, currency, notify } = usePurchases();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');

  const today = useMemo(() => getTodayIso(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all') {
        const w = getWarrantyInfo(p, today);
        const r = getReturnInfo(p, today);
        if (statusFilter === 'active_warranty' && w.state !== 'active' && w.state !== 'expiring') {
          return false;
        }
        if (statusFilter === 'expiring_warranty' && w.state !== 'expiring') {
          return false;
        }
        if (statusFilter === 'open_return' && r.state !== 'upcoming' && r.state !== 'urgent') {
          return false;
        }
      }
      if (q) {
        const hay = `${p.name} ${p.merchant} ${p.category} ${p.orderNumber} ${p.serialNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return a.purchaseDate.localeCompare(b.purchaseDate);
        case 'price_desc':
          return b.price - a.price;
        case 'price_asc':
          return a.price - b.price;
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'date_desc':
        default:
          return b.purchaseDate.localeCompare(a.purchaseDate);
      }
    });
    return result;
  }, [products, search, categoryFilter, statusFilter, sortBy, today]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, p) => sum + p.price, 0),
    [filtered]
  );

  const hasFilters = search.trim() !== '' || categoryFilter !== 'all' || statusFilter !== 'all';

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      notify('No products to export.', 'info');
      return;
    }
    const headers = [
      'Name',
      'Category',
      'Merchant',
      'Purchase Date',
      `Price (${currency})`,
      'Warranty Months',
      'Return Deadline',
      'Order Number',
      'Serial Number',
      'Demo Data',
      'Notes',
    ];
    const escape = (val: string | number | boolean) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = filtered.map((p) =>
      [
        p.name,
        p.category,
        p.merchant,
        p.purchaseDate,
        p.price.toFixed(2),
        p.warrantyMonths,
        p.returnDeadline || '',
        p.orderNumber || '',
        p.serialNumber || '',
        p.isDemo ? 'Yes' : 'No',
        p.notes || '',
      ]
        .map(escape)
        .join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `keeply-purchases-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filtered.length} products to CSV.`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Search, Category, Status Filters & Export */}
      <div className="bg-white border border-[#E6E4EC] rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[#7A748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product, merchant, order or serial number..."
              className="w-full h-10 pl-9 pr-9 text-[14px] text-[#161321] placeholder:text-[#8E889F] bg-[#F7F6FA] border border-[#E6E4EC] rounded-lg focus:outline-none focus:border-[#6336E5] focus:bg-white transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7A748B] hover:text-[#161321] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ProductCategory)}
              className="h-10 px-3 text-[13px] text-[#2D293B] bg-[#F7F6FA] border border-[#E6E4EC] rounded-lg focus:outline-none focus:border-[#6336E5] cursor-pointer"
            >
              <option value="all">All categories</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-10 px-3 text-[13px] text-[#2D293B] bg-[#F7F6FA] border border-[#E6E4EC] rounded-lg focus:outline-none focus:border-[#6336E5] cursor-pointer"
            >
              <option value="date_desc">Newest first</option>
              <option value="date_asc">Oldest first</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="name_asc">Name: A to Z</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-3.5 inline-flex items-center gap-2 text-[13px] font-medium text-[#4C475C] border border-[#E6E4EC] hover:bg-[#F7F6FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Interactive Segmented Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F4F2F8] rounded-lg overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'All items' },
                { id: 'active_warranty', label: 'Active warranty' },
                { id: 'expiring_warranty', label: 'Expiring soon' },
                { id: 'open_return', label: 'Return open' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-[#161321] shadow-sm'
                    : 'text-[#615B73] hover:text-[#161321]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[13px] text-[#615B73] tabular-nums">
            <span>
              Showing <strong className="text-[#161321] font-semibold">{filtered.length}</strong>{' '}
              of {products.length} · {formatCurrency(filteredTotal, currency)}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
                className="text-[#6336E5] font-medium hover:underline cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Product Listing Table (Desktop) + Cards (Mobile) */}
      <div className="bg-white border border-[#E6E4EC] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="font-display text-[17px] font-semibold text-[#161321]">
              {products.length === 0 ? 'Your purchase list is empty' : 'No matching products'}
            </p>
            <p className="mt-1.5 text-[14px] text-[#615B73] max-w-sm mx-auto">
              {products.length === 0
                ? 'Click Add Product to record your first purchase or scan a receipt with AI.'
                : 'Try adjusting your search query or clearing the active filters.'}
            </p>
            {products.length === 0 ? (
              <button
                type="button"
                onClick={onAddProduct}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-[14px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
                className="mt-5 px-4 py-2 text-[14px] font-medium text-[#5127CC] bg-[#F4F0FF] hover:bg-[#EBE4FF] rounded-lg transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4EC] bg-[#FAF9FC] text-[12px] font-semibold text-[#615B73]">
                    <th className="py-3 pl-5 pr-3">Product</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Purchase Date</th>
                    <th className="py-3 px-3 text-right">Price</th>
                    <th className="py-3 px-3">Warranty</th>
                    <th className="py-3 px-3">Return Deadline</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEF5]">
                  {filtered.map((product) => {
                    const warranty = getWarrantyInfo(product, today);
                    const ret = getReturnInfo(product, today);
                    return (
                      <tr
                        key={product.id}
                        className="hover:bg-[#FAF9FC] transition-colors group"
                      >
                        <td className="py-3.5 pl-5 pr-3 max-w-[280px]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product.id)}
                            className="flex items-center gap-3 text-left cursor-pointer min-w-0"
                          >
                            <ProductThumbnail
                              src={product.imageUrl}
                              alt={product.name}
                              category={product.category}
                              className="w-11 h-11 rounded-lg"
                            />
                            <div className="min-w-0">
                              <p className="text-[14px] font-medium text-[#161321] group-hover:text-[#5127CC] truncate transition-colors">
                                {product.name}
                              </p>
                              <p className="text-[12px] text-[#615B73] truncate">
                                {product.merchant}
                                {product.orderNumber && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="font-mono">{product.orderNumber}</span>
                                  </>
                                )}
                                {product.isDemo && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-[#6336E5] font-medium">Demo</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-3 text-[13px] text-[#4C475C] whitespace-nowrap">
                          {product.category}
                        </td>
                        <td className="py-3.5 px-3 text-[13px] text-[#4C475C] font-mono tabular-nums whitespace-nowrap">
                          {formatShortDate(product.purchaseDate)}
                        </td>
                        <td className="py-3.5 px-3 text-[14px] font-mono font-medium text-[#161321] tabular-nums text-right whitespace-nowrap">
                          {formatCurrency(product.price, currency)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <p
                            className={`text-[13px] font-medium ${
                              warranty.state === 'active'
                                ? 'text-[#15803D]'
                                : warranty.state === 'expiring'
                                  ? 'text-[#B45309]'
                                  : warranty.state === 'expired'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#615B73]'
                            }`}
                          >
                            {product.warrantyMonths > 0
                              ? `${product.warrantyMonths} mo`
                              : 'None'}
                          </p>
                          <p className="text-[11px] text-[#615B73] font-mono tabular-nums">
                            {warranty.label}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {product.returnDeadline ? (
                            <>
                              <p className="text-[13px] text-[#2D293B] font-mono tabular-nums">
                                {formatShortDate(product.returnDeadline)}
                              </p>
                              <p
                                className={`text-[11px] font-medium ${
                                  ret.state === 'urgent'
                                    ? 'text-[#B45309]'
                                    : ret.state === 'upcoming'
                                      ? 'text-[#15803D]'
                                      : 'text-[#7A748B]'
                                }`}
                              >
                                {ret.label}
                              </p>
                            </>
                          ) : (
                            <span className="text-[13px] text-[#8E889F]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product.id)}
                              aria-label={`View details for ${product.name}`}
                              className="p-2 rounded-lg text-[#615B73] hover:text-[#161321] hover:bg-[#F3F1F7] transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditProduct(product)}
                              aria-label={`Edit ${product.name}`}
                              className="p-2 rounded-lg text-[#615B73] hover:text-[#5127CC] hover:bg-[#F4F0FF] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(product)}
                              aria-label={`Delete ${product.name}`}
                              className="p-2 rounded-lg text-[#615B73] hover:text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer"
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

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-[#F0EEF5]">
              {filtered.map((product) => {
                const warranty = getWarrantyInfo(product, today);
                const ret = getReturnInfo(product, today);
                return (
                  <li key={product.id} className="p-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product.id)}
                      className="w-full flex items-start gap-3 text-left cursor-pointer"
                    >
                      <ProductThumbnail
                        src={product.imageUrl}
                        alt={product.name}
                        category={product.category}
                        className="w-12 h-12 rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[14px] font-semibold text-[#161321] leading-snug">
                            {product.name}
                          </p>
                          <span className="text-[14px] font-mono font-semibold text-[#161321] tabular-nums shrink-0">
                            {formatCurrency(product.price, currency)}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#615B73] mt-0.5">
                          {product.category} · {product.merchant}
                          {product.isDemo && ' · Demo'}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] pl-[60px]">
                      <div className="text-[#615B73] space-y-0.5">
                        <p>
                          Purchased <span className="font-mono">{formatShortDate(product.purchaseDate)}</span>
                        </p>
                        <p>
                          <span
                            className={
                              warranty.state === 'active'
                                ? 'text-[#15803D]'
                                : warranty.state === 'expiring'
                                  ? 'text-[#B45309]'
                                  : warranty.state === 'expired'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#615B73]'
                            }
                          >
                            {warranty.label}
                          </span>
                          {product.returnDeadline && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={
                                  ret.state === 'urgent'
                                    ? 'text-[#B45309] font-medium'
                                    : ret.state === 'upcoming'
                                      ? 'text-[#15803D]'
                                      : 'text-[#7A748B]'
                                }
                              >
                                Return: {ret.label}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          className="px-2.5 py-1.5 text-[12px] font-medium text-[#5127CC] bg-[#F4F0FF] rounded-md cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(product)}
                          className="px-2.5 py-1.5 text-[12px] font-medium text-[#B91C1C] bg-red-50 rounded-md cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
