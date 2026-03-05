import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chat - DMK",
  description: "Chat with DMK",
};

export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="h-screen bg-white text-[#1a1a1a] flex overflow-hidden">
      {children}
    </div>
  );
}
