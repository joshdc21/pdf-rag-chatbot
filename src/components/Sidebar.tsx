"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import DocumentItem from "./DocumentItem";

type UploadResult =
  | { ok: true; filename: string; status: "added" | "updated" | "skipped"; chunks: number }
  | { ok: false; filename: string; error: string };

export default function Sidebar(props: {
  documents: string[];
  onDocumentsChange: (docs: string[]) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    const res = await fetch("/api/documents");
    if (res.ok) props.onDocumentsChange((await res.json()).documents);
  }

  async function processFiles() {
    if (files.length === 0) {
      toast.warning("Please select at least one PDF file before processing.");
      return;
    }
    setProcessing(true);
    try {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);

      for (const r of data.results as UploadResult[]) {
        if (!r.ok) toast.error(`Failed to process ${r.filename}: ${r.error}`);
        else if (r.status === "skipped") toast.info(`Skipping ${r.filename} - already processed`);
        else toast.success(`${r.status === "updated" ? "Updated" : "Added"} ${r.filename} (${r.chunks} chunks)`);
      }
      props.onDocumentsChange(data.documents);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-title">PDF Chatbot Assistant</div>
      </div>

      <section className="sidebar-section upload" aria-labelledby="upload-heading">
        <h2 id="upload-heading" className="section-title">
          Add documents
        </h2>
        <div className="picker">
          <button className="btn btn-outline" onClick={() => inputRef.current?.click()} disabled={processing}>
            Choose PDFs
          </button>
          <span className="hint">Up to 200MB each</span>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </div>
        {files.length > 0 && (
          <ul className="selected-files">
            {files.map((f) => (
              <li key={f.name} title={f.name}>
                {f.name}
              </li>
            ))}
          </ul>
        )}
        <button className="btn btn-primary btn-block" onClick={processFiles} disabled={processing}>
          {processing ? (
            <>
              <span className="spinner" /> Processing & indexing PDFs...
            </>
          ) : (
            "Process PDF"
          )}
        </button>
      </section>

      <section className="sidebar-section library" aria-labelledby="library-heading">
        <h2 id="library-heading" className="section-title">
          Uploaded documents <span className="count">{props.documents.length}</span>
        </h2>
        {props.documents.length === 0 ? (
          <p className="hint">No documents uploaded yet.</p>
        ) : (
          <ul className="doc-list">
            {props.documents.map((name) => (
              <DocumentItem key={name} name={name} onChanged={refresh} />
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
