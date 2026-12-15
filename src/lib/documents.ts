import { promises as fs } from "node:fs";
import pgvector from "pgvector";
import { pool, withTransaction } from "./db";
import { embedTexts } from "./embedding";
import { extractPdfPagesAndHash } from "./pdf";
import { splitter } from "./chunk";
import { filePath, moveFile, removeQuietly, validateFilename, writeTempFile } from "./storage";

export type IngestStatus = "added" | "updated" | "skipped";

export interface IngestResult {
  filename: string;
  status: IngestStatus;
  chunks: number;
}

export async function listDocuments(userId: string): Promise<string[]> {
  const { rows } = await pool.query<{ filename: string }>(
    "SELECT filename FROM documents WHERE user_id = $1 ORDER BY lower(filename)",
    [userId],
  );
  return rows.map((r) => r.filename);
}

export async function userOwnsDocument(userId: string, filename: string): Promise<boolean> {
  const { rowCount } = await pool.query("SELECT 1 FROM documents WHERE user_id = $1 AND filename = $2", [
    userId,
    filename,
  ]);
  return (rowCount ?? 0) > 0;
}

/**
 * Extract, chunk, embed and store a PDF (port of insert_chunk_to_supabase).
 * Skips unchanged files (same content hash); replaces chunks when the content changed.
 * The file is only kept on disk if the database write succeeds.
 */
export async function ingestPdf(userId: string, filename: string, data: Uint8Array): Promise<IngestResult> {
  const nameError = validateFilename(filename);
  if (nameError) throw new Error(nameError);

  const { pages, contentHash } = await extractPdfPagesAndHash(data);
  if (pages.length === 0) {
    throw new Error("No extractable text found (is it a scanned PDF?)");
  }

  const existing = await pool.query<{ id: string; content_hash: string }>(
    "SELECT id, content_hash FROM documents WHERE user_id = $1 AND filename = $2",
    [userId, filename],
  );
  if (existing.rows[0]?.content_hash === contentHash) {
    return { filename, status: "skipped", chunks: 0 };
  }

  // Chunk + embed outside the transaction (slow, CPU-bound).
  const chunkPages: number[] = [];
  const chunkTexts: string[] = [];
  for (const page of pages) {
    for (const chunk of await splitter.splitText(page.text)) {
      chunkPages.push(page.page);
      chunkTexts.push(chunk);
    }
  }
  const embeddings = await embedTexts(chunkTexts);

  const finalPath = filePath(userId, filename);
  const tmpPath = await writeTempFile(userId, data);
  try {
    await withTransaction(async (client) => {
      const doc = await client.query<{ id: string }>(
        `INSERT INTO documents (user_id, filename, content_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, filename) DO UPDATE SET content_hash = EXCLUDED.content_hash, created_at = now()
         RETURNING id`,
        [userId, filename, contentHash],
      );
      const documentId = doc.rows[0].id;
      await client.query("DELETE FROM chunks WHERE document_id = $1", [documentId]);
      await client.query(
        `INSERT INTO chunks (document_id, user_id, page, content, embedding)
         SELECT $1, $2, t.page, t.content, t.embedding::vector
         FROM unnest($3::int[], $4::text[], $5::text[]) AS t(page, content, embedding)`,
        [documentId, userId, chunkPages, chunkTexts, embeddings.map((e) => pgvector.toSql(e))],
      );
      // Put the file in place before committing, so a failed move rolls back the DB.
      await moveFile(tmpPath, finalPath);
    });
  } finally {
    await removeQuietly(tmpPath);
  }

  return { filename, status: existing.rows.length ? "updated" : "added", chunks: chunkTexts.length };
}

/** Port of delete_document. */
export async function deleteDocument(userId: string, filename: string): Promise<void> {
  await withTransaction(async (client) => {
    const res = await client.query("DELETE FROM documents WHERE user_id = $1 AND filename = $2", [userId, filename]);
    if (!res.rowCount) throw new Error("Document not found");
    await removeQuietly(filePath(userId, filename));
  });
}

/** Port of rename_document. Returns an error message, or null on success. */
export async function renameDocument(userId: string, oldName: string, newNameRaw: string): Promise<string | null> {
  const newName = newNameRaw.trim();
  if (!newName) return "Filename can not be empty";
  if (newName === oldName) return "New filename is the same as the current filename";
  const nameError = validateFilename(newName);
  if (nameError) return nameError;

  return withTransaction(async (client) => {
    const dup = await client.query("SELECT 1 FROM documents WHERE user_id = $1 AND filename = $2", [userId, newName]);
    if (dup.rowCount) return "File name already exist";

    const res = await client.query("UPDATE documents SET filename = $3 WHERE user_id = $1 AND filename = $2", [
      userId,
      oldName,
      newName,
    ]);
    if (!res.rowCount) return "Document not found";

    const from = filePath(userId, oldName);
    const to = filePath(userId, newName);
    await fs.access(to).then(
      () => {
        throw new Error("A file with that name already exists on disk");
      },
      () => {},
    );
    await moveFile(from, to);
    return null;
  });
}
