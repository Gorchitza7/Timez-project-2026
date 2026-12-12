import assert from "node:assert/strict";
import test from "node:test";
import { addCartItem, parseStoredCart } from "../src/lib/cart";
import { cartItemsSchema } from "../src/lib/validation/cart";

test("storage discards corruption and invalid quantities, merges IDs and removes product fields", () => {
  for (const value of [null, "{broken", "null", "{}", "42"]) {
    assert.deepEqual(parseStoredCart(value), []);
  }
  const items = parseStoredCart(
    JSON.stringify([
      { productId: "a", quantity: 3, price: 999 },
      { productId: "a", quantity: 8 },
      { productId: "b", quantity: 11 },
      ...[0, -1, 1.5, "2", null].map((quantity) => ({
        productId: "invalid",
        quantity,
      })),
      null,
      {},
      { productId: " ", quantity: 1 },
    ]),
  );
  assert.deepEqual(items, [
    { productId: "a", quantity: 10 },
    { productId: "b", quantity: 10 },
  ]);
  assert.equal(cartItemsSchema.safeParse(items).success, true);
});

test("storage keeps 50 unique items and still merges a later duplicate", () => {
  const items = Array.from({ length: 51 }, (_, index) => ({
    productId: `p${index}`,
    quantity: 1,
  }));
  const restored = parseStoredCart(
    JSON.stringify([...items, { productId: "p0", quantity: 2 }]),
  );
  assert.equal(restored.length, 50);
  assert.equal(restored[0].quantity, 3);
  assert.equal(restored.at(-1)?.productId, "p49");
});

test("adding at limits preserves cart and returns the agreed messages", () => {
  const items = Array.from({ length: 50 }, (_, index) => ({
    productId: `p${index}`,
    quantity: 1,
  }));
  const full = addCartItem(items, "new", 1);
  assert.deepEqual(full.items, items);
  assert.equal(full.message, "В корзине может быть не более 50 разных товаров");
  const repeated = addCartItem(items, "p0", 10);
  assert.equal(repeated.items.length, 50);
  assert.equal(repeated.items[0].quantity, 10);
  assert.equal(repeated.message, "Максимум 10 шт. одного товара");
  assert.equal(items[0].quantity, 1);
});

test("API validation rejects duplicate IDs, extra fields, invalid counts and 51 items", () => {
  for (const quantity of [0, -1, 1.5, 11, "2", null]) {
    assert.equal(
      cartItemsSchema.safeParse([{ productId: "p", quantity }]).success,
      false,
    );
  }
  assert.equal(
    cartItemsSchema.safeParse([{ productId: "p", quantity: 1, price: 1 }])
      .success,
    false,
  );
  assert.equal(
    cartItemsSchema.safeParse([
      { productId: "p", quantity: 1 },
      { productId: "p", quantity: 2 },
    ]).success,
    false,
  );
  assert.equal(
    cartItemsSchema.safeParse(
      Array.from({ length: 51 }, (_, i) => ({
        productId: `p${i}`,
        quantity: 1,
      })),
    ).success,
    false,
  );
  assert.equal(cartItemsSchema.safeParse([]).success, true);
  assert.equal(
    cartItemsSchema.safeParse([{ productId: "p", quantity: 10 }]).success,
    true,
  );
});
