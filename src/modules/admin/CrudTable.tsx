import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Plus, Pencil, Trash2, Search, X, Filter } from "lucide-react";
import type { Row } from "./data";

export type Column = {
  key: string;
  label: string;
  type?: "text" | "number" | "select";
  options?: string[];
  filterable?: boolean;
  hint?: string;
};

type Props = {
  columns: Column[];
  initialRows: Row[];
  primaryKey?: string;
  searchKeys?: string[];
  idPrefix?: string;
  renderCell?: (row: Row, col: Column) => ReactNode;
};

function makeId(prefix: string) {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

function defaultForColumn(col: Column): string | number {
  if (col.type === "number") return 0;
  if (col.type === "select" && col.options?.length) return col.options[0];
  return "";
}

export function CrudTable({
  columns,
  initialRows,
  primaryKey = "id",
  searchKeys,
  idPrefix = "row_",
  renderCell,
}: Props) {
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState<Row | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Row | null>(null);

  const filterCols = columns.filter((c) => c.filterable && c.options);
  const search = searchKeys ?? columns.map((c) => c.key);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const hit = search.some((k) =>
          String(r[k] ?? "").toLowerCase().includes(q),
        );
        if (!hit) return false;
      }
      for (const [k, v] of Object.entries(filters)) {
        if (v && String(r[k]) !== v) return false;
      }
      return true;
    });
  }, [rows, query, filters, search]);

  function startCreate() {
    const blank: Row = { [primaryKey]: makeId(idPrefix) };
    for (const c of columns) {
      if (c.key !== primaryKey) blank[c.key] = defaultForColumn(c);
    }
    setCreating(blank);
  }

  function saveCreate() {
    if (!creating) return;
    setRows((r) => [creating, ...r]);
    setCreating(null);
  }

  function saveEdit() {
    if (!editing) return;
    setRows((r) => r.map((x) => (x[primaryKey] === editing[primaryKey] ? editing : x)));
    setEditing(null);
  }

  function doDelete() {
    if (!confirmDelete) return;
    setRows((r) => r.filter((x) => x[primaryKey] !== confirmDelete[primaryKey]));
    setConfirmDelete(null);
  }

  const activeFilters = Object.values(filters).filter(Boolean).length;

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="glass floating flex flex-wrap items-center gap-2 rounded-3xl p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-2xl bg-white/70 py-2 pl-9 pr-3 text-sm font-medium text-foreground outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {filterCols.map((c) => (
          <select
            key={c.key}
            value={filters[c.key] ?? ""}
            onChange={(e) =>
              setFilters((f) => ({ ...f, [c.key]: e.target.value }))
            }
            className="rounded-2xl bg-white/70 px-3 py-2 text-sm font-semibold text-foreground outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-primary/40"
          >
            <option value="">All {c.label}</option>
            {c.options!.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ))}

        {(activeFilters > 0 || query) && (
          <button
            onClick={() => {
              setFilters({});
              setQuery("");
            }}
            className="flex items-center gap-1 rounded-2xl bg-white/60 px-3 py-2 text-xs font-bold text-foreground/70 hover:text-foreground"
          >
            <Filter className="h-3.5 w-3.5" />
            Clear
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {filtered.length} of {rows.length}
          </span>
          <button
            onClick={startCreate}
            className="flex items-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-bold text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-transform"
            style={{ background: "var(--gradient-button)" }}
          >
            <Plus className="h-4 w-4" />
            New
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-foreground/10 bg-white/40">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {c.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No records match your filters.
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr
                  key={String(r[primaryKey])}
                  className="border-b border-foreground/5 last:border-0 hover:bg-white/30"
                >
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3 align-middle">
                      {renderCell ? renderCell(r, c) : (
                        <span className="font-medium text-foreground/90">
                          {String(r[c.key] ?? "—")}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditing({ ...r })}
                        className="grid h-8 w-8 place-items-center rounded-xl bg-white/60 text-foreground/70 hover:text-foreground"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(r)}
                        className="grid h-8 w-8 place-items-center rounded-xl bg-white/60 text-foreground/70 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Create modal */}
      {(editing || creating) && (
        <RowFormModal
          title={editing ? "Edit record" : "New record"}
          columns={columns}
          primaryKey={primaryKey}
          value={(editing ?? creating)!}
          onChange={(v) => (editing ? setEditing(v) : setCreating(v))}
          onCancel={() => {
            setEditing(null);
            setCreating(null);
          }}
          onSave={() => (editing ? saveEdit() : saveCreate())}
        />
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <Modal onClose={() => setConfirmDelete(null)}>
          <div className="p-5">
            <div className="font-display text-lg font-extrabold text-foreground">
              Delete this record?
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              This is a placeholder action — nothing is persisted. The row will
              be removed from this view only.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="rounded-2xl bg-white/70 px-4 py-2 text-sm font-bold text-foreground/70 hover:text-foreground"
              >
                Cancel
              </button>
              <button
                onClick={doDelete}
                className="rounded-2xl bg-red-500 px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-red-600"
              >
                Delete
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function RowFormModal({
  title,
  columns,
  primaryKey,
  value,
  onChange,
  onCancel,
  onSave,
}: {
  title: string;
  columns: Column[];
  primaryKey: string;
  value: Row;
  onChange: (v: Row) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <Modal onClose={onCancel}>
      <div className="max-h-[85vh] overflow-y-auto p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="font-display text-lg font-extrabold text-foreground">
            {title}
          </div>
          <button
            onClick={onCancel}
            className="grid h-8 w-8 place-items-center rounded-xl bg-white/60 text-foreground/70 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {columns.map((c) => {
            const disabled = c.key === primaryKey;
            const v = value[c.key];
            return (
              <label key={c.key} className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {c.label}
                  {c.hint && (
                    <span className="ml-1 font-medium normal-case tracking-normal text-muted-foreground/70">
                      · {c.hint}
                    </span>
                  )}
                </span>
                {c.type === "select" && c.options ? (
                  <select
                    disabled={disabled}
                    value={String(v ?? "")}
                    onChange={(e) => onChange({ ...value, [c.key]: e.target.value })}
                    className="rounded-2xl bg-white/70 px-3 py-2 text-sm font-medium text-foreground outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
                  >
                    {c.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    disabled={disabled}
                    type={c.type === "number" ? "number" : "text"}
                    value={String(v ?? "")}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        [c.key]:
                          c.type === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                      })
                    }
                    className="rounded-2xl bg-white/70 px-3 py-2 text-sm font-medium text-foreground outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
                  />
                )}
              </label>
            );
          })}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-2xl bg-white/70 px-4 py-2 text-sm font-bold text-foreground/70 hover:text-foreground"
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            className="rounded-2xl px-4 py-2 text-sm font-bold text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-transform"
            style={{ background: "var(--gradient-button)" }}
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-up">
      <div
        className="absolute inset-0 bg-foreground/40 backdrop-blur-md"
        onClick={onClose}
      />
      <div className="glass floating relative z-10 w-full max-w-2xl rounded-3xl">
        {children}
      </div>
    </div>
  );
}
