/** Consistent title + description block at the top of every platform page. */
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="border-border border-b pb-4">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="text-muted mt-1 text-sm">{description}</p>}
    </div>
  );
}
