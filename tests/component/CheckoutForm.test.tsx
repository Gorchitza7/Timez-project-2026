import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { CartProvider } from "@/components/cart/CartProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { CartButton } from "@/components/cart/CartButton";
import { cartItemsSchema } from "@/lib/validation/cart";
import { consentText, orderErrorMessage } from "@/lib/validation/order";
import { cartResponse } from "../support/fixtures";
import { ORDER_KEY_STORAGE_KEY } from "@/lib/constants";

const fetchMock = vi.fn<typeof fetch>();
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const stored = () => JSON.parse(localStorage.getItem("timez-cart") ?? "[]");
const submit = () => screen.getByRole("button", { name: "Отправить заявку" });
const orderCalls = () =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/orders");
let orderReply: () => Promise<Response>;
let checkReply:
  | ((items: { productId: string; quantity: number }[]) => Promise<Response>)
  | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  orderReply = async () =>
    Response.json(
      { success: false, error: { code: "SERVER_ERROR" } },
      { status: 500 },
    );
  checkReply = undefined;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    if (url === "/api/orders") return orderReply();
    const items = cartItemsSchema.parse(JSON.parse(String(init?.body)));
    return checkReply ? checkReply(items) : Response.json(cartResponse(items));
  });
  vi.stubGlobal("fetch", fetchMock);
});
async function mount() {
  localStorage.setItem(
    "timez-cart",
    JSON.stringify([{ productId: "a", quantity: 2 }]),
  );
  render(
    <CartProvider>
      <CartButton />
      <CartDrawer />
    </CartProvider>,
  );
  await tick(20);
  fireEvent.click(screen.getByRole("button", { name: "Корзина: 2 шт." }));
  await tick();
  fireEvent.click(screen.getByRole("button", { name: "Оформить заявку" }));
}
function fill() {
  fireEvent.change(screen.getByRole("textbox", { name: "Имя" }), {
    target: { value: "Анна" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Телефон" }), {
    target: { value: "(067) 123-45-67" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Город" }), {
    target: { value: "Киев" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Комментарий" }), {
    target: { value: "После обеда" },
  });
  fireEvent.click(screen.getByRole("radio", { name: "Звонок" }));
  fireEvent.click(screen.getByRole("checkbox", { name: consentText }));
}
async function changeCart(
  items: { productId: string; quantity: number }[],
  event = true,
) {
  localStorage.setItem("timez-cart", JSON.stringify(items));
  if (event)
    fireEvent(window, new StorageEvent("storage", { key: "timez-cart" }));
  await tick(300);
}

it("показывает ошибки у полей, переводит фокус и сохраняет введённые данные", async () => {
  await mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Город" }), {
    target: { value: "Одесса" },
  });
  fireEvent.click(submit());
  expect(screen.getByRole("textbox", { name: "Имя" })).toHaveFocus();
  expect(screen.getByRole("textbox", { name: "Имя" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(
    screen.getByRole("textbox", { name: "Имя" }),
  ).toHaveAccessibleDescription("Введите имя");
  expect(screen.getByRole("radiogroup")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByRole("textbox", { name: "Город" })).toHaveValue("Одесса");
  expect(orderCalls()).toHaveLength(0);
  fireEvent.click(screen.getByRole("radio", { name: "Email" }));
  fireEvent.click(submit());
  expect(
    screen.getByRole("textbox", { name: "Email" }),
  ).toHaveAccessibleDescription("Введите email для выбранного способа связи");
});
it("сохраняет черновик при возврате и не сохраняет персональные данные в storage", async () => {
  await mount();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "← Корзина" }));
  fireEvent.click(screen.getByRole("button", { name: "Оформить заявку" }));
  expect(screen.getByRole("textbox", { name: "Имя" })).toHaveValue("Анна");
  expect(screen.getByRole("textbox", { name: "Комментарий" })).toHaveValue(
    "После обеда",
  );
  expect(screen.getByRole("checkbox", { name: consentText })).toBeChecked();
  expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
  expect(localStorage.length).toBe(2);
  expect(
    JSON.parse(localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null"),
  ).toEqual({
    key: expect.stringMatching(/^[0-9a-f-]{36}$/),
    items: [{ productId: "a", quantity: 2 }],
  });
  expect(JSON.stringify(localStorage)).not.toMatch(
    /Анна|После обеда|\+380671234567|Киев/,
  );
  expect(sessionStorage.length).toBe(0);
});
it("блокирует повторную отправку и показывает номер только из ответа", async () => {
  await mount();
  fill();
  let resolve!: (value: Response) => void;
  orderReply = () =>
    new Promise((done) => {
      resolve = done;
    });
  fireEvent.click(submit());
  fireEvent.submit(
    screen.getByRole("textbox", { name: "Имя" }).closest("form")!,
  );
  await tick();
  expect(screen.getByRole("button", { name: "Отправляем…" })).toBeDisabled();
  expect(orderCalls()).toHaveLength(1);
  expect(JSON.parse(String(orderCalls()[0][1]?.body))).toMatchObject({
    phone: "+380671234567",
    items: [{ productId: "a", quantity: 2 }],
  });
  await act(async () =>
    resolve(Response.json({ success: true, data: { orderNumber: "008731" } })),
  );
  expect(
    screen.getByRole("heading", { name: "Заявка №008731 принята" }),
  ).toHaveFocus();
  expect(stored()).toEqual([]);
  expect(localStorage.getItem(ORDER_KEY_STORAGE_KEY)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Продолжить покупки" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("ключ создаётся при открытии формы, переживает ошибки, возврат и перезагрузку", async () => {
  await mount();
  const first = JSON.parse(
    localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null",
  ).key;
  fill();
  fireEvent.click(submit());
  await tick();
  fireEvent.click(submit());
  await tick();
  expect(
    orderCalls().map(
      ([, init]) => JSON.parse(String(init?.body)).idempotencyKey,
    ),
  ).toEqual([first, first]);
  fireEvent.click(screen.getByRole("button", { name: "← Корзина" }));
  fireEvent.click(screen.getByRole("button", { name: "Оформить заявку" }));
  expect(
    JSON.parse(localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null").key,
  ).toBe(first);
  cleanup();
  await mount();
  expect(
    JSON.parse(localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null").key,
  ).toBe(first);
});
it("новое количество и состав сбрасывают ключ, включая изменения из другой вкладки", async () => {
  await mount();
  const first = JSON.parse(
    localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null",
  ).key;
  fireEvent.click(screen.getByRole("button", { name: "← Корзина" }));
  fireEvent.click(screen.getByRole("button", { name: /Увеличить количество/ }));
  expect(localStorage.getItem(ORDER_KEY_STORAGE_KEY)).toBeNull();
  await tick(300);
  fireEvent.click(screen.getByRole("button", { name: "Оформить заявку" }));
  const second = JSON.parse(
    localStorage.getItem(ORDER_KEY_STORAGE_KEY) ?? "null",
  ).key;
  expect(second).not.toBe(first);
  await changeCart([{ productId: "b", quantity: 1 }]);
  fill();
  fireEvent.click(submit());
  await tick();
  const body = JSON.parse(String(orderCalls()[0][1]?.body));
  expect(body.idempotencyKey).not.toBe(second);
  expect(body.items).toEqual([{ productId: "b", quantity: 1 }]);
});
it("при запрете записи в storage повтор использует ключ из памяти", async () => {
  await mount();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("denied");
  });
  fill();
  fireEvent.click(submit());
  await tick();
  fireEvent.click(submit());
  await tick();
  const keys = orderCalls().map(
    ([, init]) => JSON.parse(String(init?.body)).idempotencyKey,
  );
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});
it("показывает список недоступных позиций и сохраняет форму и корзину", async () => {
  await mount();
  fill();
  orderReply = async () =>
    Response.json(
      {
        success: false,
        error: {
          code: "UNAVAILABLE_ITEMS",
          items: [
            {
              productId: "a",
              name: "Тестовый товар a",
              reason: "out_of_stock",
            },
          ],
        },
      },
      { status: 409 },
    );
  fireEvent.click(submit());
  await tick();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Тестовый товар a — нет в наличии",
  );
  expect(screen.getByRole("textbox", { name: "Телефон" })).toHaveValue(
    "(067) 123-45-67",
  );
  expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
  fireEvent.click(screen.getByRole("button", { name: "Вернуться в корзину" }));
  expect(screen.getByRole("dialog", { name: "Корзина" })).toBeInTheDocument();
});
it.each(["500", "404", "network", "invalid", "false-success"])(
  "сохраняет данные при ошибке %s",
  async (kind) => {
    await mount();
    fill();
    orderReply = async () => {
      if (kind === "network") throw new Error("offline");
      if (kind === "404") return new Response("Not found", { status: 404 });
      if (kind === "invalid") return Response.json({ success: true, data: {} });
      if (kind === "false-success")
        return Response.json(
          { success: true, data: { orderNumber: "123" } },
          { status: 500 },
        );
      return Response.json(
        { success: false, error: { code: "SERVER_ERROR" } },
        { status: 500 },
      );
    };
    fireEvent.click(submit());
    await tick();
    expect(screen.getByText(orderErrorMessage)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Имя" })).toHaveValue("Анна");
    expect(screen.getByRole("textbox", { name: "Комментарий" })).toHaveValue(
      "После обеда",
    );
    expect(stored()).toEqual([{ productId: "a", quantity: 2 }]);
    expect(submit()).toBeEnabled();
  },
);
it("проверяет обновлённую корзину из другой вкладки перед отправкой", async () => {
  await mount();
  fill();
  await changeCart([
    { productId: "a", quantity: 3 },
    { productId: "b", quantity: 1 },
  ]);
  expect(
    screen.getByRole("region", { name: "Состав заявки" }),
  ).toHaveTextContent("400");
  fireEvent.click(submit());
  await tick();
  expect(JSON.parse(String(orderCalls()[0][1]?.body)).items).toEqual([
    { productId: "a", quantity: 3 },
    { productId: "b", quantity: 1 },
  ]);
});
it("не отправляет устаревшую корзину, изменённую во время повторной проверки", async () => {
  await mount();
  fill();
  let resolve!: (value: Response) => void;
  checkReply = () =>
    new Promise((done) => {
      resolve = done;
    });
  fireEvent.click(submit());
  await tick();
  const old = resolve;
  await changeCart([{ productId: "a", quantity: 4 }]);
  await act(async () =>
    old(Response.json(cartResponse([{ productId: "a", quantity: 2 }]))),
  );
  expect(orderCalls()).toHaveLength(0);
  expect(screen.getByText(/Состав корзины изменился/)).toBeInTheDocument();
});
it("после успеха вычитает только отправленное количество, включая отложенное storage-событие", async () => {
  await mount();
  fill();
  let resolve!: (value: Response) => void;
  orderReply = () =>
    new Promise((done) => {
      resolve = done;
    });
  fireEvent.click(submit());
  await tick();
  await changeCart(
    [
      { productId: "a", quantity: 5 },
      { productId: "b", quantity: 1 },
    ],
    false,
  );
  await act(async () =>
    resolve(Response.json({ success: true, data: { orderNumber: "4567" } })),
  );
  expect(stored()).toEqual([
    { productId: "a", quantity: 3 },
    { productId: "b", quantity: 1 },
  ]);
});
it("блокирует оформление при пустой корзине и ошибке проверки", async () => {
  await mount();
  fireEvent.click(screen.getByRole("button", { name: "← Корзина" }));
  checkReply = async () => new Response(null, { status: 500 });
  await changeCart([{ productId: "a", quantity: 3 }]);
  expect(
    screen.getByRole("button", { name: "Оформить заявку" }),
  ).toBeDisabled();
  await changeCart([]);
  expect(
    screen.getByRole("button", { name: "Оформить заявку" }),
  ).toBeDisabled();
});
it("не отправляет заявку, если повторная проверка выявила недоступность", async () => {
  await mount();
  fill();
  checkReply = async (items) => {
    const response = cartResponse(items);
    return Response.json({
      success: true,
      data: {
        items: response.data.items.map((item) => ({
          ...item,
          status: "out_of_stock",
          lineTotal: null,
        })),
        total: 0,
      },
    });
  };
  fireEvent.click(submit());
  await tick();
  expect(orderCalls()).toHaveLength(0);
  expect(
    screen.getByRole("button", { name: "Вернуться в корзину" }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Состав заявки" })).getByText(
      "Недоступен",
    ),
  ).toBeInTheDocument();
});
