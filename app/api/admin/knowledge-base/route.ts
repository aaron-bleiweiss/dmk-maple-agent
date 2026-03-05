import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getOpenAIClient, VECTOR_STORE_ID } from "@/lib/chat/openai";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";

async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get("admin_token")?.value;
  return token === process.env.ADMIN_PASSWORD;
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("knowledge-base").get();

    if (doc.exists) {
      const data = doc.data()!;
      const ts = data.lastModified as { toMillis: () => number } | undefined;
      return Response.json({
        content: data.content || "",
        lastModified: ts && typeof ts.toMillis === "function"
          ? new Date(ts.toMillis()).toISOString()
          : null,
      });
    }

    // Seed from docs/knowledge-base.md on first load
    const kbPath = path.join(process.cwd(), "docs/knowledge-base.md");
    let seedContent = "";
    if (fs.existsSync(kbPath)) {
      seedContent = fs.readFileSync(kbPath, "utf-8");
    }

    await db.collection("config").doc("knowledge-base").set({
      content: seedContent,
      lastModified: FieldValue.serverTimestamp(),
    });

    return Response.json({
      content: seedContent,
      lastModified: new Date().toISOString(),
    });
  } catch (err) {
    console.error("GET knowledge-base error:", err);
    return Response.json({ error: "Failed to load knowledge base" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { content } = await request.json();
    if (typeof content !== "string") {
      return Response.json({ error: "content is required" }, { status: 400 });
    }

    const db = getDb();

    // Save previous version to kb_versions
    const currentDoc = await db.collection("config").doc("knowledge-base").get();
    if (currentDoc.exists && currentDoc.data()?.content) {
      await db.collection("kb_versions").add({
        content: currentDoc.data()!.content,
        savedAt: FieldValue.serverTimestamp(),
        savedBy: "admin",
      });

      // Cap at 10 versions — delete oldest
      const allVersions = await db
        .collection("kb_versions")
        .orderBy("savedAt", "desc")
        .get();
      if (allVersions.size > 10) {
        const batch = db.batch();
        allVersions.docs.slice(10).forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
    }

    // Save new content to Firestore
    await db.collection("config").doc("knowledge-base").set({
      content,
      lastModified: FieldValue.serverTimestamp(),
    });

    // Sync to OpenAI vector store
    let warning: string | undefined;
    if (VECTOR_STORE_ID) {
      try {
        const openai = getOpenAIClient();

        // Delete all existing files from the vector store
        const existingFiles = await openai.vectorStores.files.list(VECTOR_STORE_ID);
        for (const vsFile of existingFiles.data) {
          try {
            await openai.vectorStores.files.delete(vsFile.id, { vector_store_id: VECTOR_STORE_ID });
            await openai.files.delete(vsFile.id);
          } catch {
            // File may already be deleted
          }
        }

        // Upload new content
        const blob = new Blob([content], { type: "text/markdown" });
        const file = new File([blob], "knowledge-base.md", { type: "text/markdown" });
        const uploaded = await openai.files.create({
          file,
          purpose: "assistants",
        });
        await openai.vectorStores.files.create(VECTOR_STORE_ID, {
          file_id: uploaded.id,
        });
      } catch (err) {
        console.error("OpenAI vector store sync error:", err);
        warning = "Vector store sync failed. Content saved but not yet searchable. Try saving again.";
      }
    } else {
      warning = "No vector store configured. Content saved to Firestore only.";
    }

    // Read back the lastModified timestamp
    const updatedDoc = await db.collection("config").doc("knowledge-base").get();
    const ts = updatedDoc.data()?.lastModified as { toMillis: () => number } | undefined;
    const lastModified = ts && typeof ts.toMillis === "function"
      ? new Date(ts.toMillis()).toISOString()
      : new Date().toISOString();

    return Response.json({
      success: true,
      lastModified,
      ...(warning ? { warning } : {}),
    });
  } catch (err) {
    console.error("POST knowledge-base error:", err);
    return Response.json({ error: "Failed to save knowledge base" }, { status: 500 });
  }
}
