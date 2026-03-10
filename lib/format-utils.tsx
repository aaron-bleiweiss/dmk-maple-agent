import React from "react";

export function stripMarkdown(text: string): string {
  return text
    .replace(/\[NO_ANSWER\]\s*/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$2")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\u2014/g, " - ")
    .replace(/^\s*[.,:;!?]\s*$/gm, "");
}

const URL_REGEX = /https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,!?]/g;

export function textWithBreaks(str: string, keyPrefix: string): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  const lines = str.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) result.push(<br key={`${keyPrefix}-br-${i}`} />);
    if (lines[i]) {
      if (/^(\d+\.\s|- )/.test(lines[i])) {
        result.push(
          <span key={`${keyPrefix}-li-${i}`} style={{ display: "inline-block", paddingLeft: 16, textIndent: -16 }}>
            {lines[i]}
          </span>
        );
      } else if (/^\s{2,}/.test(lines[i])) {
        result.push(
          <span key={`${keyPrefix}-ind-${i}`} style={{ display: "inline-block", paddingLeft: 16 }}>
            {lines[i].trimStart()}
          </span>
        );
      } else {
        result.push(lines[i]);
      }
    }
  }
  return result;
}

export function linkify(text: string, linkClassName?: string): React.ReactNode[] {
  const cleaned = stripMarkdown(text);
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...textWithBreaks(cleaned.slice(lastIndex, match.index), `t${match.index}`));
    }
    const url = match[0];
    parts.push(
      <a
        key={match.index}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName || "text-[#275B4E] underline hover:text-[#1e4a3f] break-all"}
      >
        {url}
      </a>
    );
    lastIndex = match.index + url.length;
  }
  if (lastIndex < cleaned.length) {
    parts.push(...textWithBreaks(cleaned.slice(lastIndex), "end"));
  }
  return parts;
}
