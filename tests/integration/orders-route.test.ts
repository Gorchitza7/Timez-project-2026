import { beforeEach, expect, it, vi } from "vitest";
import { Prisma } from "@/server/generated/prisma/client";
import {
  orderDb,
  orderTx,
  orderInput,
  resetOrderDb,
  products,
  notification,
  uniqueConflict,
} from "../support/order-db";
vi.mock("@/server/db", () => ({ getDb: () => orderDb }));
import { POST } from "@/app/api/orders/route";
import * as telegram from "@/server/integrations/telegram";

const request = (body: unknown = orderInput) =>
  new Request("http://localhost/api/orders", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  resetOrderDb();
  fetchMock.mockReset().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:synthetic-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "-123");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("сохраняет заявку и снимки одной транзакцией, считает Decimal и уведомляет после commit", async () => {
  const events: string[] = [];
  orderDb.$transaction.mockImplementation(
    async (run: (tx: typeof orderTx) => Promise<unknown>) => {
      const result = await run(orderTx);
      expect(fetchMock).not.toHaveBeenCalled();
      events.push("commit");
      return result;
    },
  );
  fetchMock.mockImplementation(async () => {
    events.push("telegram");
    return Response.json({ ok: true });
  });
  const response = await POST(
    request({ ...orderInput, email: "", comment: "После обеда" }),
  );
  expect(response.status).toBe(201);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    success: true,
    data: { orderNumber: "0012" },
  });
  expect(orderDb.$transaction).toHaveBeenCalledTimes(1);
  expect(orderTx.product.findMany).toHaveBeenCalledWith({
    where: { id: { in: ["a", "b"] }, deletedAt: null },
    select: {
      id: true,
      name: true,
      price: true,
      availability: true,
      brand: { select: { name: true } },
    },
  });
  expect(orderTx.order.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        idempotencyKey: orderInput.idempotencyKey,
        name: orderInput.name,
        phone: orderInput.phone,
        city: "Киев",
        contactMethod: "CALL",
        email: null,
        comment: "После обеда",
        consentAt: expect.any(Date),
        total: new Prisma.Decimal("57.02"),
        items: {
          create: [
            {
              product: { connect: { id: "a" } },
              name: "Часы A",
              brandName: "Марка A",
              price: new Prisma.Decimal("12.34"),
              quantity: 3,
            },
            {
              product: { connect: { id: "b" } },
              name: "Часы B",
              brandName: "Марка B",
              price: new Prisma.Decimal("10"),
              quantity: 2,
            },
          ],
        },
      },
    }),
  );
  expect(events).toEqual(["commit", "telegram"]);
});
it("повтор возвращает только прежний номер, даже если товары/форма изменились", async () => {
  orderDb.order.findUnique.mockResolvedValue({ id: 12 });
  const response = await POST(
    request({
      ...orderInput,
      name: "Другое имя",
      items: [{ productId: "missing", quantity: 1 }],
    }),
  );
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({
    success: true,
    data: { orderNumber: "0012" },
  });
  expect(orderDb.$transaction).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});
