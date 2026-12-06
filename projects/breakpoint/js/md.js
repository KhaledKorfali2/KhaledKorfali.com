// A small Markdown renderer for the lesson files. Everything is escaped first,
// so lesson text can never inject markup. Supports: headings, paragraphs,
// fenced code, inline code, bold, links, bullet and numbered lists, tables
// and block quotes.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function inline(text) {
  // Pull code spans out first so nothing inside them is treated as markup.
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) =>
      /^(#\/|https:\/\/)/.test(url) ? `<a href="${url}"${url.startsWith("https") ? ' target="_blank" rel="noopener"' : ""}>${label}</a>` : m);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}

// Split a table row on pipes that are not inside a code span.
function cells(line) {
  const out = [];
  let cur = "", inCode = false;
  for (const ch of line.trim().replace(/^\|/, "").replace(/\|$/, "")) {
    if (ch === "`") inCode = !inCode;
    if (ch === "|" && !inCode) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function render(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const html = [];
  let i = 0;
  const isBlockStart = (l) => /^(#{1,4} |```|> |\||- |\d+\. )/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      html.push(`<div class="code" data-lang="${esc(lang)}"><button type="button" class="copy" data-copy>Copy</button><pre><code>${esc(body.join("\n"))}</code></pre></div>`);
      continue;
    }
    const h = /^(#{1,4}) (.*)$/.exec(line);
    if (h) { html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      html.push(`<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${
        body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (line.startsWith("> ")) {
      const body = [];
      while (i < lines.length && lines[i].startsWith("> ")) body.push(lines[i++].slice(2));
      html.push(`<blockquote>${inline(body.join(" "))}</blockquote>`);
      continue;
    }
    if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const re = ordered ? /^\d+\. / : /^- /;
      const items = [];
      while (i < lines.length && re.test(lines[i])) {
        let item = lines[i++].replace(re, "");
        while (i < lines.length && /^ {2,}\S/.test(lines[i])) item += " " + lines[i++].trim();
        items.push(item);
      }
      html.push(`<${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) para.push(lines[i++]);
    html.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return html.join("\n");
}

/** Split a lesson file into its title, intro and named `## ` sections. */
export function sections(md) {
  const out = { title: "", intro: "", parts: {} };
  let name = null;
  const buf = { intro: [] };
  let inCode = false;
  for (const line of md.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("```")) inCode = !inCode;
    if (!inCode && !out.title && line.startsWith("# ")) { out.title = line.slice(2).trim(); continue; }
    if (!inCode && /^## /.test(line)) { name = line.slice(3).trim(); buf[name] = []; continue; }
    (name ? buf[name] : buf.intro).push(line);
  }
  out.intro = buf.intro.join("\n");
  for (const k of Object.keys(buf)) if (k !== "intro") out.parts[k] = buf[k].join("\n");
  return out;
}
