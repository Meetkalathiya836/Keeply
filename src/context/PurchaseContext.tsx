import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CurrencyCode,
  ProductDraft,
  ProductRecord,
  UserProfile,
} from '@/src/types/purchase';
import { createDemoProducts } from '@/src/lib/demoData';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '@/src/lib/firebase';
import {
  FIELD_LIMITS,
  generateSafeId,
  sanitizeCurrency,
  validateProductDraft,
} from '@/src/lib/validation';

const LOCAL_PRODUCTS_KEY = 'keeply_demo_products_v1';
const LOCAL_CURRENCY_KEY = 'keeply_currency_v1';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface PurchaseContextValue {
  products: ProductRecord[];
  loading: boolean;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isCloudMode: boolean;
  currency: CurrencyCode;
  localBackupCount: number;
  toast: ToastNotice | null;
  dismissToast: () => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setCurrency: (next: CurrencyCode) => Promise<void>;
  addProduct: (draft: ProductDraft) => Promise<ProductRecord>;
  updateProduct: (id: string, draft: ProductDraft) => Promise<ProductRecord>;
  deleteProduct: (id: string) => Promise<void>;
  importDemoProducts: () => Promise<void>;
  importLocalProductsToCloud: () => Promise<void>;
  resetDemoWorkspace: () => void;
}

const PurchaseContext = createContext<PurchaseContextValue | null>(null);

function loadLocalProducts(): ProductRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_PRODUCTS_KEY);
    if (!raw) {
      const seeded = createDemoProducts('demo-local');
      localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to fresh demo seed if localStorage is unavailable
  }
  return createDemoProducts('demo-local');
}

