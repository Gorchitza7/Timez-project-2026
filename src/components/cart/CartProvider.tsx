"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { addCartItem, parseStoredCart } from "@/lib/cart";
import {
  CART_MAX_QUANTITY,
  CART_MIN_QUANTITY,
  CART_STORAGE_KEY,
} from "@/lib/constants";
import type { CartItem } from "@/lib/validation/cart";

interface CartState {
  items: CartItem[];
  revision: number;
  ready: boolean;
}
interface CartContextValue extends CartState {
  open: boolean;
  opening: number;
  message: { text: string; id: number } | null;
  cartButtonRef: RefObject<HTMLButtonElement | null>;
  openerRef: RefObject<HTMLElement | null>;
  openCart: (opener: HTMLElement) => void;
  closeCart: () => void;
  addItem: (productId: string, quantity: number, opener: HTMLElement) => void;
  changeQuantity: (productId: string, delta: number) => void;
  removeItem: (productId: string) => void;
  isCurrentRevision: (revision: number) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);
const initialState: CartState = { items: [], revision: 0, ready: false };

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initialState);
  const current = useRef(initialState);
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(0);
  const [message, setMessage] = useState<CartContextValue["message"]>(null);
  const messageId = useRef(0);
  const cartButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement>(null);

  const commit = useCallback((items: CartItem[], persist: boolean) => {
    if (
      !current.current.ready ||
      JSON.stringify(current.current.items) !== JSON.stringify(items)
    ) {
      const next = {
        items,
        ready: true,
        revision: current.current.revision + 1,
      };
      // Invalidate in-flight responses synchronously, before the next render/effect.
      current.current = next;
      setState(next);
    }
    if (persist) {
      try {
        const serialized = JSON.stringify(items);
        if (localStorage.getItem(CART_STORAGE_KEY) !== serialized) {
          localStorage.setItem(CART_STORAGE_KEY, serialized);
        }
      } catch {
        // A browser may deny storage. The cart remains usable in this tab.
      }
    }
  }, []);

  useEffect(() => {
    const read = (persist: boolean) => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(CART_STORAGE_KEY);
      } catch {
        /* In-memory cart. */
      }
      commit(parseStoredCart(stored), persist);
    };
    const frame = requestAnimationFrame(() => read(true));
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY || event.key === null) {
        // Never write in response to storage: no ping-pong between tabs.
        read(false);
        setMessage(null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage", onStorage);
    };
  }, [commit]);

  function openCart(opener: HTMLElement) {
    if (!open) {
      openerRef.current = opener;
      setOpening((value) => value + 1);
      setOpen(true);
    }
  }

  function addItem(productId: string, quantity: number, opener: HTMLElement) {
    if (
      !current.current.ready ||
      !Number.isInteger(quantity) ||
      quantity < CART_MIN_QUANTITY
    )
      return;
    const result = addCartItem(current.current.items, productId, quantity);
    commit(result.items, true);
    setMessage(
      result.message ? { text: result.message, id: ++messageId.current } : null,
    );
    openCart(opener);
  }

  function changeQuantity(productId: string, delta: number) {
    commit(
      current.current.items.map((item) =>
        item.productId === productId
          ? {
              ...item,
              quantity: Math.max(
                CART_MIN_QUANTITY,
                Math.min(CART_MAX_QUANTITY, item.quantity + delta),
              ),
            }
          : item,
      ),
      true,
    );
    setMessage(null);
  }

  function removeItem(productId: string) {
    commit(
      current.current.items.filter((item) => item.productId !== productId),
      true,
    );
    setMessage(null);
  }

  const isCurrentRevision = useCallback(
    (revision: number) => current.current.revision === revision,
    [],
  );

  return (
    <CartContext.Provider
      value={{
        ...state,
        open,
        opening,
        message,
        cartButtonRef,
        openerRef,
        openCart,
        closeCart: () => {
          setOpen(false);
          setMessage(null);
        },
        addItem,
        changeQuantity,
        removeItem,
        isCurrentRevision,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("CartProvider is required");
  return context;
}
