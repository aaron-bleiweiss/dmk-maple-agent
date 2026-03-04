import { Timestamp } from "firebase-admin/firestore";

export interface ChatSession {
  sessionId: string;
  ipAddress: string;
  userCity: string;
  userRegion: string;
  userCountry: string;
  openaiResponseId: string;
  title: string;
  messageCount: number;
  createdAt: Timestamp;
  lastMessageAt: Timestamp;
}

export interface ChatMessage {
  sessionId: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  flagged: boolean;
  responseTimeMs?: number;
  tokensUsed?: {
    input: number;
    output: number;
    total: number;
  };
  createdAt: Timestamp;
}

export interface RateLimit {
  count: number;
  windowStart: Timestamp;
}

export interface ErrorLog {
  error: string;
  stack: string;
  endpoint: string;
  sessionId?: string;
  createdAt: Timestamp;
}

export interface ChatRequestBody {
  message: string;
  sessionId: string | null;
}

export interface SSEMetadata {
  sessionId: string;
  conversationId: string;
}
