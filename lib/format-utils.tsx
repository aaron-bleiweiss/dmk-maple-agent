import React from "react";

export function stripMarkdown(text: string): string {
  // Note: markdown links [text](url) and **bold** are intentionally preserved
  // here and converted to <a> / <strong> elements later in linkify().
  return text
    .replace(/\[NO_ANSWER\]\s*/g, "")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\u2014/g, " - ")
    .replace(/^\s*[.,:;!?]\s*$/gm, "");
}

const URL_REGEX = /https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,!?]/g;
const MD_LINK_REGEX = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

// Parse a plain string for **bold** spans and return React nodes. Plain text
// outside bold spans is returned as-is. Used wherever we'd otherwise push a
// raw string into the rendered output.
export function parseInline(str: string, keyPrefix: string): React.ReactNode[] {
  if (!str.includes("**")) return [str];
  const result: React.ReactNode[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(str)) !== null) {
    if (match.index > lastIndex) {
      result.push(str.slice(lastIndex, match.index));
    }
    result.push(<strong key={`${keyPrefix}-b-${i++}`}>{match[1]}</strong>);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < str.length) {
    result.push(str.slice(lastIndex));
  }
  return result;
}

// Process the inline content of a single line: markdown links, bare URLs, and
// **bold**. The input string must NOT contain newlines — block-level concerns
// (lists, line breaks) are handled by the caller (linkify).
function renderInline(
  str: string,
  keyPrefix: string,
  className: string
): React.ReactNode[] {
  type Segment =
    | { kind: "text"; value: string }
    | { kind: "mdlink"; text: string; url: string };

  // 1. Split around markdown links so we can render the friendly link text.
  const mdRe = new RegExp(MD_LINK_REGEX.source, "g");
  const segments: Segment[] = [];
  let cursor = 0;
  let mdMatch: RegExpExecArray | null;
  while ((mdMatch = mdRe.exec(str)) !== null) {
    if (mdMatch.index > cursor) {
      segments.push({ kind: "text", value: str.slice(cursor, mdMatch.index) });
    }
    segments.push({ kind: "mdlink", text: mdMatch[1], url: mdMatch[2] });
    cursor = mdMatch.index + mdMatch[0].length;
  }
  if (cursor < str.length) {
    segments.push({ kind: "text", value: str.slice(cursor) });
  }

  // 2. For each segment, emit <a> for markdown links, otherwise walk bare URLs
  //    and route plain text through parseInline so **bold** is honored.
  const out: React.ReactNode[] = [];
  let k = 0;
  for (const seg of segments) {
    if (seg.kind === "mdlink") {
      const mdKey = `${keyPrefix}-md-${k++}`;
      out.push(
        <a
          key={mdKey}
          href={seg.url}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          {parseInline(seg.text, mdKey)}
        </a>
      );
      continue;
    }

    // Fresh regex instance each call — module-level URL_REGEX has stateful
    // lastIndex which would corrupt subsequent walks.
    const urlRe = new RegExp(URL_REGEX.source, "g");
    let lastIdx = 0;
    let urlMatch: RegExpExecArray | null;
    while ((urlMatch = urlRe.exec(seg.value)) !== null) {
      if (urlMatch.index > lastIdx) {
        out.push(
          ...parseInline(seg.value.slice(lastIdx, urlMatch.index), `${keyPrefix}-t-${k++}`)
        );
      }
      const url = urlMatch[0];
      out.push(
        <a
          key={`${keyPrefix}-u-${k++}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          {url}
        </a>
      );
      lastIdx = urlMatch.index + url.length;
    }
    if (lastIdx < seg.value.length) {
      out.push(...parseInline(seg.value.slice(lastIdx), `${keyPrefix}-e-${k++}`));
    }
  }
  return out;
}

const NUMBERED_RE = /^\d+\.\s+(.*)/;
const BULLET_RE = /^-\s+(.*)/;

export function linkify(text: string, linkClassName?: string): React.ReactNode[] {
  const cleaned = stripMarkdown(text);
  const className =
    linkClassName || "text-[#275B4E] underline hover:text-[#1e4a3f] break-all";

  // Walk the cleaned text line by line, grouping consecutive list items into
  // native <ol>/<ul> elements so the browser handles hanging indent. Plain
  // lines are joined with <br> elements as before.
  const lines = cleaned.split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  const pushBr = () => {
    out.push(<br key={`br-${blockKey++}`} />);
  };

  while (i < lines.length) {
    const line = lines[i];
    const numbered = line.match(NUMBERED_RE);
    const bullet = !numbered && line.match(BULLET_RE);

    if (numbered || bullet) {
      const isOrdered = !!numbered;
      const itemRe = isOrdered ? NUMBERED_RE : BULLET_RE;
      const items: React.ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length) {
        const m = lines[i].match(itemRe);
        if (m) {
          const itemKey = `li-${blockKey}-${itemIdx++}`;
          items.push(
            <li key={itemKey}>{renderInline(m[1], itemKey, className)}</li>
          );
          i++;
          continue;
        }
        // Not a list item. If it's a blank line and the next non-blank line is
        // another item of the same type, swallow the blank(s) and keep going —
        // markdown commonly puts blank lines between items, and we don't want
        // those to split a list into multiple <ol>/<ul> blocks (which would
        // restart numbering at 1).
        if (lines[i].trim() === "") {
          let lookahead = i + 1;
          while (lookahead < lines.length && lines[lookahead].trim() === "") {
            lookahead++;
          }
          if (lookahead < lines.length && lines[lookahead].match(itemRe)) {
            i = lookahead;
            continue;
          }
        }
        break;
      }
      const listKey = `list-${blockKey++}`;
      if (isOrdered) {
        out.push(
          <ol key={listKey} className="list-decimal pl-6 my-1 space-y-1">
            {items}
          </ol>
        );
      } else {
        out.push(
          <ul key={listKey} className="list-disc pl-6 my-1 space-y-1">
            {items}
          </ul>
        );
      }
      continue;
    }

    // Plain (non-list) line.
    const lineKey = `ln-${blockKey++}`;
    if (line) {
      if (/^\s{2,}/.test(line)) {
        // Indented continuation line outside of a list — preserve the visual
        // indent with a small inline-block padding-left so the indent survives
        // HTML whitespace collapsing.
        out.push(
          <span
            key={lineKey}
            style={{ display: "inline-block", paddingLeft: 16 }}
          >
            {renderInline(line.trimStart(), lineKey, className)}
          </span>
        );
      } else {
        out.push(
          <React.Fragment key={lineKey}>
            {renderInline(line, lineKey, className)}
          </React.Fragment>
        );
      }
    }
    if (i < lines.length - 1) {
      pushBr();
    }
    i++;
  }

  return out;
}
