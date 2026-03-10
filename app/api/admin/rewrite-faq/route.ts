import { NextRequest } from "next/server";
import { getOpenAIClient } from "@/lib/chat/openai";
import { verifyAdmin } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (!admin) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { question, answer } = await request.json();
    if (!question || !answer) {
      return Response.json({ error: "Missing question or answer" }, { status: 400 });
    }

    const openai = getOpenAIClient();
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "Rewrite the following Q&A as a factual knowledge base entry. The question should be phrased naturally. The answer should state facts about DMK, not instructions for a chatbot. Do not include phrases like 'reply with' or 'tell them'. Write in third person about DMK. Keep it concise.\n\nReturn ONLY the formatted entry in this format:\nQ: [rewritten question]\nA: [rewritten factual answer]",
        },
        {
          role: "user",
          content: `Question: ${question}\nAdmin's answer: ${answer}`,
        },
      ],
    });

    const rewritten = completion.choices[0]?.message?.content?.trim() || "";
    const qMatch = rewritten.match(/^Q:\s*(.+)/m);
    const aMatch = rewritten.match(/^A:\s*([\s\S]+)/m);

    return Response.json({
      question: qMatch ? qMatch[1].trim() : question,
      answer: aMatch ? aMatch[1].trim() : answer,
    });
  } catch {
    return Response.json({ error: "Rewrite failed" }, { status: 500 });
  }
}
