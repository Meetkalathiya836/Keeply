import {
  Bot,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppView, CURRENCY_OPTIONS, CurrencyCode } from '@/src/types/purchase';
import { usePurchases } from '@/src/context/PurchaseContext';

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  productCount: number;
  urgentReturnCount: number;
}

const NAV_ITEMS: Array<{
  id: Exclude<AppView, 'detail'>;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'warranties', label: 'Warranties & Returns', icon: ShieldCheck },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
];

export function Sidebar({
  activeView,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  productCount,
  urgentReturnCount,
}: SidebarProps) {
  const { user, isCloudMode, currency, setCurrency, signInWithGoogle, signOutUser } =
    usePurchases();

  const effectiveActive = activeView === 'detail' ? 'products' : activeView;

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E6E4EC] w-[248px] shrink-0">
      {/* Brand Lockup */}
      <div className="h-[64px] px-5 flex items-center justify-between border-b border-[#EFEDF4]">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="8" fill="#6336E5" />
            <path
              d="M9.5 8.5V19.5M9.5 14L17.5 8.5M12.75 11.75L18.5 19.5"
              stroke="white"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[19px] font-bold tracking-tight text-[#161321] whitespace-nowrap">
            KEEP<span className="text-[#6336E5]">ly</span>
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[#615B73] hover:bg-[#F3F1F7] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = effectiveActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#F4F0FF] text-[#5127CC]'
                  : 'text-[#4C475C] hover:bg-[#F7F6FA] hover:text-[#161321]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-[#6336E5]' : 'text-[#7A748B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'products' && (
                <span className="text-[12px] font-mono tabular-nums text-[#7A748B]">
                  {productCount}
                </span>
              )}
              {item.id === 'warranties' && urgentReturnCount > 0 && (
                <span className="text-[12px] font-mono tabular-nums text-[#B45309] font-medium">
                  {urgentReturnCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Workspace Controls */}
      <div className="p-4 border-t border-[#EFEDF4] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="keeply-currency"
            className="text-[12px] font-medium text-[#615B73]"
          >
            Currency
          </label>
          <select
            id="keeply-currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            className="text-[12px] font-mono font-medium text-[#161321] bg-[#F7F6FA] border border-[#E6E4EC] rounded-md px-2 py-1 focus:outline-none focus:border-[#6336E5] cursor-pointer"
          >
            {CURRENCY_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>

        {isCloudMode && user ? (
          <div className="space-y-2.5 pt-2 border-t border-[#EFEDF4]">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-[#E6E4EC] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#F4F0FF] text-[#6336E5] flex items-center justify-center text-[13px] font-semibold shrink-0">
                  {(user.displayName || user.email || 'K').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#161321] truncate">
                  {user.displayName || 'KEEPly User'}
                </p>
                <p className="text-[11px] text-[#615B73] truncate">
                  Synced to cloud
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-[13px] font-medium text-[#4C475C] hover:text-[#161321] hover:bg-[#F7F6FA] border border-[#E6E4EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="pt-2 border-t border-[#EFEDF4] space-y-2">
            <p className="text-[12px] text-[#615B73] leading-snug">
              Demo mode saves in this browser. Sign in to sync across devices.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-[13px] font-medium text-[#5127CC] bg-[#F4F0FF] hover:bg-[#EBE4FF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">{content}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#161321]/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-xl">{content}</div>
        </div>
      )}
    </>
  );
}
