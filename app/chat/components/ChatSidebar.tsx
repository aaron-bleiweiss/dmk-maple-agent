"use client";

interface ConversationEntry {
  sessionId: string;
  title: string;
  timestamp: number;
}

interface ChatSidebarProps {
  conversations: ConversationEntry[];
  activeSessionId: string | null;
  onNewChat: () => void;
  onSelectConversation: (sessionId: string) => void;
  isOpen: boolean;
  onToggle: () => void;
}

function groupConversations(convos: ConversationEntry[]) {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOf7DaysAgo = startOfToday - 7 * 86400000;

  const groups: { label: string; items: ConversationEntry[] }[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 Days", items: [] },
    { label: "Older", items: [] },
  ];

  for (const c of convos) {
    const ts = c.timestamp;
    if (ts >= startOfToday) groups[0].items.push(c);
    else if (ts >= startOfYesterday) groups[1].items.push(c);
    else if (ts >= startOf7DaysAgo) groups[2].items.push(c);
    else groups[3].items.push(c);
  }

  return groups.filter((g) => g.items.length > 0);
}

export default function ChatSidebar({
  conversations,
  activeSessionId,
  onNewChat,
  onSelectConversation,
  isOpen,
  onToggle,
}: ChatSidebarProps) {
  const groups = groupConversations(conversations);

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={onToggle}
        />
      )}

      <aside
        className={`
          fixed md:relative z-50 md:z-0
          w-[280px] h-full bg-[#0F3029] border-r border-[#275B4E]/30
          flex flex-col transition-transform duration-200
          ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* Company logo */}
        <div className="p-4 border-b border-[#275B4E]/30">
          <img src="/logo-white.svg" alt="DMK" className="w-full" />
          <a
            href="https://dannemking.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200 transition mt-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-3 h-3">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            dannemking.com
          </a>
        </div>

        {/* New Chat button */}
        <div className="p-3">
          <button
            onClick={onNewChat}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#275B4E] text-white hover:bg-[#1e4a3f] transition text-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-4 h-4"
            >
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
            </svg>
            New Chat
          </button>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto px-2">
          {groups.map((group) => (
            <div key={group.label} className="mb-3">
              <p className="px-2 py-1 text-xs text-gray-400 font-medium uppercase tracking-wide">
                {group.label}
              </p>
              {group.items.map((convo) => (
                <button
                  key={convo.sessionId}
                  onClick={() => onSelectConversation(convo.sessionId)}
                  className={`
                    w-full text-left px-3 py-2 rounded-lg text-sm transition
                    ${
                      convo.sessionId === activeSessionId
                        ? "bg-[#275B4E] text-white"
                        : "text-gray-200 hover:bg-[#275B4E]/30 hover:text-white"
                    }
                  `}
                >
                  <span
                    className="block"
                    style={{
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {convo.title}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {conversations.length === 0 && (
            <p className="text-center text-gray-600 text-sm mt-8">
              No conversations yet
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
