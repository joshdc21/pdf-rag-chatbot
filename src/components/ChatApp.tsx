"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import Sidebar from "./Sidebar";
import ProfileMenu from "./ProfileMenu";

interface Message {
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

const PROMPT_CHIPS = [
  { label: "Summarize my documents", prompt: "Summarize the main points of all the documents." },
  { label: "Main topics covered", prompt: "What are the main topics covered across the uploaded documents?" },
  { label: "Explain core concepts", prompt: "Explain the core concepts covered in the uploaded documents." },
];

/** Flattens markdown link children to plain text. */
function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return "";
}

/** "AI_Healthcare_Sector_Market_Report.pdf - Page 5" → "AI Healthcare p.5" (presentation only). */
function citationLabel(text: string): string {
  const match = text.match(/^(.*?)\.pdf\s*-\s*Page\s*(\d+)$/i);
  if (!match) return text;
  const words = match[1].replace(/[_-]+/g, " ").trim().split(/\s+/);
  let short = "";
  for (const w of words) {
    if (short && (short + " " + w).length > 18) break;
    short = short ? `${short} ${w}` : w;
  }
  return `${short} p.${match[2]}`;
}

function MarkdownLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const isCitation = href?.startsWith("/api/files/");
  const text = textOf(children);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={isCitation ? "cite" : undefined}
      title={isCitation ? `Open ${text}` : undefined}
    >
      {isCitation ? citationLabel(text) : children}
    </a>
  );
}

export default function ChatApp(props: {
  name: string;
  email: string;
  initialDocuments: string[];
  apiKeyMissing: boolean;
}) {
  const [documents, setDocuments] = useState(props.initialDocuments);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending]);

  async function send(text: string) {
    const query = text.trim();
    if (!query || pending || props.apiKeyMissing) return;

    // Failed turns are shown but not sent back as conversation history.
    const history = messages.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: query }]);
    setInput("");
    setPending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: query, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
      setMessages((m) => [...m, { role: "assistant", content: data.answer }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: (err as Error).message, error: true }]);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar documents={documents} onDocumentsChange={setDocuments} />

      <header className="topbar">
        <ProfileMenu name={props.name} email={props.email} />
      </header>

      <main className="main">
        <section className="chat-feed" aria-live="polite">
          <div className="column">
            {props.apiKeyMissing && (
              <div className="alert alert-warning">
                <code>GEMINI_API_KEY</code> environment variable is missing. AI chat is disabled. Please set
                GEMINI_API_KEY in your <code>.env</code> file.
              </div>
            )}
            {documents.length === 0 && (
              <div className="alert alert-info">
                No documents indexed yet. Upload PDF files in the sidebar and click <strong>Process PDF</strong> to
                begin.
              </div>
            )}

            {messages.length === 0 ? (
              <div className="empty-chat">
                <h1 className="empty-headline">What do you want to find?</h1>
                <p className="empty-sub">
                  Ask about the PDFs in your library. Every answer cites the page it came from.
                </p>
                <ul className="prompt-list">
                  {PROMPT_CHIPS.map((c) => (
                    <li key={c.label}>
                      <button
                        className="prompt-row"
                        onClick={() => send(c.prompt)}
                        disabled={pending || props.apiKeyMissing}
                      >
                        {c.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              messages.map((m, i) =>
                m.role === "user" ? (
                  <h2 key={i} className="turn-question">
                    {m.content}
                  </h2>
                ) : (
                  <div key={i} className={`turn-answer${m.error ? " turn-error" : ""}`}>
                    <ReactMarkdown components={{ a: MarkdownLink }}>{m.content}</ReactMarkdown>
                  </div>
                ),
              )
            )}
            {pending && (
              <div className="turn-answer thinking">
                <span className="spinner" /> Searching your documents…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </section>

        <div className="column composer-wrap">
          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about your documents..."
              aria-label="Ask a question about your documents"
              disabled={props.apiKeyMissing}
              maxLength={4000}
            />
            <button type="submit" aria-label="Send" disabled={!input.trim() || pending || props.apiKeyMissing}>
              ↑
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
