import { getStyles } from "./styles";
import { sendMessage, loadHistory } from "./api";

interface WidgetConfig {
  apiBase: string;
  accentColor: string;
  position: string;
  greeting: string;
  title: string;
}

interface ConversationEntry {
  sessionId: string;
  title: string;
  timestamp: number;
}

// Cookie helpers
function setCookie(name: string, value: string, days: number) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax`;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)")
  );
  return match ? decodeURIComponent(match[1]) : null;
}

// Conversation list cookie management
const CONVERSATIONS_COOKIE = "dmk_conversations";
const MAX_CONVERSATIONS = 10;

function getConversations(): ConversationEntry[] {
  const raw = getCookie(CONVERSATIONS_COOKIE);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveConversation(entry: ConversationEntry): void {
  let convos = getConversations();
  convos = convos.filter((c) => c.sessionId !== entry.sessionId);
  convos.unshift(entry);
  if (convos.length > MAX_CONVERSATIONS) convos = convos.slice(0, MAX_CONVERSATIONS);
  setCookie(CONVERSATIONS_COOKIE, JSON.stringify(convos), 30);
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

// SVG icons
const sendIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>`;
const newChatIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`;
const expandIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M21 11V3h-8l3.29 3.29-10 10L3 13v8h8l-3.29-3.29 10-10z"/></svg>`;
const chevronDownIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`;
const closeIcon = "\u00D7";

export function createWidget(config: WidgetConfig): void {
  const { apiBase, accentColor, position, greeting, title } = config;

  // Create shadow host
  const host = document.createElement("div");
  host.id = "dmk-chat-widget-host";
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  // Inject styles
  const styleEl = document.createElement("style");
  styleEl.textContent = getStyles(accentColor);
  shadow.appendChild(styleEl);

  // Position
  const isLeft = position === "bottom-left";
  const posStyle = isLeft ? "left: 20px; bottom: 20px;" : "right: 20px; bottom: 20px;";
  const panelPos = isLeft ? "left: 20px; bottom: 86px;" : "right: 20px; bottom: 86px;";

  // State
  let sessionId: string | null = getCookie("dmk_session_id");
  let isOpen = false;
  let isSending = false;
  let currentTitle = "";
  let userScrolledUp = false;
  let assistantResponseCount = 0;
  let ratingShown = false;
  let hasRated = false;
  let suggestedQuestionsShown = false;

  // Create FAB
  const fab = document.createElement("button");
  fab.className = "dmk-chat-fab";
  fab.setAttribute("style", posStyle);
  fab.innerHTML = `<span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; font-size: 16px; letter-spacing: 1px; color: #fff;">DMK</span>`;
  fab.setAttribute("aria-label", "Open chat");
  shadow.appendChild(fab);

  // Create chat panel
  const panel = document.createElement("div");
  panel.className = "dmk-chat-panel";
  panel.setAttribute("style", `${panelPos} display: none;`);
  panel.innerHTML = `
    <div class="dmk-chat-header">
      <span class="dmk-chat-header-title">${title}</span>
      <div class="dmk-chat-header-actions">
        <button class="dmk-chat-btn-new" aria-label="New chat" title="New chat">${newChatIcon}</button>
        <button class="dmk-chat-btn-expand" aria-label="Open full page" title="Open full page">${expandIcon}</button>
        <button class="dmk-chat-close" aria-label="Close chat" title="Close">${closeIcon}</button>
      </div>
    </div>
    <div class="dmk-chat-tabs">
      <button class="dmk-chat-tab dmk-chat-tab-active" data-tab="chat">Chat</button>
      <button class="dmk-chat-tab" data-tab="history">History</button>
    </div>
    <div class="dmk-chat-view dmk-chat-view-chat">
      <div class="dmk-chat-messages"></div>
      <button class="dmk-chat-scroll-bottom" style="display:none;" aria-label="Scroll to bottom">${chevronDownIcon}</button>
      <div class="dmk-chat-input-area">
        <textarea class="dmk-chat-textarea" placeholder="Type a message..." rows="1"></textarea>
        <button class="dmk-chat-send" aria-label="Send message">${sendIcon}</button>
      </div>
    </div>
    <div class="dmk-chat-view dmk-chat-view-history" style="display:none;">
      <div class="dmk-chat-history-list"></div>
    </div>
  `;
  shadow.appendChild(panel);

  // Element references
  const messagesContainer = panel.querySelector(".dmk-chat-messages") as HTMLElement;
  const textarea = panel.querySelector(".dmk-chat-textarea") as HTMLTextAreaElement;
  const sendBtn = panel.querySelector(".dmk-chat-send") as HTMLButtonElement;
  const closeBtn = panel.querySelector(".dmk-chat-close") as HTMLButtonElement;
  const newChatBtn = panel.querySelector(".dmk-chat-btn-new") as HTMLButtonElement;
  const expandBtn = panel.querySelector(".dmk-chat-btn-expand") as HTMLButtonElement;
  const tabChat = panel.querySelector('[data-tab="chat"]') as HTMLElement;
  const tabHistory = panel.querySelector('[data-tab="history"]') as HTMLElement;
  const viewChat = panel.querySelector(".dmk-chat-view-chat") as HTMLElement;
  const viewHistory = panel.querySelector(".dmk-chat-view-history") as HTMLElement;
  const historyList = panel.querySelector(".dmk-chat-history-list") as HTMLElement;
  const scrollBottomBtn = panel.querySelector(".dmk-chat-scroll-bottom") as HTMLElement;

  // --- Scroll management ---
  messagesContainer.addEventListener("scroll", () => {
    const { scrollTop, scrollHeight, clientHeight } = messagesContainer;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 60;
    userScrolledUp = !isNearBottom;
    scrollBottomBtn.style.display = userScrolledUp ? "flex" : "none";
  });

  function scrollToBottom(force = false) {
    if (force || !userScrolledUp) {
      requestAnimationFrame(() => {
        messagesContainer.scrollTo({
          top: messagesContainer.scrollHeight,
          behavior: "smooth",
        });
      });
    }
  }

  scrollBottomBtn.addEventListener("click", () => {
    scrollToBottom(true);
  });

  // --- Tab switching ---
  function switchToTab(tab: "chat" | "history") {
    if (tab === "chat") {
      viewChat.style.display = "flex";
      viewHistory.style.display = "none";
      tabChat.classList.add("dmk-chat-tab-active");
      tabHistory.classList.remove("dmk-chat-tab-active");
    } else {
      viewChat.style.display = "none";
      viewHistory.style.display = "flex";
      tabChat.classList.remove("dmk-chat-tab-active");
      tabHistory.classList.add("dmk-chat-tab-active");
      renderHistoryList();
    }
  }

  tabChat.addEventListener("click", () => switchToTab("chat"));
  tabHistory.addEventListener("click", () => switchToTab("history"));

  // --- History list ---
  function renderHistoryList() {
    const convos = getConversations();
    historyList.innerHTML = "";
    if (convos.length === 0) {
      historyList.innerHTML =
        '<div class="dmk-chat-history-empty">No previous conversations</div>';
      return;
    }
    for (const convo of convos) {
      const item = document.createElement("div");
      item.className = "dmk-chat-history-item";
      if (convo.sessionId === sessionId) item.classList.add("dmk-chat-history-item-active");
      const titleText =
        convo.title.length > 50 ? convo.title.slice(0, 50) + "\u2026" : convo.title;
      item.innerHTML = `
        <div class="dmk-chat-history-title">${escapeHtml(titleText)}</div>
        <div class="dmk-chat-history-time">${formatRelativeTime(convo.timestamp)}</div>
      `;
      item.addEventListener("click", () => loadConversation(convo.sessionId));
      historyList.appendChild(item);
    }
  }

  function escapeHtml(text: string): string {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  async function loadConversation(targetSessionId: string) {
    sessionId = targetSessionId;
    setCookie("dmk_session_id", sessionId, 30);
    messagesContainer.innerHTML = "";
    switchToTab("chat");
    await loadExistingSession();
  }

  // --- Message helpers ---
  function stripMarkdown(text: string): string {
    return text
      .replace(/^#{1,3}\s+/gm, "")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__(.+?)__/g, "$1")
      .replace(/\u2014/g, " - ")
      .replace(/^\s*[.,:;!?]\s*$/gm, "");
  }

  function linkifyText(text: string): string {
    const stripped = stripMarkdown(text);
    // Escape HTML first, then convert URLs to links, then add line breaks
    const escaped = stripped
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    const linked = escaped.replace(
      /https?:\/\/[^\s<>&"')\]]+[^\s<>&"')\].,!?]/g,
      (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`
    );
    // Convert newlines to <br>, with hanging indent for list lines
    return linked.split("\n").map((line) => {
      if (/^(\d+\.\s|- )/.test(line)) {
        return `<span style="display:inline-block;padding-left:12px;text-indent:-12px">${line}</span>`;
      }
      if (/^\s{2,}/.test(line)) {
        return `<span style="display:inline-block;padding-left:12px">${line.trimStart()}</span>`;
      }
      return line;
    }).join("<br>");
  }

  function addMessage(role: string, content: string): HTMLElement {
    const msg = document.createElement("div");
    msg.className = `dmk-chat-msg dmk-chat-msg-${role}`;
    if (role === "assistant") {
      msg.innerHTML = linkifyText(content);
    } else {
      msg.textContent = content;
    }
    messagesContainer.appendChild(msg);
    scrollToBottom();
    return msg;
  }

  function showTypingIndicator(): HTMLElement {
    const typing = document.createElement("div");
    typing.className = "dmk-chat-typing";
    typing.innerHTML = `
      <div class="dmk-chat-typing-dot"></div>
      <div class="dmk-chat-typing-dot"></div>
      <div class="dmk-chat-typing-dot"></div>
    `;
    messagesContainer.appendChild(typing);
    scrollToBottom(true);
    return typing;
  }

  function showError(message: string) {
    const err = document.createElement("div");
    err.className = "dmk-chat-error";
    err.textContent = message;
    messagesContainer.appendChild(err);
    scrollToBottom();
  }

  function showGreeting() {
    if (greeting && messagesContainer.children.length === 0) {
      const greetEl = document.createElement("div");
      greetEl.className = "dmk-chat-greeting";
      greetEl.textContent = greeting;
      messagesContainer.appendChild(greetEl);
    }
  }

  async function showSuggestedQuestions() {
    if (suggestedQuestionsShown) return;
    suggestedQuestionsShown = true;
    try {
      const res = await fetch(`${apiBase}/api/chat/suggested-questions`);
      if (!res.ok) return;
      const data = await res.json();
      const questions: string[] = data.questions || [];
      if (questions.length === 0) return;

      const container = document.createElement("div");
      container.className = "dmk-chat-suggested";
      for (const q of questions) {
        const btn = document.createElement("button");
        btn.className = "dmk-chat-suggested-btn";
        btn.textContent = q;
        btn.addEventListener("click", () => {
          container.remove();
          textarea.value = q;
          handleSend();
        });
        container.appendChild(btn);
      }
      messagesContainer.appendChild(container);
      scrollToBottom();
    } catch {
      // silently fail
    }
  }

  function removeSuggestedQuestions() {
    const el = messagesContainer.querySelector(".dmk-chat-suggested");
    if (el) el.remove();
  }

  function showRatingPrompt() {
    if (ratingShown || hasRated) return;
    ratingShown = true;

    const container = document.createElement("div");
    container.className = "dmk-chat-rating";
    container.innerHTML = `
      <span class="dmk-chat-rating-text">Was this helpful?</span>
      <button class="dmk-chat-rating-btn dmk-chat-rating-up" aria-label="Thumbs up">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
      </button>
      <button class="dmk-chat-rating-btn dmk-chat-rating-down" aria-label="Thumbs down">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/></svg>
      </button>
    `;
    messagesContainer.appendChild(container);
    scrollToBottom();

    const submitRating = async (rating: string) => {
      hasRated = true;
      container.innerHTML = '<span class="dmk-chat-rating-text">Thanks for your feedback!</span>';
      try {
        await fetch(`${apiBase}/api/chat/rate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, rating }),
        });
      } catch {
        // silently fail
      }
      setTimeout(() => container.remove(), 3000);
    };

    container.querySelector(".dmk-chat-rating-up")?.addEventListener("click", () => submitRating("positive"));
    container.querySelector(".dmk-chat-rating-down")?.addEventListener("click", () => submitRating("negative"));
  }

  // --- Send message ---
  async function handleSend() {
    const text = textarea.value.trim();
    if (!text || isSending) return;

    isSending = true;
    sendBtn.setAttribute("disabled", "true");
    textarea.setAttribute("disabled", "true");
    textarea.classList.add("dmk-chat-textarea-disabled");
    textarea.value = "";
    textarea.style.height = "auto";

    removeSuggestedQuestions();
    addMessage("user", text);
    scrollToBottom(true);
    const typingEl = showTypingIndicator();

    let assistantMsgEl: HTMLElement | null = null;
    let firstChunk = true;
    let accumulatedText = "";

    // Set title from first user message if not set
    if (!currentTitle) {
      currentTitle = text.slice(0, 60);
    }

    try {
      await sendMessage(apiBase, text, sessionId, {
        onMetadata(data) {
          sessionId = data.sessionId;
          setCookie("dmk_session_id", sessionId, 30);
          // Save to conversation list
          saveConversation({
            sessionId,
            title: currentTitle,
            timestamp: Date.now(),
          });
        },
        onDelta(data) {
          if (firstChunk) {
            typingEl.remove();
            assistantMsgEl = addMessage("assistant", "");
            firstChunk = false;
          }
          accumulatedText += data.text;
          if (assistantMsgEl) {
            assistantMsgEl.innerHTML = linkifyText(accumulatedText);
            scrollToBottom();
          }
        },
        onDone() {
          if (firstChunk) {
            typingEl.remove();
          }
          // Strip [NO_ANSWER] tag and linkify URLs in final text
          if (assistantMsgEl) {
            const cleaned = accumulatedText
              .replace(/\[NO_ANSWER\]\s*/g, "")
              .trim();
            assistantMsgEl.innerHTML = linkifyText(cleaned);
          }
          // Update timestamp in conversation list
          if (sessionId) {
            saveConversation({
              sessionId,
              title: currentTitle,
              timestamp: Date.now(),
            });
          }
          // Track assistant responses and show rating after 2nd
          assistantResponseCount++;
          if (assistantResponseCount === 2) {
            showRatingPrompt();
          }
        },
        onError(data) {
          typingEl.remove();
          showError(data.message);
        },
      });
    } catch {
      typingEl.remove();
      showError("Something went wrong. Please try again.");
    }

    isSending = false;
    sendBtn.removeAttribute("disabled");
    textarea.removeAttribute("disabled");
    textarea.classList.remove("dmk-chat-textarea-disabled");
    textarea.focus();
  }

  // --- Load existing session history ---
  async function loadExistingSession() {
    if (!sessionId) return;
    try {
      const { session, messages } = await loadHistory(apiBase, sessionId);
      if (messages && messages.length > 0) {
        // Set title from session data
        if (session && (session as { title?: string }).title) {
          currentTitle = (session as { title: string }).title;
        }
        // Save to conversations cookie so it appears in history tab
        saveConversation({
          sessionId,
          title: currentTitle || messages[0]?.content?.slice(0, 60) || "Chat",
          timestamp: Date.now(),
        });
        for (const msg of messages) {
          addMessage(msg.role, msg.content);
        }
      } else {
        showGreeting();
      }
    } catch {
      showGreeting();
    }
  }

  // --- Header button handlers ---
  newChatBtn.addEventListener("click", () => {
    // Save current conversation to cookie if it has messages
    if (sessionId && currentTitle) {
      saveConversation({
        sessionId,
        title: currentTitle,
        timestamp: Date.now(),
      });
    }
    // Reset state
    sessionId = null;
    currentTitle = "";
    assistantResponseCount = 0;
    ratingShown = false;
    hasRated = false;
    suggestedQuestionsShown = false;
    setCookie("dmk_session_id", "", -1);
    messagesContainer.innerHTML = "";
    showGreeting();
    showSuggestedQuestions();
    switchToTab("chat");
    textarea.focus();
  });

  expandBtn.addEventListener("click", () => {
    const url = sessionId
      ? `${apiBase}/chat?session=${sessionId}`
      : `${apiBase}/chat`;
    window.open(url, "_blank");
  });

  // --- FAB and close ---
  fab.addEventListener("click", () => {
    isOpen = !isOpen;
    if (isOpen) {
      panel.style.display = "flex";
      fab.style.display = "none";
      textarea.focus();
      if (messagesContainer.children.length === 0) {
        // If no sessionId, try loading most recent from cookie
        if (!sessionId) {
          const convos = getConversations();
          if (convos.length > 0) {
            sessionId = convos[0].sessionId;
            currentTitle = convos[0].title;
            setCookie("dmk_session_id", sessionId, 30);
          }
        }
        if (sessionId) {
          loadExistingSession();
        } else {
          showGreeting();
          showSuggestedQuestions();
        }
      }
    }
  });

  closeBtn.addEventListener("click", () => {
    isOpen = false;
    panel.style.display = "none";
    fab.style.display = "flex";
  });

  sendBtn.addEventListener("click", handleSend);

  textarea.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  // Auto-resize textarea (max ~3 lines)
  textarea.addEventListener("input", () => {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 76) + "px";
  });
}
