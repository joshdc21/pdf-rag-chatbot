import pgvector from "pgvector";
import { pool } from "./db";
import { embedText } from "./embedding";
import { generate } from "./gemini";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface RetrievedChunk {
  source: string;
  page: number;
  content: string;
  similarity: number;
}

const historyToText = (history: ChatMessage[]) => history.map((m) => `${m.role}: ${m.content}`).join("\n");

/** Vector similarity search, always scoped to the user's own documents. */
export async function retrieve(query: string, userId: string, nResults = 5): Promise<RetrievedChunk[]> {
  const embedding = pgvector.toSql(await embedText(query));
  const { rows } = await pool.query<RetrievedChunk>(
    `SELECT d.filename AS source, c.page, c.content, 1 - (c.embedding <=> $1::vector) AS similarity
     FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE c.user_id = $2
     ORDER BY c.embedding <=> $1::vector
     LIMIT $3`,
    [embedding, userId, nResults],
  );
  return rows;
}

/** Rewrites a follow-up question into a standalone search query using the conversation history. */
export async function rewriteQueryWithHistory(userQuery: string, history: ChatMessage[]): Promise<string> {
  if (history.length === 0) return userQuery;

  const prompt = `Given the following conversation history and a follow-up question, 
    rephrase the follow-up question to be a standalone search query that can be understood on its 
    own without needing the conversation history.

    Do NOT answer the question. Only return the rephrased standalone query. If the follow-up question is already standalone, return it as is.

    Conversation History:
    ${historyToText(history)}

    Follow-up Question: ${userQuery}

    Standalone Query:`;

  try {
    const rewritten = (await generate(prompt)).trim();
    return rewritten || userQuery;
  } catch (err) {
    console.error("Query rewrite failed:", err);
    return userQuery;
  }
}

/** URL of the authenticated PDF route, opened at a page. Parentheses are escaped so the markdown link stays valid. */
function citationUrl(filename: string, page: string): string {
  const encoded = encodeURIComponent(filename).replace(/\(/g, "%28").replace(/\)/g, "%29");
  return `/api/files/${encoded}#page=${page}`;
}

// "file.pdf - Page: 3", "Source: file.pdf, Page 3", or several pages: "file.pdf - Page: 5, 9"
const SINGLE_CITATION = /(?:Source:\s*)?([^,;\[\]]+?\.pdf)(?:,\s*|\s*-\s*)Pages?:?\s*(\d+(?:\s*(?:,|and|&)\s*\d+)*)/gi;

/**
 * Turns citations like [file.pdf - Page: 3] into markdown links. Also handles groups like
 * [a.pdf - Page: 5, a.pdf - Page: 15], which the original app left unlinked.
 */
export function addClickableCitations(text: string): string {
  return text.replace(/\[([^\[\]]+)\](?!\()/g, (whole, inner: string) => {
    const links: string[] = [];
    const rest = inner.replace(SINGLE_CITATION, (_m, file: string, pages: string) => {
      const filename = file.trim();
      for (const page of pages.match(/\d+/g) ?? []) {
        links.push(`[${filename} - Page ${page}](${citationUrl(filename, page)})`);
      }
      return "";
    });
    // Only rewrite when the bracket contains nothing but citations (and separators).
    if (links.length === 0 || rest.replace(/[\s,;]/g, "") !== "") return whole;
    return links.join(", ");
  });
}

export async function generateRagResponse(userQuery: string, history: ChatMessage[], userId: string): Promise<string> {
  const standaloneQuery = await rewriteQueryWithHistory(userQuery, history);
  const results = await retrieve(standaloneQuery, userId, 5);

  const retrievedContext = results
    .map((r) => `Source: ${r.source}\nPage: ${r.page}\nContent: ${r.content}\n\n`)
    .join("");
  const historyText = historyToText(history);

  const prompt = `You are a helpful assistant answering questions about the provided PDF documents.

Answer the user's current question using ONLY the provided PDF context.

Cite the relevant source and page number using the format [filename.pdf - Page: X] naturally at the end of key statements or paragraphs. Avoid repeating the same citation after every single sentence when consecutive sentences come from the same source.

Only cite sources and page numbers that appear in the provided PDF context.
Do not invent or guess page numbers.

Previous conversation history:
${historyText || "None"}

Relevant PDF context:
${retrievedContext}

Current question:
${userQuery}

If the answer cannot be found in the provided PDF context, say:
"I don't know based on the provided document."

Do not use outside knowledge or invent information.
`;

  try {
    return addClickableCitations(await generate(prompt));
  } catch (err) {
    const msg = String(err);
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      return "Rate limit reached for Gemini API. Please try again in a bit.";
    }
    throw err;
  }
}
