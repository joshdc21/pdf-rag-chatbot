import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  // Hide the floating Next.js dev-tools badge (dev mode only).
  devIndicators: false,
  // Native / heavy server-only packages must not be bundled.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "unpdf", "pg", "bcryptjs"],
};

export default nextConfig;
