import { escapeHtml, uniq } from "./storage.js";

export function normalizeTags(input) {
  const parts = String(input || "")
    .split(/[，,]/g)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.slice(0, 20));
  return uniq(parts).slice(0, 8);
}

function inlineFormat(escapedLine) {
  const bolded = escapedLine.replaceAll(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const italic = bolded.replaceAll(/\*(.+?)\*/g, "<em>$1</em>");
  return italic;
}

export function toSafeHtmlFromPlainText(text) {
  const lines = String(text || "").replaceAll("\r\n", "\n").split("\n");
  const blocks = [];
  let listBuf = [];

  const flushList = () => {
    if (!listBuf.length) return;
    blocks.push(`<ul>${listBuf.map((li) => `<li>${li}</li>`).join("")}</ul>`);
    listBuf = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushList();
      continue;
    }

    if (line.startsWith("- ")) {
      const item = inlineFormat(escapeHtml(line.slice(2).trim()));
      listBuf.push(item);
      continue;
    }

    flushList();

    if (line.startsWith(">")) {
      const body = inlineFormat(escapeHtml(line.replace(/^>\s?/, "")));
      blocks.push(`<blockquote>${body}</blockquote>`);
      continue;
    }

    if (line.startsWith("## ")) {
      const body = inlineFormat(escapeHtml(line.slice(3).trim()));
      blocks.push(`<h2>${body}</h2>`);
      continue;
    }

    if (line.startsWith("# ")) {
      const body = inlineFormat(escapeHtml(line.slice(2).trim()));
      blocks.push(`<h2>${body}</h2>`);
      continue;
    }

    const body = inlineFormat(escapeHtml(line));
    blocks.push(`<p>${body}</p>`);
  }

  flushList();
  return blocks.join("");
}

export function snippetFromText(text, maxLen = 60) {
  const clean = String(text || "").replaceAll(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen)}…`;
}
