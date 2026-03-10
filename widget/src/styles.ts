export function getStyles(accentColor: string): string {
  return `
    .dmk-chat-fab {
      position: fixed;
      z-index: 999999;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: #0F3029;
      border: none;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0,0,0,0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .dmk-chat-fab:hover {
      transform: scale(1.05);
      box-shadow: 0 6px 16px rgba(0,0,0,0.3);
    }
    .dmk-chat-fab svg {
      width: 28px;
      height: 28px;
      fill: #fff;
    }
    .dmk-chat-panel {
      position: fixed;
      z-index: 999999;
      width: 380px;
      height: 540px;
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.2);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: #1a1a1a;
    }
    .dmk-chat-header {
      background: #0F3029;
      color: #fff;
      padding: 12px 12px 12px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }
    .dmk-chat-header-left {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .dmk-chat-header-title {
      font-weight: 600;
      font-size: 15px;
    }
    .dmk-chat-header-status {
      font-size: 10px;
      color: rgba(255,255,255,0.6);
      font-weight: 400;
    }
    .dmk-chat-header-actions {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .dmk-chat-header-actions button {
      background: none;
      border: none;
      color: #fff;
      cursor: pointer;
      width: 30px;
      height: 30px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.8;
      transition: opacity 0.15s, background 0.15s;
      font-size: 18px;
      line-height: 1;
      padding: 0;
    }
    .dmk-chat-header-actions button:hover {
      opacity: 1;
      background: rgba(255,255,255,0.15);
    }
    .dmk-chat-header-actions svg {
      width: 16px;
      height: 16px;
      fill: #fff;
    }

    /* Tabs */
    .dmk-chat-tabs {
      display: flex;
      border-bottom: 1px solid #e5e5e5;
      flex-shrink: 0;
    }
    .dmk-chat-tab {
      flex: 1;
      padding: 8px 0;
      border: none;
      background: none;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      color: #888;
      border-bottom: 2px solid transparent;
      transition: color 0.15s, border-color 0.15s;
      font-family: inherit;
    }
    .dmk-chat-tab:hover {
      color: #333;
    }
    .dmk-chat-tab-active {
      color: ${accentColor};
      border-bottom-color: ${accentColor};
    }

    /* Views */
    .dmk-chat-view-chat {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      position: relative;
    }
    .dmk-chat-view-history {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    /* Messages */
    .dmk-chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      scroll-behavior: smooth;
    }
    .dmk-chat-msg {
      max-width: 85%;
      padding: 10px 14px;
      border-radius: 16px;
      word-wrap: break-word;
      white-space: pre-wrap;
      font-size: 13.5px;
      line-height: 1.5;
    }
    .dmk-chat-msg-user {
      align-self: flex-end;
      background: ${accentColor};
      color: #fff;
      border-bottom-right-radius: 4px;
    }
    .dmk-chat-msg-assistant {
      align-self: flex-start;
      background: #f0f0f0;
      color: #1a1a1a;
      border-bottom-left-radius: 4px;
    }
    .dmk-chat-msg-assistant a {
      color: ${accentColor};
      text-decoration: underline;
      word-break: break-all;
    }
    .dmk-chat-msg-assistant a:hover {
      opacity: 0.8;
    }
    .dmk-chat-msg-assistant ol,
    .dmk-chat-msg-assistant ul {
      margin: 2px 0 2px 0;
      padding-left: 24px;
    }
    .dmk-chat-msg-assistant ol {
      list-style-type: decimal;
    }
    .dmk-chat-msg-assistant ul {
      list-style-type: disc;
    }
    .dmk-chat-msg-assistant li {
      margin-bottom: 6px;
    }

    /* Typing indicator */
    .dmk-chat-typing {
      align-self: flex-start;
      padding: 10px 14px;
      background: #f0f0f0;
      border-radius: 16px;
      border-bottom-left-radius: 4px;
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .dmk-chat-typing-dot {
      width: 6px;
      height: 6px;
      background: #999;
      border-radius: 50%;
      animation: dmk-bounce 1.2s infinite;
    }
    .dmk-chat-typing-dot:nth-child(2) { animation-delay: 0.2s; }
    .dmk-chat-typing-dot:nth-child(3) { animation-delay: 0.4s; }
    @keyframes dmk-bounce {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-4px); }
    }

    /* Input area */
    .dmk-chat-input-area {
      display: flex;
      align-items: flex-end;
      border-top: 1px solid #e5e5e5;
      padding: 10px 12px;
      flex-shrink: 0;
      background: #fff;
    }
    .dmk-chat-textarea {
      flex: 1;
      border: 1px solid #ddd;
      border-radius: 20px;
      padding: 8px 14px;
      font-size: 13.5px;
      font-family: inherit;
      resize: none;
      outline: none;
      max-height: 76px;
      line-height: 1.4;
      overflow-y: auto;
    }
    .dmk-chat-textarea:focus {
      border-color: ${accentColor};
    }
    .dmk-chat-textarea-disabled {
      opacity: 0.6;
      background: #f9f9f9;
    }
    .dmk-chat-send {
      background: ${accentColor};
      border: none;
      color: #fff;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      margin-left: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .dmk-chat-send:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .dmk-chat-send svg {
      width: 18px;
      height: 18px;
      fill: #fff;
    }

    /* Greeting */
    .dmk-chat-greeting {
      align-self: flex-start;
      background: #f0f0f0;
      color: #1a1a1a;
      padding: 10px 14px;
      border-radius: 16px;
      border-bottom-left-radius: 4px;
      font-size: 13.5px;
    }

    /* Error */
    .dmk-chat-error {
      align-self: center;
      background: #fee;
      color: #c00;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 12px;
      text-align: center;
    }

    /* Scroll to bottom button */
    .dmk-chat-scroll-bottom {
      position: absolute;
      bottom: 62px;
      left: 50%;
      transform: translateX(-50%);
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #fff;
      border: 1px solid #ddd;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1;
      padding: 0;
    }
    .dmk-chat-scroll-bottom:hover {
      background: #f5f5f5;
    }
    .dmk-chat-scroll-bottom svg {
      width: 16px;
      height: 16px;
      stroke: #666;
    }

    /* History list */
    .dmk-chat-history-list {
      padding: 8px;
    }
    .dmk-chat-history-item {
      padding: 10px 12px;
      border-radius: 8px;
      cursor: pointer;
      transition: background 0.15s;
    }
    .dmk-chat-history-item:hover {
      background: #f5f5f5;
    }
    .dmk-chat-history-item-active {
      background: #f0f0f0;
    }
    .dmk-chat-history-title {
      font-size: 13px;
      font-weight: 500;
      color: #1a1a1a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dmk-chat-history-time {
      font-size: 11px;
      color: #999;
      margin-top: 2px;
    }
    .dmk-chat-history-empty {
      padding: 40px 16px;
      text-align: center;
      color: #999;
      font-size: 13px;
    }

    /* Suggested questions */
    .dmk-chat-suggested {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 4px 0;
    }
    .dmk-chat-suggested-btn {
      background: none;
      border: 1px solid ${accentColor};
      color: ${accentColor};
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      line-height: 1.3;
    }
    .dmk-chat-suggested-btn:hover {
      background: ${accentColor};
      color: #fff;
    }

    /* Rating prompt */
    .dmk-chat-rating {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 6px;
      padding: 4px 0 0 0;
    }
    .dmk-chat-rating-text {
      font-size: 12px;
      color: #999;
    }
    .dmk-chat-rating-btn {
      background: none;
      border: none;
      cursor: pointer;
      padding: 4px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: color 0.15s, background 0.15s;
      color: #999;
    }
    .dmk-chat-rating-btn svg {
      width: 18px;
      height: 18px;
    }
    .dmk-chat-rating-up:hover {
      color: #22c55e;
      background: rgba(34,197,94,0.1);
    }
    .dmk-chat-rating-down:hover {
      color: #ef4444;
      background: rgba(239,68,68,0.1);
    }

    /* Lead capture */
    .dmk-chat-lead-capture {
      align-self: flex-start;
      background: #f8f9fa;
      border: 1px solid #e5e5e5;
      border-radius: 12px;
      padding: 12px;
      max-width: 90%;
    }

    /* Handoff form */
    .dmk-chat-handoff-form {
      border-top: 1px solid #e5e5e5;
      background: #fafafa;
      flex-shrink: 0;
    }

    /* Announcement banner */
    .dmk-chat-announcement-banner {
      flex-shrink: 0;
    }

    @media (max-width: 420px) {
      .dmk-chat-panel {
        width: calc(100vw - 20px);
        height: calc(100vh - 80px);
        border-radius: 8px;
      }
    }
  `;
}
