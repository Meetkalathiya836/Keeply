import { useMemo } from 'react';
import { Clock, Pencil, ShieldCheck } from 'lucide-react';
import { ProductRecord } from '@/src/types/purchase';
import { usePurchases } from '@/src/context/PurchaseContext';
import {
  formatCurrency,
  formatShortDate,
  getReturnInfo,
  getTodayIso,
  getWarrantyInfo,
} from '@/src/lib/metrics';
import { ProductThumbnail } from '@/src/components/ProductThumbnail';

interface WarrantiesViewProps {
  onSelectProduct: (id: string) => void;
  onEditProduct: (product: ProductRecord) => void;
}

export function WarrantiesView({ onSelectProduct, onEditProduct }: WarrantiesViewProps) {
  const { products, currency } = usePurchases();
  const today = useMemo(() => getTodayIso(), []);

  const returnList = useMemo(
    () =>
      products
        .filter((p) => Boolean(p.returnDeadline))
        .map((product) => ({ product, info: getReturnInfo(product, today) }))
        .sort((a, b) => (a.info.daysLeft ?? 9999) - (b.info.daysLeft ?? 9999)),
    [products, today]
  );

  const warrantyList = useMemo(
    () =>
      products
        .filter((p) => p.warrantyMonths > 0)
        .map((product) => ({ product, info: getWarrantyInfo(product, today) }))
        .sort((a, b) => (a.info.daysLeft ?? 9999) - (b.info.daysLeft ?? 9999)),
    [products, today]
  );

  const openReturns = returnList.filter(
    (r) => r.info.state === 'urgent' || r.info.state === 'upcoming'
  );
  const closedReturns = returnList.filter((r) => r.info.state === 'closed');

  return (
    <div className="space-y-6">
      {/* Return Deadlines Tracker */}
      <section className="bg-white border border-[#E6E4EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFEDF4] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#6336E5]" />
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                Return Deadlines
              </h2>
              <p className="text-[12px] text-[#615B73]">
                {openReturns.length} open{' '}
                {openReturns.length === 1 ? 'window' : 'windows'} · {closedReturns.length} closed
              </p>
            </div>
          </div>
        </div>

        {returnList.length === 0 ? (
          <p className="p-8 text-center text-[14px] text-[#615B73]">
            No return deadlines tracked yet. Edit any product to set one.
          </p>
        ) : (
          <ul className="divide-y divide-[#F0EEF5]">
            {returnList.map(({ product, info }) => (
              <li
                key={product.id}
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#FAF9FC] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product.id)}
                  className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer group"
                >
                  <ProductThumbnail
                    src={product.imageUrl}
                    alt={product.name}
                    category={product.category}
                    className="w-11 h-11 rounded-lg"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#161321] group-hover:text-[#5127CC] truncate">
                      {product.name}
                    </p>
                    <p className="text-[12px] text-[#615B73] tabular-nums">
                      {product.merchant} · {formatCurrency(product.price, currency)} · Due{' '}
                      <span className="font-mono">{formatShortDate(product.returnDeadline)}</span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-4 shrink-0">
                  <span
                    className={`text-[13px] font-mono tabular-nums font-medium ${
                      info.state === 'urgent'
                        ? 'text-[#B45309]'
                        : info.state === 'upcoming'
                          ? 'text-[#15803D]'
                          : 'text-[#7A748B]'
                    }`}
                  >
                    {info.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditProduct(product)}
                    aria-label={`Edit return deadline for ${product.name}`}
                    className="p-2 rounded-lg text-[#615B73] hover:text-[#5127CC] hover:bg-[#F4F0FF] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Warranty Coverage Tracker */}
      <section className="bg-white border border-[#E6E4EC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFEDF4] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#6336E5]" />
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#161321]">
                Warranty Coverage
              </h2>
              <p className="text-[12px] text-[#615B73]">
                {warrantyList.filter((w) => w.info.state === 'active' || w.info.state === 'expiring').length}{' '}
                active protections sorted by soonest expiration
              </p>
            </div>
          </div>
        </div>

        {warrantyList.length === 0 ? (
          <p className="p-8 text-center text-[14px] text-[#615B73]">
            No warranty terms recorded yet. Add warranty duration months when editing a product.
          </p>
        ) : (
          <ul className="divide-y divide-[#F0EEF5]">
            {warrantyList.map(({ product, info }) => (
              <li
                key={product.id}
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#FAF9FC] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(product.id)}
                  className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer group"
                >
                  <ProductThumbnail
                    src={product.imageUrl}
                    alt={product.name}
                    category={product.category}
                    className="w-11 h-11 rounded-lg"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#161321] group-hover:text-[#5127CC] truncate">
                      {product.name}
                    </p>
                    <p className="text-[12px] text-[#615B73] tabular-nums">
                      {product.warrantyMonths} months · Purchased{' '}
                      <span className="font-mono">{formatShortDate(product.purchaseDate)}</span>
                      {info.endDate && (
                        <>
                          {' '}
                          · Ends <span className="font-mono">{formatShortDate(info.endDate)}</span>
                        </>
                      )}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-4 shrink-0">
                  <span
                    className={`text-[13px] font-medium whitespace-nowrap ${
                      info.state === 'active'
                        ? 'text-[#15803D]'
                        : info.state === 'expiring'
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                    }`}
                  >
                    {info.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditProduct(product)}
                    aria-label={`Edit warranty for ${product.name}`}
                    className="p-2 rounded-lg text-[#615B73] hover:text-[#5127CC] hover:bg-[#F4F0FF] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
