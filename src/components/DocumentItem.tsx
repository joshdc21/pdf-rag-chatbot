"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

function PdfIcon() {
  return (
    <svg className="pdf-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <path d="M3 1.5h7l3 3v10H3z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 1.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export default function DocumentItem({ name, onChanged }: { name: string; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState(name);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const url = `/api/documents/${encodeURIComponent(name)}`;

  async function rename() {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Rename failed");
      toast.success(`Successfully renamed '${name}' to '${newName.trim()}'`);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(`Error renaming '${name}': ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete '${name}'? This removes the file and its search index.`)) return;
    setBusy(true);
    try {
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Delete failed");
      toast.success(`Successfully deleted '${name}'`);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast.error(`Error deleting '${name}': ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`doc-item${open ? " is-open" : ""}`} ref={ref}>
      <a className="doc-name" href={`/api/files/${encodeURIComponent(name)}`} target="_blank" rel="noopener noreferrer" title={name}>
        <PdfIcon />
        <span>{name}</span>
      </a>
      <button
        className="menu-button"
        aria-label={`Options for ${name}`}
        aria-expanded={open}
        onClick={() => {
          setNewName(name);
          setOpen((o) => !o);
        }}
      >
        ⋮
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label={`Options for ${name}`}>
          <label>
            New file name
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && rename()}
              autoFocus
            />
          </label>
          <button className="btn btn-outline btn-block" onClick={rename} disabled={busy}>
            Rename
          </button>
          <button className="btn-danger-text" onClick={remove} disabled={busy}>
            Delete document
          </button>
        </div>
      )}
    </li>
  );
}
