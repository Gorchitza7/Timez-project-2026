import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { CartProvider } from "@/components/cart/CartProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { CartButton } from "@/components/cart/CartButton";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { cartItemsSchema } from "@/lib/validation/cart";
import { cartResponse } from "../support/fixtures";

const key = "timez-cart";
const tick = (ms = 300) => act(() => vi.advanceTimersByTimeAsync(ms));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (_input, init) => {
    const items = cartItemsSchema.parse(JSON.parse(String(init?.body)));
    return Response.json(cartResponse(items));
  });
  vi.stubGlobal("fetch", fetchMock);
});

async function mount(quantity = 1) {
  render(
    <CartProvider>
      <CartButton />
      <AddToCartButton
        productId="a"
        availability="IN_STOCK"
        quantity={quantity}
      />
      <CartDrawer />
    </CartProvider>,
  );
  await tick(20);
}
const drawer = () => within(screen.getByRole("dialog", { name: "Корзина" }));
const add = () => screen.getByRole("button", { name: "Добавить в корзину" });
const close = () => drawer().getByRole("button", { name: "Закрыть корзину" });
const stored = () => JSON.parse(localStorage.getItem(key) ?? "null");

it("добавляет товар, открывает панель, показывает серверный итог и хранит только ID/количество", async () => {
  await mount(2);
  fireEvent.click(add());
  await tick(0);
  expect(
    drawer().getByRole("link", { name: "Тестовый товар a" }),
  ).toBeInTheDocument();
  expect(drawer().getAllByText("200 ₴")).toHaveLength(2);
  expect(
    screen.getByRole("button", { name: "Корзина: 2 шт." }),
  ).toBeInTheDocument();
  expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("повторное добавление объединяет товар и ограничивает количество десятью", async () => {
  await mount(6);
  fireEvent.click(add());
  await tick(0);
  fireEvent.click(close());
  fireEvent.click(add());
  await tick(0);
  expect(drawer().getAllByRole("listitem")).toHaveLength(1);
  expect(drawer().getByRole("alert")).toHaveTextContent(
    "Максимум 10 шт. одного товара",
  );
  expect(stored()).toEqual([{ productId: "a", quantity: 10 }]);
  expect(
    drawer().getByRole("button", { name: /Увеличить количество/ }),
  ).toBeDisabled();
});
it("не добавляет 51-й товар и показывает причину", async () => {
  const items = Array.from({ length: 50 }, (_, i) => ({
    productId: `p${i}`,
    quantity: 1,
  }));
  localStorage.setItem(key, JSON.stringify(items));
  await mount();
  fireEvent.click(add());
  await tick(0);
  expect(drawer().getByRole("alert")).toHaveTextContent(
    "В корзине может быть не более 50 разных товаров",
  );
  expect(stored()).toEqual(items);
});
it("удаляет последнюю позицию и предлагает перейти в каталог без запроса для пустой корзины", async () => {
  await mount();
  fireEvent.click(add());
  await tick(0);
  fetchMock.mockClear();
  fireEvent.click(
    drawer().getByRole("button", { name: /Удалить .* из корзины/ }),
  );
  await tick();
  expect(drawer().getByText("Ваша корзина пока пуста.")).toBeInTheDocument();
  expect(
    drawer().getByRole("link", { name: "Перейти в каталог" }),
  ).toHaveAttribute("href", "/catalog");
  expect(drawer().queryByText("Итого")).not.toBeInTheDocument();
  expect(stored()).toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("открывает изначально пустую корзину без API", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "Корзина" }));
  await tick();
  expect(drawer().getByText("Ваша корзина пока пуста.")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});
it.each(["network", "http", "invalid"])(
  "ошибка API %s сохраняет товары, скрывает цены; Повторить восстанавливает данные",
  async (failure) => {
    if (failure === "network")
      fetchMock.mockRejectedValueOnce(new Error("offline"));
    else
      fetchMock.mockResolvedValueOnce(
        failure === "http"
          ? new Response(null, { status: 500 })
          : Response.json({ invalid: true }),
      );
    await mount(2);
    fireEvent.click(add());
    await tick(0);
    expect(drawer().getByRole("alert")).toHaveTextContent(
      "Ваши товары сохранены",
    );
    expect(drawer().queryByText(/₴/)).not.toBeInTheDocument();
    expect(drawer().queryByText("Итого")).not.toBeInTheDocument();
    expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
    fireEvent.click(drawer().getByRole("button", { name: "Повторить" }));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(drawer().queryByRole("alert")).not.toBeInTheDocument();
    expect(drawer().getByText("Итого")).toBeInTheDocument();
  },
);
it("меняет количество сразу, скрывает старые цены и проверяет через 300 мс после последнего изменения", async () => {
  await mount();
  fireEvent.click(add());
  await tick(0);
  expect(
    drawer().getByRole("button", { name: /Уменьшить количество/ }),
  ).toBeDisabled();
  fireEvent.click(
    drawer().getByRole("button", { name: /Увеличить количество/ }),
  );
  expect(
    screen.getByRole("button", { name: "Корзина: 2 шт." }),
  ).toBeInTheDocument();
  expect(drawer().queryByText(/₴/)).not.toBeInTheDocument();
  await tick(200);
  fireEvent.click(
    drawer().getByRole("button", { name: /Увеличить количество/ }),
  );
  await tick(299);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await tick(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(drawer().getAllByText("300 ₴")).toHaveLength(2);
});
it("синхронизирует storage без обратной записи и обновляет открытый виджет", async () => {
  await mount();
  fireEvent.click(add());
  await tick(0);
  localStorage.setItem(key, JSON.stringify([{ productId: "b", quantity: 3 }]));
  const write = vi.spyOn(Storage.prototype, "setItem");
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", {
        key,
        newValue: localStorage.getItem(key),
        storageArea: localStorage,
      }),
    ),
  );
  expect(
    screen.getByRole("button", { name: "Корзина: 3 шт." }),
  ).toBeInTheDocument();
  await tick();
  expect(
    drawer().getByRole("link", { name: "Тестовый товар b" }),
  ).toBeInTheDocument();
  expect(
    drawer().queryByRole("link", { name: "Тестовый товар a" }),
  ).not.toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});
