# PDF Q&A Chatbot (Conversational RAG)

A web-based conversational Retrieval-Augmented Generation (RAG) assistant built with **Next.js (React)**, **PostgreSQL + pgvector**, the **Google Gemini API**, and **all-MiniLM-L6-v2** embeddings running locally in Node.

Signed-in users can upload, rename, delete and search their own PDF documents. The chat keeps multi-turn context, rewrites follow-up questions automatically, and cites the exact PDF page.

![Application Preview](app.png)

---

## Features

- **User authentication**: email/password sign-up and login with [Auth.js](https://authjs.dev) (bcrypt password hashes stored in PostgreSQL, JWT session cookie).
- **Document management**
  - Upload several PDFs at once from the sidebar.
  - PDFs are stored on disk per user (`uploads/<userId>/`) and served only to their owner.
  - Rename and delete keep the database and the files in sync.
  - A SHA-256 content hash skips re-processing an unchanged PDF and re-indexes one that changed.
- **Vector search & embeddings**
  - Page-by-page text extraction with `unpdf` (pdf.js), chunked by LangChain's `RecursiveCharacterTextSplitter` (500 chars, 50 overlap).
  - Embeddings come from `all-MiniLM-L6-v2` (384 dims) via `@huggingface/transformers`, running locally with no embedding API.
  - Cosine-similarity search in PostgreSQL with `pgvector` (HNSW index), always scoped to the signed-in user.
- **Conversational RAG & query rewriting**: follow-up questions are rewritten into standalone search queries by `gemini-2.5-flash`. Answers are grounded strictly in the retrieved chunks.
- **Clickable citations**: `[file.pdf - Page X]` citations become links that open the PDF at that page.
- **Retrieval evaluation**: `npm run eval` measures `Hit@k` on a fixed question set.

---

## Architecture

```text
Browser (React UI)
   │  fetch / Auth.js cookie
   ▼
Next.js App Router (Node runtime)
   ├─ /api/auth/*            Auth.js (credentials)
   ├─ /api/signup            create user
   ├─ /api/documents         list / upload + ingest
   ├─ /api/documents/[name]  rename / delete
   ├─ /api/files/[name]      serve the user's PDF
   └─ /api/chat              rewrite → retrieve → Gemini answer
        │                      │
        ▼                      ▼
   PostgreSQL + pgvector   uploads/<userId>/*.pdf
   (users, documents, chunks)
```

## Project structure

```text
├── docker-compose.yml        # PostgreSQL 17 + pgvector
├── db/schema.sql             # tables & indexes (auto-applied on first start)
├── scripts/evaluate-rag.ts   # Hit@k retrieval evaluation
├── documents/                # sample PDFs used by the evaluation
└── src/
    ├── auth.ts               # Auth.js configuration
    ├── app/
    │   ├── page.tsx          # main chat page (server component, auth-gated)
    │   ├── login/, signup/   # auth pages
    │   ├── api/...           # route handlers (see Architecture)
    │   └── globals.css       # styling
    ├── components/           # ChatApp, Sidebar, DocumentItem, AuthForm
    └── lib/
        ├── db.ts             # pg connection pool + transactions
        ├── embedding.ts      # all-MiniLM-L6-v2 feature extraction
        ├── pdf.ts            # text extraction + content hash
        ├── chunk.ts          # text splitter
        ├── documents.ts      # ingest / list / rename / delete
        ├── rag.ts            # query rewrite, retrieval, prompt, citations
        ├── gemini.ts         # Gemini client
        └── storage.ts        # safe file paths under UPLOAD_DIR
```

---

## Setup

**Requirements:** Node.js 20+ and Docker.

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

```bash
docker compose up -d
```

This starts `pgvector/pgvector:pg17` on **localhost:15432** (a non-default port, to avoid clashing with any local PostgreSQL) and applies `db/schema.sql` on first start. To reset the database: `docker compose down -v && docker compose up -d`.

### 3. Configure environment

Copy `.env.example` to `.env` and fill in:

```env
DATABASE_URL=postgres://rag:rag@localhost:15432/rag
AUTH_SECRET=<long random string, e.g. from `npx auth secret`>
GEMINI_API_KEY=<your Gemini API key>
UPLOAD_DIR=uploads
```

### 4. Run

```bash
npm run dev          # development, http://localhost:3000
# or
npm run build && npm start
```

1. Sign up, then log in.
2. Upload PDFs in the sidebar and click **Process PDF**. The first upload downloads the embedding model (~90 MB) once.
3. Chat with your documents.

---

## Retrieval evaluation

Upload the three PDFs in `documents/` with a user account, then run:

```bash
npm run eval -- --email you@example.com          # Hit@3
npm run eval -- --email you@example.com --k 5    # Hit@5
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | TypeScript type-check |
| `npm run db:up` | `docker compose up -d` |
| `npm run eval` | Hit@k retrieval evaluation |

---

## Notes

- **Grounding**: the assistant answers only from retrieved chunks and replies `"I don't know based on the provided document."` when the answer isn't there.
- **Privacy**: retrieval, file downloads, rename and delete are all filtered by the signed-in user's id.
- **Chat history** lives in the browser tab (like the original app) and is not stored in the database.
- **Scanned PDFs** without a text layer are rejected with an error, because there is no text to index.
