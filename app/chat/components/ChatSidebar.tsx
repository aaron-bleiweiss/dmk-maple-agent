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
          w-[280px] h-full bg-gray-950 border-r border-gray-800
          flex flex-col transition-transform duration-200
          ${isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* Company name */}
        <div className="p-4 border-b border-gray-800">
          <h1 className="text-lg font-semibold text-white">DMK</h1>
        </div>

        {/* New Chat button */}
        <div className="p-3">
          <button
            onClick={onNewChat}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-700 text-gray-300 hover:bg-gray-800 transition text-sm"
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
              <p className="px-2 py-1 text-xs text-gray-500 font-medium uppercase tracking-wide">
                {group.label}
              </p>
              {group.items.map((convo) => (
                <button
                  key={convo.sessionId}
                  onClick={() => onSelectConversation(convo.sessionId)}
                  className={`
                    w-full text-left px-3 py-2 rounded-lg text-sm truncate transition
                    ${
                      convo.sessionId === activeSessionId
                        ? "bg-gray-800 text-white"
                        : "text-gray-400 hover:bg-gray-800/50 hover:text-gray-200"
                    }
                  `}
                >
                  {convo.title.length > 50
                    ? convo.title.slice(0, 50) + "\u2026"
                    : convo.title}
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
