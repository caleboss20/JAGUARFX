/** Standard padding for regular (non-workspace) platform pages. pb-24 clears the phone tab bar. */
export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="px-4 pt-6 pb-24 md:px-8 md:pb-8">{children}</div>;
}

/** Consistent title + description block at the top of every platform page. */
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="border-border border-b pb-4">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="text-muted mt-1 text-sm">{description}</p>}
    </div>
  );
}
