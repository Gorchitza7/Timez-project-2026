import {
  Breadcrumbs,
  type BreadcrumbsProps,
} from "@/components/ui/Breadcrumbs";

export interface PageHeaderProps {
  title: string;
  breadcrumbs: BreadcrumbsProps["items"];
  count?: number;
  description?: string;
}

export function PageHeader({
  title,
  breadcrumbs,
  count,
  description,
}: PageHeaderProps) {
  return (
    <header className="border-b border-gold/25 bg-linear-to-r from-noir via-emerald to-forest py-14 text-white sm:py-20">
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <Breadcrumbs items={breadcrumbs} tone="dark" />
        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-baseline gap-6">
            <h1 className="font-serif text-h1 font-normal">{title}</h1>
            {count !== undefined ? (
              <span className="font-display text-3xl text-gold-light sm:text-4xl">
                <span aria-hidden="true">· </span>
                {count}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="max-w-md text-sm text-white/75">{description}</p>
          ) : null}
        </div>
      </div>
    </header>
  );
}
