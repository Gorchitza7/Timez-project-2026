import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Prisma } from "@/server/generated/prisma/client";
import { ADMIN_SESSION_COOKIE } from "@/lib/constants";

const state = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/server/db", () => ({
  getDb: () => ({ product: { findMany: state.findMany } }),
}));

import sitemap, { dynamic } from "@/app/sitemap";
import robots from "@/app/robots";
import { metadata as adminMetadata } from "@/app/manage-store/layout";
import { proxy, config } from "@/proxy";

beforeEach(() => {
  state.findMany.mockReset();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test");
});

it("robots запрещает панель и API и ссылается на sitemap настроенного сайта", () => {
  expect(robots()).toEqual({
    rules: { userAgent: "*", allow: "/", disallow: ["/manage-store", "/api"] },
    sitemap: "https://shop.example.test/sitemap.xml",
  });
});

it("sitemap читает все неудалённые товары без фильтра наличия и без лимита каталога", async () => {
  const date = new Date("2026-01-01T12:00:00Z");
  const rows = Array.from({ length: 30 }, (_, index) => ({
    slug: `model-${String(index).padStart(2, "0")}`,
    updatedAt: date,
    deletedAt: index === 0 ? date : null,
    availability: index % 2 ? "OUT_OF_STOCK" : "IN_STOCK",
  }));
  state.findMany.mockImplementation(
    async (args: Prisma.ProductFindManyArgs) => {
      expect(args).toEqual({
        where: { deletedAt: null },
        select: { slug: true, updatedAt: true },
        orderBy: { slug: "asc" },
      });
      return rows
        .filter((row) => row.deletedAt === null)
        .map(({ slug, updatedAt }) => ({ slug, updatedAt }));
    },
  );
  const result = await sitemap();
  expect(dynamic).toBe("force-dynamic");
  expect(result.slice(0, 4)).toEqual(
    ["/", "/catalog", "/brands", "/about"].map((path) => ({
      url: new URL(path, "https://shop.example.test").href,
    })),
  );
  expect(result).toHaveLength(33);
  expect(result.some((item) => item.url.endsWith("/model-00"))).toBe(false);
  expect(result).toContainEqual({
    url: "https://shop.example.test/product/model-01",
    lastModified: date,
  });
  rows[1].deletedAt = date;
  rows.push({
    slug: "new-model",
    updatedAt: date,
    deletedAt: null,
    availability: "ON_ORDER",
  });
  const updated = await sitemap();
  expect(updated.some((item) => item.url.endsWith("/model-01"))).toBe(false);
  expect(updated).toContainEqual({
    url: "https://shop.example.test/product/new-model",
    lastModified: date,
  });
  expect(state.findMany).toHaveBeenCalledTimes(2);
});

it("пустой каталог оставляет разделы; сбой БД не маскируется пустым sitemap", async () => {
  state.findMany.mockResolvedValueOnce([]);
  expect(await sitemap()).toHaveLength(4);
  state.findMany.mockRejectedValueOnce(new Error("Database unavailable"));
  await expect(sitemap()).rejects.toThrow("Database unavailable");
});

it.each([
  "/manage-store",
  "/manage-store/products",
  "/manage-store/products/any-id",
  "/manage-store/about",
  "/manage-store/orders/1",
  "/manage-store/session-expired",
  "/manage-store/unknown",
])(
  "панель %s закрыта в metadata и заголовках как с cookie, так и без неё",
  (path) => {
    expect(adminMetadata.robots).toEqual({ index: false, follow: false });
    expect(config.matcher).toEqual(["/manage-store/:path*"]);
    for (const hasCookie of [false, true]) {
      const request = new NextRequest(`https://shop.example.test${path}`, {
        headers: hasCookie
          ? { cookie: `${ADMIN_SESSION_COOKIE}=synthetic` }
          : {},
      });
      const response = proxy(request);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      if (!hasCookie && path !== "/manage-store")
        expect(response.status).toBe(303);
    }
  },
);
