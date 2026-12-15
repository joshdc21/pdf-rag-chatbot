import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

// Same model as the original Python app (sentence-transformers all-MiniLM-L6-v2):
// 384-dim vectors, mean pooling, L2-normalized.
const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const EMBEDDING_DIM = 384;

const globalForModel = globalThis as unknown as { extractor?: Promise<FeatureExtractionPipeline> };

function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!globalForModel.extractor) {
    globalForModel.extractor = pipeline("feature-extraction", MODEL_ID, { dtype: "fp32" }).catch((err) => {
      globalForModel.extractor = undefined; // allow retry after a failed download
      throw err;
    }) as Promise<FeatureExtractionPipeline>;
  }
  return globalForModel.extractor;
}

/** Embed many texts, batched. */
export async function embedTexts(texts: string[], batchSize = 32): Promise<number[][]> {
  const extractor = await getExtractor();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const tensor = await extractor(batch, { pooling: "mean", normalize: true });
    out.push(...(tensor.tolist() as number[][]));
  }
  return out;
}

export async function embedText(text: string): Promise<number[]> {
  const [vec] = await embedTexts([text]);
  return vec;
}
