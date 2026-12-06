export interface CharacteristicsProps {
  items: readonly { name: string; value: string }[];
}

export function Characteristics({ items }: CharacteristicsProps) {
  const filledItems = items.filter(
    (item) => item.name.trim() && item.value.trim(),
  );
  if (filledItems.length === 0) return null;

  return (
    <dl
      aria-label="Характеристики"
      className="grid gap-4 border-y border-noir/10 py-4 sm:grid-cols-2"
    >
      {filledItems.map((item, index) => (
        <div key={`${item.name}-${index}`} className="relative min-w-0 pl-4">
          <span
            aria-hidden="true"
            className="absolute top-1.5 left-0 size-1.5 rotate-45 bg-emerald"
          />
          <dt className="text-xs text-noir/70 wrap-break-word">{item.name}</dt>
          <dd className="mt-1 text-sm text-noir/85 wrap-break-word">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
