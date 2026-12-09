const priceFormatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2,
});

export function formatPrice(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError("Цена должна быть конечным неотрицательным числом");
  }
  return `${priceFormatter.format(value).replace(/[\u00a0\u202f]/g, " ")}\u00a0₴`;
}

export function formatModelCount(count: number): string {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(
      "Количество моделей должно быть неотрицательным целым числом",
    );
  }
  const lastTwo = count % 100;
  const last = count % 10;
  const word =
    lastTwo >= 11 && lastTwo <= 14
      ? "моделей"
      : last === 1
        ? "модель"
        : last >= 2 && last <= 4
          ? "модели"
          : "моделей";
  return `${count} ${word}`;
}

export function formatPhone(value: string): string {
  const phone = value.trim().replace(/[\s().-]/g, "");
  return phone.replace(
    /^(\+380)(\d{2})(\d{3})(\d{2})(\d{2})$/,
    "$1 $2 $3 $4 $5",
  );
}
