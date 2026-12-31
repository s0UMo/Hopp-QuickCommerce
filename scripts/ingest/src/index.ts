import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { runIngest } from "./ingest.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../../..");

// Load env from root or apps/api/.env if present
dotenv.config({ path: path.join(repoRoot, "apps", "api", ".env") });
dotenv.config({ path: path.join(repoRoot, ".env") });

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const skipR2 = args.includes("--skip-r2");
const skipEmbeddings = args.includes("--skip-embeddings");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number.parseInt(limitArg.split("=")[1] ?? "", 10) : undefined;

runIngest({
  dryRun,
  skipR2,
  skipEmbeddings,
  limit: Number.isFinite(limit) ? limit : undefined,
}).catch((err) => {
  console.error("[hopp-ingest] Fatal error:", err);
  process.exit(1);
});
