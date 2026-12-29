import { beforeEach, expect, it, vi } from "vitest";
import { db, resetCatalogSource, source } from "../support/catalog-db";
import { formatPrice } from "@/lib/format";

vi.mock("@/server/db", () => ({ getDb: () => db }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("next/font/google", () => ({
  Cinzel: () => ({ variable: "cinzel" }),
  Cormorant_Garamond: () => ({ variable: "cormorant" }),
  Manrope: () => ({ variable: "manrope" }),
}));

import { generateMetadata as rootMetadata } from "@/app/layout";
import { generateMetadata as homeMetadata } from "@/app/(public)/page";
import { generateMetadata as catalogMetadata } from "@/app/(public)/catalog/page";
import { generateMetadata as productMetadata } from "@/app/(public)/product/[slug]/page";
import { generateMetadata as brandsMetadata } from "@/app/(public)/brands/page";
import { generateMetadata as aboutMetadata } from "@/app/(public)/about/page";
import { metadata as publicNotFoundMetadata } from "@/app/(public)/not-found";
import { metadata as rootNotFoundMetadata } from "@/app/not-found";

beforeEach(() => {
  resetCatalogSource();
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test");
});

it("корневые метаданные используют настроенный origin и общий шаблон", () => {
  expect(rootMetadata()).toEqual({
    metadataBase: new URL("https://shop.example.test"),
    title: { default: "TIMEZ — часовой бутик", template: "%s | TIMEZ" },
  });
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3100");
  expect(rootMetadata().metadataBase).toEqual(
    new URL("http://localhost:3100/"),
  );
});

it("главная и бренды отражают текущие справочники, включая новый бренд", async () => {
  source.brands = [
    {
      slug: "new-brand",
      name: "Новый бренд",
      imagePath: null,
      showOnBrandsPage: true,
    },
  ];
  source.products = [];
  const home = await homeMetadata();
  const brands = await brandsMetadata();
  expect(home.description).toContain("Новый бренд");
  expect(brands.description).toContain("Новый бренд");
  expect(home.openGraph).toMatchObject({
    url: "/",
    type: "website",
    title: "TIMEZ — часовой бутик",
    images: [{ url: "/images/temp/hero-watch.png" }],
  });
  expect(home.alternates?.canonical).toBe("/");
  expect(brands.alternates?.canonical).toBe("/brands");
  source.brands = [];
  expect((await homeMetadata()).description).not.toContain("Новый бренд");
  expect((await brandsMetadata()).description).not.toContain("Новый бренд");
});

it("каталог учитывает оба фильтра, страницу и noindex для сортировки", async () => {
  const original = source.products[0];
  const brand = source.brands.find((item) => item.slug === original.brandSlug)!;
  const category = source.categories.find(
    (item) => item.slug === original.categorySlug,
  )!;
  brand.name = "Новая марка";
  category.name = "Новая категория";
  source.products = Array.from({ length: 25 }, (_, index) => ({
    ...original,
    id: `p-${index}`,
    slug: `product-${index}`,
  }));
  const params = { brand: brand.slug, category: category.slug, page: "2" };
  const result = await catalogMetadata({
    searchParams: Promise.resolve(params),
  });
  expect(result.title).toBe("Новая марка — Новая категория — страница 2");
  expect(result.description).toContain(
    "Новая марка — Новая категория — страница 2",
  );
  expect(result.alternates?.canonical).toBe(
    `/catalog?brand=${brand.slug}&category=${category.slug}&page=2`,
  );
  expect(result.robots).toBeUndefined();
  for (const sort of ["price_asc", "price_desc", "default", "invalid", ""]) {
    const sorted = await catalogMetadata({
      searchParams: Promise.resolve({ ...params, sort }),
    });
    expect(sorted.robots).toEqual({ index: false, follow: true });
    expect(sorted.alternates).toEqual(result.alternates);
  }
  const first = await catalogMetadata({
    searchParams: Promise.resolve({
      brand: brand.slug,
      category: category.slug,
    }),
  });
  expect(first.title).not.toEqual(result.title);
  expect(first.description).not.toEqual(result.description);
  expect(first.alternates?.canonical).not.toContain("page=");
});

it("метаданные следуют перенаправлению нормализованной страницы каталога", async () => {
  source.products = [];
  await expect(
    catalogMetadata({ searchParams: Promise.resolve({ page: "1" }) }),
  ).rejects.toThrow("redirect:/catalog");
  await expect(
    catalogMetadata({
      searchParams: Promise.resolve({ page: "999", brand: "unknown" }),
    }),
  ).rejects.toThrow("redirect:/catalog?brand=unknown");
  const empty = await catalogMetadata({
    searchParams: Promise.resolve({ brand: "unknown" }),
  });
  expect(empty.title).toBe("Товары не найдены");
  expect(empty.alternates?.canonical).toBe("/catalog?brand=unknown");
});

it("товар использует текущие название, бренд, цену, наличие и первое фото по позиции", async () => {
  const product = source.products[0];
  const brand = source.brands.find((item) => item.slug === product.brandSlug)!;
  brand.name = "Новая марка";
  product.name = "Новая модель";
  product.price = 12345.67;
  product.availability = "ON_ORDER";
  product.photos = [
    { path: "/second.png", position: 1 },
    { path: "/main.png", position: 0 },
  ];
  const args = { params: Promise.resolve({ slug: product.slug }) };
  const result = await productMetadata(args);
  expect(result.title).toBe(
    `Новая марка Новая модель — ${formatPrice(12345.67)}`,
  );
  expect(result.description).toContain(formatPrice(12345.67));
  expect(result.description).toContain("Под заказ");
  expect(result.alternates?.canonical).toBe(`/product/${product.slug}`);
  expect(result.openGraph).toMatchObject({
    images: [{ url: "/main.png", alt: "Новая марка Новая модель" }],
    url: `/product/${product.slug}`,
  });
  product.price = 999;
  product.name = "Изменённая модель";
  product.photos = [];
  const updated = await productMetadata(args);
  expect(updated.title).toBe(
    `Новая марка Изменённая модель — ${formatPrice(999)}`,
  );
  expect(updated.openGraph).toMatchObject({ images: [] });
  expect(db.product.findUnique).toHaveBeenCalledTimes(2);
});

it("отсутствующий и удалённый товар вызывают 404; оба 404 имеют собственные метаданные", async () => {
  await expect(
    productMetadata({ params: Promise.resolve({ slug: "unknown" }) }),
  ).rejects.toThrow("notFound");
  source.products[0].deletedAt = new Date();
  await expect(
    productMetadata({
      params: Promise.resolve({ slug: source.products[0].slug }),
    }),
  ).rejects.toThrow("notFound");
  expect(rootNotFoundMetadata).toEqual(publicNotFoundMetadata);
  expect(rootNotFoundMetadata).toMatchObject({
    title: { absolute: "404 — Страница не найдена | TIMEZ" },
    robots: { index: false },
  });
  expect(rootNotFoundMetadata.description).toContain("не найдена");
});

it("О магазине использует ShopInfo; все разделы имеют уникальные title и description", async () => {
  source.shop = {
    title: "Новый магазин",
    text: "Текущая история магазина.",
    images: [],
    contacts: {
      phone: "",
      email: "",
      address: "",
      workingHours: "",
      telegram: "",
      instagram: "",
    },
  };
  const about = await aboutMetadata();
  expect(about.description).toBe(
    "О магазине TIMEZ. Новый магазин. Текущая история магазина.",
  );
  expect(about.alternates?.canonical).toBe("/about");
  const pages = await Promise.all([
    homeMetadata(),
    brandsMetadata(),
    catalogMetadata({ searchParams: Promise.resolve({}) }),
    productMetadata({
      params: Promise.resolve({ slug: source.products[0].slug }),
    }),
    about,
    rootNotFoundMetadata,
  ]);
  expect(new Set(pages.map((page) => JSON.stringify(page.title))).size).toBe(
    pages.length,
  );
  expect(new Set(pages.map((page) => page.description)).size).toBe(
    pages.length,
  );
  expect(pages.every((page) => Boolean(page.description))).toBe(true);
});
