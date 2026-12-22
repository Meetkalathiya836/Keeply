import { useMemo, useState } from 'react';
import { CheckCircle2, Info, Menu, Plus, X, AlertCircle } from 'lucide-react';
import { AppView, ProductDraft, ProductRecord } from '@/src/types/purchase';
import { PurchaseProvider, usePurchases } from '@/src/context/PurchaseContext';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { Sidebar } from '@/src/components/Sidebar';
import { DashboardView } from '@/src/components/DashboardView';
import { ProductsView } from '@/src/components/ProductsView';
import { WarrantiesView } from '@/src/components/WarrantiesView';
import { ProductDetailView } from '@/src/components/ProductDetailView';
import { AssistantView } from '@/src/components/AssistantView';
import { ProductFormModal } from '@/src/components/ProductFormModal';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { calculateDashboardStats, getTodayIso } from '@/src/lib/metrics';

function WorkspaceShell() {
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    toast,
    dismissToast,
  } = usePurchases();

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);

  const [pendingDelete, setPendingDelete] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const today = useMemo(() => getTodayIso(), []);
  const stats = useMemo(() => calculateDashboardStats(products, today), [products, today]);

  const selectedProduct = useMemo(
    () => (selectedProductId ? products.find((p) => p.id === selectedProductId) ?? null : null),
    [products, selectedProductId]
  );

  const effectiveView: AppView =
    activeView === 'detail' && !selectedProduct ? 'products' : activeView;

  const pageTitle = useMemo(() => {
    switch (effectiveView) {
      case 'dashboard':
        return 'Dashboard';
      case 'products':
        return 'Products';
      case 'warranties':
        return 'Warranties & Returns';
      case 'assistant':
        return 'AI Assistant';
      case 'detail':
        return selectedProduct?.name ?? 'Product Details';
    }
  }, [effectiveView, selectedProduct]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product: ProductRecord) => {
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    setActiveView('detail');
  };

  const handleSaveProduct = async (draft: ProductDraft, editingId?: string) => {
    if (editingId) {
      await updateProduct(editingId, draft);
    } else {
      const created = await addProduct(draft);
      if (effectiveView === 'detail') {
        setSelectedProductId(created.id);
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const deletingId = pendingDelete.id;
      await deleteProduct(deletingId);
      if (selectedProductId === deletingId) {
        setSelectedProductId(null);
        setActiveView('products');
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F7F6FA] text-[#161321]">
      <Sidebar
        activeView={effectiveView}
        onNavigate={(view) => {
          setActiveView(view);
          if (view !== 'detail') setSelectedProductId(null);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        productCount={products.length}
        urgentReturnCount={stats.urgentReturns}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 h-[64px] bg-white/95 backdrop-blur-sm border-b border-[#E6E4EC] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#4C475C] hover:bg-[#F3F1F7] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-[14px]">
              <span className="hidden sm:inline text-[#7A748B] whitespace-nowrap">KEEPly</span>
              <span className="hidden sm:inline text-[#C5C0D2]" aria-hidden="true">
                /
              </span>
              {effectiveView === 'detail' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveView('products')}
                    className="text-[#7A748B] hover:text-[#161321] cursor-pointer whitespace-nowrap"
                  >
                    Products
                  </button>
                  <span className="text-[#C5C0D2]" aria-hidden="true">
                    /
                  </span>
                </>
              )}
              <h1 className="font-display font-semibold text-[#161321] truncate">
                {pageTitle}
              </h1>
            </nav>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-[14px] font-medium text-white bg-[#6336E5] hover:bg-[#5127CC] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {effectiveView === 'dashboard' && (
            <DashboardView
              onNavigate={(v) => setActiveView(v)}
              onAddProduct={handleOpenAdd}
              onSelectProduct={handleSelectProduct}
              onEditProduct={handleOpenEdit}
              onRequestDelete={(p) => setPendingDelete(p)}
            />
          )}

          {effectiveView === 'products' && (
            <ProductsView
              onAddProduct={handleOpenAdd}
              onSelectProduct={handleSelectProduct}
              onEditProduct={handleOpenEdit}
              onRequestDelete={(p) => setPendingDelete(p)}
            />
          )}

          {effectiveView === 'warranties' && (
            <WarrantiesView
              onSelectProduct={handleSelectProduct}
              onEditProduct={handleOpenEdit}
            />
          )}

          {effectiveView === 'assistant' && <AssistantView />}

          {effectiveView === 'detail' && selectedProduct && (
            <ProductDetailView
              product={selectedProduct}
              onBack={() => setActiveView('products')}
              onEdit={handleOpenEdit}
              onRequestDelete={(p) => setPendingDelete(p)}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Product Modal (with AI Receipt Scanner) */}
      <ProductFormModal
        open={formOpen}
        editingProduct={editingProduct}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete purchase record?"
        description={
          pendingDelete
            ? `This will permanently remove "${pendingDelete.name}" from your purchase records and recalculate all dashboard totals and charts.`
            : ''
        }
        confirmLabel="Delete product"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#161321] text-white text-[13px] shadow-lg"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-violet-300 shrink-0" />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="ml-1 text-white/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PurchaseProvider>
        <WorkspaceShell />
      </PurchaseProvider>
    </ErrorBoundary>
  );
}