it("реагирует на очистку storage, игнорирует чужой ключ", async () => {
  await mount();
  fireEvent.click(add());
  await tick(0);
  localStorage.clear();
  act(() =>
    window.dispatchEvent(new StorageEvent("storage", { key: "another-key" })),
  );
  expect(
    screen.getByRole("button", { name: "Корзина: 1 шт." }),
  ).toBeInTheDocument();
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: null })));
  expect(drawer().getByText("Ваша корзина пока пуста.")).toBeInTheDocument();
});
it("устаревший ответ не перезаписывает новые количество, цены и итог", async () => {
  let resolveOld!: (value: Response) => void;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        resolveOld = resolve;
      }),
  );
  await mount();
  fireEvent.click(add());
  fireEvent.click(
    drawer().getByRole("button", { name: /Увеличить количество/ }),
  );
  await tick();
  expect(drawer().getAllByText("200 ₴")).toHaveLength(2);
  await act(async () => {
    resolveOld(
      Response.json(cartResponse([{ productId: "a", quantity: 1 }], 999)),
    );
  });
  expect(drawer().getAllByText("200 ₴")).toHaveLength(2);
  expect(drawer().queryByText(/999/)).not.toBeInTheDocument();
  expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
});
it("устаревшая ошибка после удаления не возвращает сообщение или товар", async () => {
  let rejectOld!: (reason: Error) => void;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise<Response>((_resolve, reject) => {
        rejectOld = reject;
      }),
  );
  await mount();
  fireEvent.click(add());
  fireEvent.click(
    drawer().getByRole("button", { name: /Удалить .* из корзины/ }),
  );
  await act(async () => {
    rejectOld(new Error("late error"));
  });
  expect(drawer().getByText("Ваша корзина пока пуста.")).toBeInTheDocument();
  expect(drawer().queryByRole("alert")).not.toBeInTheDocument();
});
it("при повторном открытии сразу перепроверяет цены", async () => {
  await mount();
  fireEvent.click(add());
  await tick(0);
  fireEvent.click(close());
  fetchMock.mockResolvedValueOnce(
    Response.json(cartResponse([{ productId: "a", quantity: 1 }], 250)),
  );
  fireEvent.click(screen.getByRole("button", { name: "Корзина: 1 шт." }));
  await tick(0);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(drawer().getAllByText("250 ₴")).toHaveLength(2);
});
