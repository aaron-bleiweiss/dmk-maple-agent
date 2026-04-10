import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: path.join(__dirname, "../.env.local") });

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "{}"
);

const app = initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore(app);

async function main() {
  const doc = await db.collection("config").doc("knowledge-base").get();
  if (!doc.exists) {
    console.error("No knowledge base found in Firestore.");
    process.exit(1);
  }

  const content = doc.data()?.content || "";
  const outPath = path.join(__dirname, "../docs/knowledge-base-live.md");
  fs.writeFileSync(outPath, content, "utf-8");
  console.log(`Saved to ${outPath} (${content.length} characters)`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