it("два параллельных запроса: проигравший читает победителя после rollback, уведомление одно", async () => {
  let release!: () => void;
  const bothStarted = new Promise<void>((resolve) => {
    release = resolve;
  });
  let finish!: () => void;
  const firstFinished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let transactions = 0;
  let committed = false;
  let rollback = false;
  orderDb.order.findUnique.mockImplementation(async () => {
    if (committed) expect(rollback).toBe(true);
    return committed ? { id: 12 } : null;
  });
  orderDb.$transaction.mockImplementation(
    async (run: (tx: typeof orderTx) => Promise<unknown>) => {
      const position = ++transactions;
      if (position === 2) release();
      await bothStarted;
      if (position === 1) {
        try {
          const result = await run(orderTx);
          committed = true;
          return result;
        } finally {
          finish();
        }
      }
      // Моделируем ожидание уникального индекса до завершения первой транзакции.
      await firstFinished;
      rollback = true;
      throw uniqueConflict();
    },
  );
  const responses = await Promise.all([POST(request()), POST(request())]);
  expect(transactions).toBe(2);
  for (const response of responses) {
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      success: true,
      data: { orderNumber: "0012" },
    });
  }
  expect(orderTx.order.create).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("возвращает все недоступные позиции без записи и без уведомления", async () => {
  orderTx.product.findMany.mockResolvedValue([
    { ...products()[0], availability: "OUT_OF_STOCK" },
  ]);
  const response = await POST(
    request({
      ...orderInput,
      items: [
        { productId: "a", quantity: 1 },
        { productId: "deleted", quantity: 1 },
        { productId: "missing", quantity: 1 },
      ],
    }),
  );
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "UNAVAILABLE_ITEMS",
      items: [
        { productId: "a", name: "Часы A", reason: "out_of_stock" },
        { productId: "deleted", name: "Удалённый товар", reason: "removed" },
        { productId: "missing", name: "Удалённый товар", reason: "removed" },
      ],
    },
  });
  expect(orderTx.order.create).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
  orderTx.product.findMany.mockResolvedValue(products());
  expect((await POST(request())).status).toBe(201);
});
it.each([
  null,
  {},
  { ...orderInput, idempotencyKey: "bad" },
  { ...orderInput, idempotencyKey: undefined },
  { ...orderInput, consent: false },
  { ...orderInput, phone: "bad" },
  { ...orderInput, items: [] },
  { ...orderInput, items: [{ productId: "a", quantity: 0 }] },
  { ...orderInput, items: [{ productId: "a", quantity: 11 }] },
  { ...orderInput, items: [{ productId: "a", quantity: 1.5 }] },
  {
    ...orderInput,
    items: [
      { productId: "a", quantity: 1 },
      { productId: "a", quantity: 1 },
    ],
  },
  { ...orderInput, total: 1 },
  { ...orderInput, items: [{ productId: "a", quantity: 1, price: 1 }] },
])("отклоняет неверный запрос и подмену суммы до БД %#", async (body) => {
  const response = await POST(request(body));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    success: false,
    error: { code: "VALIDATION_ERROR" },
  });
  expect(orderDb.order.findUnique).not.toHaveBeenCalled();
  expect(orderDb.$transaction).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});
it("повреждённый JSON не раскрывается", async () => {
  const response = await POST(
    new Request("http://localhost/api/orders", {
      method: "POST",
      body: "{secret",
    }),
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    success: false,
    error: { code: "INVALID_JSON" },
  });
  expect(orderDb.order.findUnique).not.toHaveBeenCalled();
});
it.each(["read", "write", "commit", "unrelated-conflict"])(
  "сбой %s: нет успеха или уведомления, наружу и в журнал только безопасный код",
  async (stage) => {
    const error = new Error("secret PII phone token database URL");
    if (stage === "read") orderTx.product.findMany.mockRejectedValue(error);
    if (stage === "write") orderTx.order.create.mockRejectedValue(error);
    if (stage === "commit")
      orderDb.$transaction.mockImplementation(
        async (run: (tx: typeof orderTx) => Promise<unknown>) => {
          await run(orderTx);
          throw error;
        },
      );
    if (stage === "unrelated-conflict")
      orderTx.order.create.mockRejectedValue(uniqueConflict("id"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "SERVER_ERROR" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      "ORDER_CREATE_FAILED",
    );
  },
);
it.each(["reject", "http", "api", "timeout", "disabled"])(
  "Telegram %s не меняет подтверждение сохранённой заявки",
  async (failure) => {
    if (failure === "reject")
      fetchMock.mockRejectedValue(new Error("secret URL and PII"));
    if (failure === "http")
      fetchMock.mockResolvedValue(
        Response.json({ description: "secret" }, { status: 500 }),
      );
    if (failure === "api")
      fetchMock.mockResolvedValue(
        Response.json({ ok: false, description: "secret" }),
      );
    if (failure === "disabled") vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    if (failure === "timeout") {
      vi.useFakeTimers();
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => reject(new Error("secret timeout URL")),
              { once: true },
            );
          }),
      );
    }
    const pending = POST(request());
    if (failure === "timeout") await vi.advanceTimersByTimeAsync(5_000);
    const response = await pending;
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      success: true,
      data: { orderNumber: "0012" },
    });
    expect(orderTx.order.create).toHaveBeenCalledTimes(1);
    if (failure === "disabled") expect(fetchMock).not.toHaveBeenCalled();
    else
      expect(console.error).toHaveBeenCalledExactlyOnceWith(
        failure === "timeout" ? "TELEGRAM_TIMEOUT" : "TELEGRAM_DELIVERY_FAILED",
        { orderNumber: 12 },
      );
  },
);
it("повтор не вызывает notifyNewOrder", async () => {
  orderDb.order.findUnique.mockResolvedValue({ id: notification().id });
  const notify = vi.spyOn(telegram, "notifyNewOrder");
  await POST(request());
  expect(notify).not.toHaveBeenCalled();
});
