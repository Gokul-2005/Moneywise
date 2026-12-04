interface Tab<T extends string> {
  id: T;
  label: string;
  count?: number;
}
interface Props<T extends string> {
  label: string;
  tabs: Tab<T>[];
  value: T;
  onChange: (id: T) => void;
}

/** Pill tabs with optional counts: "Overdue (3)". */
export function Tabs<T extends string>({ label, tabs, value, onChange }: Props<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-4 inline-flex max-w-full flex-wrap gap-1 rounded-control bg-page p-1"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-control px-3 py-1.5 text-sm font-medium ${
            value === t.id ? 'bg-surface text-text-heading shadow-sm' : 'text-text-body'
          }`}
        >
          {t.count === undefined ? t.label : `${t.label} (${t.count})`}
        </button>
      ))}
    </div>
  );
}
