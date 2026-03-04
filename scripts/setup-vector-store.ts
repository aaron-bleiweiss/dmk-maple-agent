import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import OpenAI from "openai";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("Error: OPENAI_API_KEY environment variable is required.");
    process.exit(1);
  }

  const openai = new OpenAI({ apiKey });

  const kbPath = path.join(process.cwd(), "docs/knowledge-base.md");
  if (!fs.existsSync(kbPath)) {
    console.error(`Error: Knowledge base file not found at ${kbPath}`);
    console.error(
      "Please create docs/knowledge-base.md with your company information."
    );
    process.exit(1);
  }

  console.log("Creating vector store...");
  const vectorStore = await openai.vectorStores.create({
    name: "dmk-chat-agent-kb",
  });
  console.log(`Vector store created: ${vectorStore.id}`);

  console.log("Uploading knowledge base file...");
  const file = await openai.files.create({
    file: fs.createReadStream(kbPath),
    purpose: "assistants",
  });
  console.log(`File uploaded: ${file.id}`);

  console.log("Adding file to vector store...");
  await openai.vectorStores.files.create(vectorStore.id, {
    file_id: file.id,
  });

  console.log("\nSetup complete!");
  console.log(`\nAdd this to your .env.local and Vercel environment variables:`);
  console.log(`OPENAI_VECTOR_STORE_ID=${vectorStore.id}`);
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