function saveLocalProducts(items: ProductRecord[]): void {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalCurrency(): CurrencyCode {
  try {
    return sanitizeCurrency(localStorage.getItem(LOCAL_CURRENCY_KEY));
  } catch {
    return 'USD';
  }
}

export function PurchaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cloudProducts, setCloudProducts] = useState<ProductRecord[]>([]);
  const [localProducts, setLocalProducts] = useState<ProductRecord[]>(() => loadLocalProducts());
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => loadLocalCurrency());
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = Date.now() + Math.floor(Math.random() * 100);
      setToast({ id, message, tone });
      window.setTimeout(() => {
        setToast((curr) => (curr && curr.id === id ? null : curr));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  // Persist local demo state across refreshes
  useEffect(() => {
    saveLocalProducts(localProducts);
  }, [localProducts]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setCloudProducts([]);
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  // Ensure parent user profile exists & subscribe to user's products in Firestore
  useEffect(() => {
    if (!authReady || !user) return;

    const uid = user.uid;
    let active = true;
    setLoading(true);

    const profileRef = doc(db, 'users', uid);

    (async () => {
      try {
        const snap = await getDoc(profileRef);
        if (!active) return;
        if (!snap.exists()) {
          const initialDisplay = (user.displayName || 'KEEPly Member')
            .trim()
            .slice(0, FIELD_LIMITS.displayNameMax);
          const payload: Record<string, unknown> = {
            userId: uid,
            displayName: initialDisplay,
            currency: loadLocalCurrency(),
            demoSeeded: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (user.photoURL && user.photoURL.length <= FIELD_LIMITS.photoUrlMax) {
            payload.photoURL = user.photoURL;
          }
          await setDoc(profileRef, payload);
          if (active) {
            setProfile({
              userId: uid,
              displayName: initialDisplay,
              photoURL: user.photoURL ?? undefined,
              currency: loadLocalCurrency(),
              demoSeeded: false,
            });
          }
        } else {
          const data = snap.data();
          const userCurrency = sanitizeCurrency(data.currency);
          if (active) {
            setProfile({
              userId: uid,
              displayName: String(data.displayName || user.displayName || 'KEEPly Member'),
              photoURL: typeof data.photoURL === 'string' ? data.photoURL : user.photoURL ?? undefined,
              currency: userCurrency,
              demoSeeded: Boolean(data.demoSeeded),
            });
            setCurrencyState(userCurrency);
          }
        }
      } catch (error) {
        console.error('Failed to sync profile:', error);
        if (active) {
          notify('Could not load cloud profile. Check Firestore permissions.', 'error');
        }
      }
    })();

    const path = `users/${uid}/products`;
    const productsQuery = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(200)
    );

    const unsub = onSnapshot(
      productsQuery,
      (snapshot) => {
        if (!active) return;
        const rows: ProductRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            ownerId: String(d.ownerId ?? uid),
            name: String(d.name ?? ''),
            category: d.category,
            merchant: String(d.merchant ?? ''),
            price: Number(d.price ?? 0),
            purchaseDate: String(d.purchaseDate ?? ''),
            warrantyMonths: Number(d.warrantyMonths ?? 0),
            returnDeadline: String(d.returnDeadline ?? ''),
            orderNumber: String(d.orderNumber ?? ''),
            serialNumber: String(d.serialNumber ?? ''),
            notes: String(d.notes ?? ''),
            imageUrl: String(d.imageUrl ?? ''),
            isDemo: Boolean(d.isDemo),
            createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : undefined,
            updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : undefined,
          };
        });
        rows.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
        setCloudProducts(rows);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [authReady, user, notify]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in with Google. Cloud sync is active.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        notify('Google sign-in failed. Please try again.', 'error');
      }
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      notify('Signed out. Viewing local demo workspace.', 'info');
    } catch {
      notify('Failed to sign out.', 'error');
    }
  }, [notify]);

  const setCurrency = useCallback(
    async (next: CurrencyCode) => {
      const safe = sanitizeCurrency(next);
      setCurrencyState(safe);
      try {
        localStorage.setItem(LOCAL_CURRENCY_KEY, safe);
      } catch {
        // Ignore storage errors
      }
      if (user) {
        const ref = doc(db, 'users', user.uid);
        try {
          await updateDoc(ref, {
            currency: safe,
            updatedAt: serverTimestamp(),
          });
          setProfile((prev) => (prev ? { ...prev, currency: safe } : prev));
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user]
  );

  const addProduct = useCallback(
    async (draft: ProductDraft): Promise<ProductRecord> => {
      const checked = validateProductDraft(draft);
      if (!checked.valid || !checked.sanitized) {
        const firstErr = Object.values(checked.errors)[0] || 'Invalid product fields.';
        throw new Error(firstErr);
      }
      const id = generateSafeId('prod');
      const data = checked.sanitized;

      if (user) {
        const path = `users/${user.uid}/products/${id}`;
        const record: ProductRecord = {
          id,
          ownerId: user.uid,
          ...data,
        };
        try {
          // Ensure parent profile exists atomically if user acted immediately after sign-in
          const batch = writeBatch(db);
          if (!profile) {
            const profilePayload: Record<string, unknown> = {
              userId: user.uid,
              displayName: (user.displayName || 'KEEPly Member')
                .trim()
                .slice(0, FIELD_LIMITS.displayNameMax),
              currency,
              demoSeeded: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (user.photoURL && user.photoURL.length <= FIELD_LIMITS.photoUrlMax) {
              profilePayload.photoURL = user.photoURL;
            }
            batch.set(doc(db, 'users', user.uid), profilePayload);
          }
          batch.set(doc(db, path), {
            ...record,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          notify(`Added "${record.name}" to your purchases.`, 'success');
          return record;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }

      const localRecord: ProductRecord = {
        id,
        ownerId: 'demo-local',
        ...data,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setLocalProducts((prev) =>
        [localRecord, ...prev].sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
      );
      notify(`Added "${localRecord.name}" locally.`, 'success');
      return localRecord;
    },
    [user, profile, currency, notify]
  );

  const updateProduct = useCallback(
    async (id: string, draft: ProductDraft): Promise<ProductRecord> => {
      const checked = validateProductDraft(draft);
      if (!checked.valid || !checked.sanitized) {
        const firstErr = Object.values(checked.errors)[0] || 'Invalid product fields.';
        throw new Error(firstErr);
      }
      const data = checked.sanitized;

      if (user) {
        const path = `users/${user.uid}/products/${id}`;
        try {
          await updateDoc(doc(db, path), {
            ...data,
            updatedAt: serverTimestamp(),
          });
          notify(`Updated "${data.name}".`, 'success');
          return { id, ownerId: user.uid, ...data };
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }

      const updated: ProductRecord = {
        id,
        ownerId: 'demo-local',
        ...data,
        updatedAt: new Date().toISOString(),
      };
      setLocalProducts((prev) =>
        prev
          .map((item) => (item.id === id ? { ...item, ...updated } : item))
          .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
      );
      notify(`Updated "${data.name}".`, 'success');
      return updated;
    },
    [user, notify]
  );

  const deleteProduct = useCallback(
    async (id: string): Promise<void> => {
      if (user) {
        const path = `users/${user.uid}/products/${id}`;
        try {
          await deleteDoc(doc(db, path));
          notify('Purchase deleted.', 'info');
          return;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      }
      setLocalProducts((prev) => prev.filter((item) => item.id !== id));
      notify('Purchase deleted.', 'info');
    },
    [user, notify]
  );

  const importDemoProducts = useCallback(async () => {
    if (!user) {
      const fresh = createDemoProducts('demo-local');
      setLocalProducts(fresh);
      notify('Demo products loaded.', 'success');
      return;
    }

    const demoItems = createDemoProducts(user.uid);
    const path = `users/${user.uid}/products`;
    try {
      const batch = writeBatch(db);
      const profileRef = doc(db, 'users', user.uid);
      if (!profile) {
        const profilePayload: Record<string, unknown> = {
          userId: user.uid,
          displayName: (user.displayName || 'KEEPly Member')
            .trim()
            .slice(0, FIELD_LIMITS.displayNameMax),
          currency,
          demoSeeded: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.photoURL && user.photoURL.length <= FIELD_LIMITS.photoUrlMax) {
          profilePayload.photoURL = user.photoURL;
        }
        batch.set(profileRef, profilePayload);
      } else {
        batch.update(profileRef, {
          demoSeeded: true,
          updatedAt: serverTimestamp(),
        });
      }

      for (const item of demoItems) {
        const newId = generateSafeId('demo');
        batch.set(doc(db, path, newId), {
          ...item,
          id: newId,
          ownerId: user.uid,
          isDemo: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setProfile((prev) => (prev ? { ...prev, demoSeeded: true } : prev));
      notify(`Imported ${demoItems.length} demo products to your cloud workspace.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, [user, profile, currency, notify]);

  const importLocalProductsToCloud = useCallback(async () => {
    if (!user || localProducts.length === 0) return;
    const path = `users/${user.uid}/products`;
    try {
      const batch = writeBatch(db);
      const itemsToCopy = localProducts.slice(0, 20);
      for (const item of itemsToCopy) {
        const newId = generateSafeId('prod');
        batch.set(doc(db, path, newId), {
          id: newId,
          ownerId: user.uid,
          name: item.name.slice(0, FIELD_LIMITS.nameMax),
          category: item.category,
          merchant: item.merchant.slice(0, FIELD_LIMITS.merchantMax),
          price: item.price,
          purchaseDate: item.purchaseDate,
          warrantyMonths: item.warrantyMonths,
          returnDeadline: item.returnDeadline,
          orderNumber: item.orderNumber.slice(0, FIELD_LIMITS.orderNumberMax),
          serialNumber: item.serialNumber.slice(0, FIELD_LIMITS.serialNumberMax),
          notes: item.notes.slice(0, FIELD_LIMITS.notesMax),
          imageUrl: item.imageUrl,
          isDemo: item.isDemo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      notify(`Synced ${itemsToCopy.length} local items to your cloud account.`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, [user, localProducts, notify]);

  const resetDemoWorkspace = useCallback(() => {
    const fresh = createDemoProducts('demo-local');
    setLocalProducts(fresh);
    notify('Demo workspace reset to 6 sample products.', 'info');
  }, [notify]);

  const isCloudMode = Boolean(user);
  const activeProducts = useMemo(
    () => (isCloudMode ? cloudProducts : localProducts),
    [isCloudMode, cloudProducts, localProducts]
  );

  const value: PurchaseContextValue = {
    products: activeProducts,
    loading,
    authReady,
    user,
    profile,
    isCloudMode,
    currency,
    localBackupCount: localProducts.length,
    toast,
    dismissToast,
    notify,
    signInWithGoogle,
    signOutUser,
    setCurrency,
    addProduct,
    updateProduct,
    deleteProduct,
    importDemoProducts,
    importLocalProductsToCloud,
    resetDemoWorkspace,
  };

  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>;
}

export function usePurchases(): PurchaseContextValue {
  const ctx = useContext(PurchaseContext);
  if (!ctx) throw new Error('usePurchases must be used inside PurchaseProvider');
  return ctx;
}
