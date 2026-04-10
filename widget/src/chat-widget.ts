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
const personIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;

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
  let leadCaptureShown = false;
  let leadSubmitted = false;
  let isOutsideHours = false;
  let handoffFormOpen = false;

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
      <div class="dmk-chat-header-left">
        <span class="dmk-chat-header-title">${title}</span>
        <span class="dmk-chat-header-status" style="display:none;"></span>
      </div>
      <div class="dmk-chat-header-actions">
        <button class="dmk-chat-btn-handoff" aria-label="Talk to a person" title="Talk to a person" style="font-size:12px;display:flex;align-items:center;gap:3px;">${personIcon}</button>
        <button class="dmk-chat-btn-new" aria-label="New chat" title="New chat">${newChatIcon}</button>
        <button class="dmk-chat-btn-expand" aria-label="Open full page" title="Open full page">${expandIcon}</button>
        <button class="dmk-chat-close" aria-label="Close chat" title="Close">${closeIcon}</button>
      </div>
    </div>
    <div class="dmk-chat-announcement-banner" style="display:none;"></div>
    <div class="dmk-chat-tabs">
      <button class="dmk-chat-tab dmk-chat-tab-active" data-tab="chat">Chat</button>
      <button class="dmk-chat-tab" data-tab="history">History</button>
    </div>
    <div class="dmk-chat-view dmk-chat-view-chat">
      <div class="dmk-chat-messages"></div>
      <button class="dmk-chat-scroll-bottom" style="display:none;" aria-label="Scroll to bottom">${chevronDownIcon}</button>
      <div class="dmk-chat-handoff-form" style="display:none;">
        <div style="padding:16px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:14px;font-weight:600;color:#1a1a1a;">Talk to a Person</div>
          <input class="dmk-handoff-name" type="text" placeholder="Your name *" style="padding:8px 12px;border:1px solid #ddd;border-radius:8px;font-size:13px;font-family:inherit;outline:none;" />
          <input class="dmk-handoff-email" type="email" placeholder="Your email *" style="padding:8px 12px;border:1px solid #ddd;border-radius:8px;font-size:13px;font-family:inherit;outline:none;" />
          <textarea class="dmk-handoff-message" placeholder="How can we help? (optional)" rows="2" style="padding:8px 12px;border:1px solid #ddd;border-radius:8px;font-size:13px;font-family:inherit;outline:none;resize:none;"></textarea>
          <div style="display:flex;gap:8px;">
            <button class="dmk-handoff-submit" style="flex:1;padding:8px;border:none;border-radius:8px;background:${accentColor};color:#fff;font-size:13px;font-weight:500;cursor:pointer;font-family:inherit;">Submit</button>
            <button class="dmk-handoff-cancel" style="padding:8px 16px;border:1px solid #ddd;border-radius:8px;background:none;font-size:13px;cursor:pointer;font-family:inherit;color:#666;">Cancel</button>
          </div>
          <div class="dmk-handoff-result" style="display:none;font-size:12px;color:#275B4E;text-align:center;"></div>
        </div>
      </div>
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
  const handoffBtn = panel.querySelector(".dmk-chat-btn-handoff") as HTMLButtonElement;
  const tabChat = panel.querySelector('[data-tab="chat"]') as HTMLElement;
  const tabHistory = panel.querySelector('[data-tab="history"]') as HTMLElement;
  const viewChat = panel.querySelector(".dmk-chat-view-chat") as HTMLElement;
  const viewHistory = panel.querySelector(".dmk-chat-view-history") as HTMLElement;
  const historyList = panel.querySelector(".dmk-chat-history-list") as HTMLElement;
  const scrollBottomBtn = panel.querySelector(".dmk-chat-scroll-bottom") as HTMLElement;
  const announcementBanner = panel.querySelector(".dmk-chat-announcement-banner") as HTMLElement;
  const headerStatus = panel.querySelector(".dmk-chat-header-status") as HTMLElement;
  const handoffForm = panel.querySelector(".dmk-chat-handoff-form") as HTMLElement;
  const handoffSubmitBtn = panel.querySelector(".dmk-handoff-submit") as HTMLButtonElement;
  const handoffCancelBtn = panel.querySelector(".dmk-handoff-cancel") as HTMLButtonElement;
  const handoffResult = panel.querySelector(".dmk-handoff-result") as HTMLElement;

  // --- Fetch business hours ---
  async function checkBusinessHours() {
    try {
      const res = await fetch(`${apiBase}/api/chat/business-hours`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.enabled && !data.isOpen) {
        isOutsideHours = true;
        headerStatus.textContent = "Outside business hours";
        headerStatus.style.display = "inline";
        if (data.message) {
          return data.message;
        }
      }
    } catch { /* silently fail */ }
    return null;
  }

  // --- Fetch announcement ---
  async function checkAnnouncement() {
    if (getCookie("dmk_announcement_dismissed")) return;
    try {
      const res = await fetch(`${apiBase}/api/chat/announcement`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.enabled && data.text) {
        const styleMap: Record<string, string> = {
          info: "background:#eff6ff;color:#1e40af;border-bottom:1px solid #bfdbfe;",
          warning: "background:#fefce8;color:#854d0e;border-bottom:1px solid #fde68a;",
          success: "background:#f0fdf4;color:#166534;border-bottom:1px solid #bbf7d0;",
        };
        announcementBanner.setAttribute("style", `display:flex;align-items:center;justify-content:space-between;padding:8px 12px;font-size:12px;flex-shrink:0;${styleMap[data.style] || styleMap.info}`);
        announcementBanner.innerHTML = `<span>${escapeHtml(data.text)}</span><button class="dmk-ann-dismiss" style="background:none;border:none;cursor:pointer;opacity:0.6;font-size:14px;padding:0 0 0 8px;color:inherit;">${closeIcon}</button>`;
        announcementBanner.querySelector(".dmk-ann-dismiss")?.addEventListener("click", () => {
          announcementBanner.style.display = "none";
          document.cookie = "dmk_announcement_dismissed=true;path=/;SameSite=Lax";
        });
      }
    } catch { /* silently fail */ }
  }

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
    // Note: markdown links [text](url) and **bold** are intentionally
    // preserved here and converted to <a> / <strong> tags later in linkifyText.
    return text
      .replace(/\[NO_ANSWER\]\s*/g, "")
      .replace(/^#{1,3}\s+/gm, "")
      .replace(/__(.+?)__/g, "$1")
      .replace(/__/g, "")
      .replace(/\u2014/g, " - ")
      .replace(/^\s*[.,:;!?]\s*$/gm, "");
  }

  function linkifyText(text: string): string {
    const stripped = stripMarkdown(text);
    const escaped = stripped
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

    // Convert **bold** to <strong>. Done after HTML escape (so `*` survives
    // intact) and before the markdown-link / bare-URL walks below — the
    // resulting <strong> tags act as natural URL boundaries since the URL
    // regex excludes < and >.
    const boldified = escaped.replace(
      /\*\*(.+?)\*\*/g,
      "<strong>$1</strong>"
    );

    // Walk the string, splitting it around markdown links so we can emit <a>
    // tags with the friendly link text. Bare URLs in the gaps between markdown
    // links still get auto-linked by the existing URL regex.
    const mdLinkRe = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
    const bareUrlRe = /https?:\/\/[^\s<>&"')\]]+[^\s<>&"')\].,!?]/g;
    const linkifyBare = (s: string) =>
      s.replace(
        bareUrlRe,
        (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`
      );

    const pieces: string[] = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = mdLinkRe.exec(boldified)) !== null) {
      if (m.index > lastIndex) {
        pieces.push(linkifyBare(boldified.slice(lastIndex, m.index)));
      }
      const linkText = m[1];
      const linkUrl = m[2];
      pieces.push(
        `<a href="${linkUrl}" target="_blank" rel="noopener noreferrer">${linkText}</a>`
      );
      lastIndex = m.index + m[0].length;
    }
    if (lastIndex < boldified.length) {
      pieces.push(linkifyBare(boldified.slice(lastIndex)));
    }
    const linked = pieces.join("");
    const lines = linked.split("\n");
    const result: string[] = [];
    let i = 0;
    while (i < lines.length) {
      const numberedMatch = lines[i].match(/^(\d+)\.\s+(.*)/);
      const bulletMatch = !numberedMatch && lines[i].match(/^-\s+(.*)/);

      if (numberedMatch) {
        const items: string[] = [];
        let endList = false;
        while (i < lines.length && !endList) {
          const nm = lines[i].match(/^(\d+)\.\s+(.*)/);
          if (!nm && items.length > 0 && lines[i].trim() === "") {
            // Blank line — peek ahead to see if list continues
            let next = i + 1;
            while (next < lines.length && lines[next].trim() === "") next++;
            if (next < lines.length && lines[next].match(/^\d+\.\s/)) {
              i++;
              continue;
            }
            // Next non-blank line is not a list item — end the list
            break;
          }
          if (nm) {
            let body = nm[2];
            i++;
            while (i < lines.length && !lines[i].match(/^\d+\.\s/)) {
              if (lines[i].trim() === "") {
                // Blank line inside continuation — peek ahead
                let next = i + 1;
                while (next < lines.length && lines[next].trim() === "") next++;
                if (next >= lines.length || !lines[next].match(/^\d+\.\s/)) {
                  // Not followed by another numbered item — end list
                  endList = true;
                  break;
                }
                // Followed by another numbered item — stop this item's body
                break;
              }
              body += "<br>" + lines[i].trim();
              i++;
            }
            items.push("<li>" + body + "</li>");
          } else {
            break;
          }
        }
        result.push("<ol>" + items.join("") + "</ol>");
      } else if (bulletMatch) {
        const items: string[] = [];
        let endList = false;
        while (i < lines.length && !endList) {
          const bm = lines[i].match(/^-\s+(.*)/);
          if (!bm && items.length > 0 && lines[i].trim() === "") {
            let next = i + 1;
            while (next < lines.length && lines[next].trim() === "") next++;
            if (next < lines.length && lines[next].match(/^-\s/)) {
              i++;
              continue;
            }
            break;
          }
          if (bm) {
            let body = bm[1];
            i++;
            while (i < lines.length && !lines[i].match(/^-\s/)) {
              if (lines[i].trim() === "") {
                let next = i + 1;
                while (next < lines.length && lines[next].trim() === "") next++;
                if (next >= lines.length || !lines[next].match(/^-\s/)) {
                  endList = true;
                  break;
                }
                break;
              }
              body += "<br>" + lines[i].trim();
              i++;
            }
            items.push("<li>" + body + "</li>");
          } else {
            break;
          }
        }
        result.push("<ul>" + items.join("") + "</ul>");
      } else {
        result.push(lines[i]);
        i++;
      }
    }
    return result.join("<br>")
      .replace(/<\/ol><br>/g, "</ol>")
      .replace(/<\/ul><br>/g, "</ul>");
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


  function showGreeting(customMessage?: string) {
    const text = customMessage || greeting;
    if (text && messagesContainer.children.length === 0) {
      const greetEl = document.createElement("div");
      greetEl.className = "dmk-chat-greeting";
      greetEl.textContent = text;
      messagesContainer.appendChild(greetEl);
    }
  }

  function removeSuggestedQuestions() {
    const el = messagesContainer.querySelector(".dmk-chat-suggested");
    if (el) el.remove();
  }

  function removeChoiceButtons() {
    const el = messagesContainer.querySelector(".dmk-chat-choices");
    if (el) el.remove();
  }

  function parseAndRenderChoices(text: string, msgEl: HTMLElement): string {
    const match = text.match(/\[CHOICES:\s*(.+?)\]/);
    if (!match) return text;
    const cleaned = text.replace(/\[CHOICES:\s*(.+?)\]/, "").trimEnd();
    const options = match[1].split("|").map((o) => o.trim()).filter(Boolean);

    // Re-render the message without the marker
    msgEl.innerHTML = linkifyText(cleaned);

    // Create choice buttons
    const container = document.createElement("div");
    container.className = "dmk-chat-choices";
    container.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;";
    for (const opt of options) {
      const btn = document.createElement("button");
      btn.className = "dmk-chat-suggested-btn";
      btn.textContent = opt;
      btn.addEventListener("click", () => {
        container.remove();
        textarea.value = opt;
        handleSend();
      });
      container.appendChild(btn);
    }
    messagesContainer.appendChild(container);
    scrollToBottom();

    return cleaned;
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
      setTimeout(() => {
        container.remove();
        // Show lead capture after rating
        showLeadCapture();
      }, 3000);
    };

    container.querySelector(".dmk-chat-rating-up")?.addEventListener("click", () => submitRating("positive"));
    container.querySelector(".dmk-chat-rating-down")?.addEventListener("click", () => submitRating("negative"));
  }

  // --- Lead capture ---
  function showLeadCapture() {
    if (leadCaptureShown || leadSubmitted) return;
    leadCaptureShown = true;

    const container = document.createElement("div");
    container.className = "dmk-chat-lead-capture";
    container.innerHTML = `
      <div style="font-size:12px;color:#666;margin-bottom:8px;">Want a DMK specialist to follow up? Leave your email and we will be in touch.</div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <input class="dmk-lead-email" type="email" placeholder="Your email *" style="padding:6px 10px;border:1px solid #ddd;border-radius:8px;font-size:12px;font-family:inherit;outline:none;" />
        <input class="dmk-lead-name" type="text" placeholder="Your name (optional)" style="padding:6px 10px;border:1px solid #ddd;border-radius:8px;font-size:12px;font-family:inherit;outline:none;" />
        <textarea class="dmk-lead-message" placeholder="Leave a note (optional)" rows="2" style="padding:6px 10px;border:1px solid #ddd;border-radius:8px;font-size:12px;font-family:inherit;outline:none;resize:none;"></textarea>
        <button class="dmk-lead-submit" style="padding:6px 12px;border:none;border-radius:8px;background:${accentColor};color:#fff;font-size:12px;font-weight:500;cursor:pointer;font-family:inherit;">Submit</button>
      </div>
    `;
    messagesContainer.appendChild(container);
    scrollToBottom();

    container.querySelector(".dmk-lead-submit")?.addEventListener("click", async () => {
      const emailInput = container.querySelector(".dmk-lead-email") as HTMLInputElement;
      const nameInput = container.querySelector(".dmk-lead-name") as HTMLInputElement;
      const messageInput = container.querySelector(".dmk-lead-message") as HTMLTextAreaElement;
      const email = emailInput?.value?.trim();
      const name = nameInput?.value?.trim();
      const message = messageInput?.value?.trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        emailInput.style.borderColor = "#ef4444";
        return;
      }

      leadSubmitted = true;
      try {
        await fetch(`${apiBase}/api/chat/inquiry`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, name, message, sessionId, source: "chat-widget" }),
        });
      } catch { /* silently fail */ }

      container.innerHTML = '<div style="font-size:12px;color:#275B4E;padding:4px 0;">Thanks! A DMK specialist will reach out soon.</div>';
      setTimeout(() => container.remove(), 4000);
    });
  }

  // --- Handoff form ---
  handoffBtn.addEventListener("click", () => {
    if (handoffFormOpen) {
      handoffForm.style.display = "none";
      handoffFormOpen = false;
    } else {
      handoffForm.style.display = "block";
      handoffFormOpen = true;
      handoffResult.style.display = "none";
    }
  });

  handoffCancelBtn.addEventListener("click", () => {
    handoffForm.style.display = "none";
    handoffFormOpen = false;
  });

  handoffSubmitBtn.addEventListener("click", async () => {
    const nameInput = handoffForm.querySelector(".dmk-handoff-name") as HTMLInputElement;
    const emailInput = handoffForm.querySelector(".dmk-handoff-email") as HTMLInputElement;
    const messageInput = handoffForm.querySelector(".dmk-handoff-message") as HTMLTextAreaElement;

    const name = nameInput?.value?.trim();
    const email = emailInput?.value?.trim();
    const message = messageInput?.value?.trim();

    if (!name) { nameInput.style.borderColor = "#ef4444"; return; }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { emailInput.style.borderColor = "#ef4444"; return; }

    handoffSubmitBtn.textContent = "Submitting...";
    handoffSubmitBtn.setAttribute("disabled", "true");

    try {
      await fetch(`${apiBase}/api/chat/inquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message, sessionId, source: "chat-widget" }),
      });
      handoffResult.textContent = `Request submitted! A DMK team member will reach out to you shortly at ${email}.`;
      handoffResult.style.display = "block";
      nameInput.value = "";
      emailInput.value = "";
      messageInput.value = "";
      setTimeout(() => {
        handoffForm.style.display = "none";
        handoffFormOpen = false;
      }, 5000);
    } catch {
      handoffResult.textContent = "Something went wrong. Please try again.";
      handoffResult.style.display = "block";
      handoffResult.style.color = "#ef4444";
    } finally {
      handoffSubmitBtn.textContent = "Submit";
      handoffSubmitBtn.removeAttribute("disabled");
    }
  });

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
    removeChoiceButtons();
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
          if (assistantMsgEl) {
            let cleaned = accumulatedText
              .replace(/\[NO_ANSWER\]\s*/g, "")
              .trim();
            cleaned = parseAndRenderChoices(cleaned, assistantMsgEl);
            assistantMsgEl.innerHTML = linkifyText(cleaned);
          }
          if (sessionId) {
            saveConversation({
              sessionId,
              title: currentTitle,
              timestamp: Date.now(),
            });
          }
          assistantResponseCount++;
          if (assistantResponseCount === 2) {
            showRatingPrompt();
          }

        },
        onError(data) {
          typingEl.remove();
          console.error("[DMK Chat] Stream error:", data.message, data.detail || "");
          fetch(`${apiBase}/api/chat/client-error`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ error: `SSE error: ${data.message}`, detail: data.detail || null, sessionId, source: "widget", userMessage: text }),
          }).catch(() => {});
          startNewSession();
        },
      });
    } catch (err) {
      typingEl.remove();
      const errMsg = err instanceof Error ? err.message : String(err);
      const errStack = err instanceof Error ? err.stack || "" : "";
      console.error("[DMK Chat] Send error:", errMsg);
      fetch(`${apiBase}/api/chat/client-error`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: errMsg, stack: errStack, sessionId, source: "widget", userMessage: text }),
      }).catch(() => {});
      startNewSession();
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
        if (session && (session as { title?: string }).title) {
          currentTitle = (session as { title: string }).title;
        }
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

  // --- Start a new session (preserves current session in history) ---
  function startNewSession() {
    if (sessionId && currentTitle) {
      saveConversation({
        sessionId,
        title: currentTitle,
        timestamp: Date.now(),
      });
    }
    sessionId = null;
    currentTitle = "";
    assistantResponseCount = 0;
    ratingShown = false;
    hasRated = false;
    leadCaptureShown = false;
    setCookie("dmk_session_id", "", -1);
    messagesContainer.innerHTML = "";
    if (isOutsideHours) {
      checkBusinessHours().then((msg) => {
        showGreeting(msg || undefined);
      });
    } else {
      showGreeting();
    }
  }

  // --- Header button handlers ---
  newChatBtn.addEventListener("click", () => {
    startNewSession();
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
  fab.addEventListener("click", async () => {
    isOpen = !isOpen;
    if (isOpen) {
      panel.style.display = "flex";
      fab.style.display = "none";
      textarea.focus();

      // Fetch business hours and announcement on first open
      checkAnnouncement();

      if (messagesContainer.children.length === 0) {
        const afterHoursMsg = await checkBusinessHours();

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
          showGreeting(afterHoursMsg || undefined);
        }
      }
    }
  });

  closeBtn.addEventListener("click", () => {
    isOpen = false;
    panel.style.display = "none";
    fab.style.display = "flex";
    // Close handoff form if open
    if (handoffFormOpen) {
      handoffForm.style.display = "none";
      handoffFormOpen = false;
    }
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
