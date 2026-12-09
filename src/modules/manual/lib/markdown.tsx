import { Fragment, type ReactNode } from "react";

// Markdown ຂະໜາດນ້ອຍສຳລັບຄູ່ມື (ບໍ່ໃຊ້ dangerouslySetInnerHTML):
// ## / ### ຫົວຂໍ້, - ລາຍການ, 1. ລາຍການລຳດັບ, > ໝາຍເຫດ, **ໂຕໜາ**, `ໂຄດ`, ແຖວຫວ່າງ = ຂຶ້ນຫຍໍ້ໜ້າໃໝ່

export type Section = { id: string; title: string; text: string };

export function slug(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}\p{M}-]/gu, "");
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    out.push(
      tok.startsWith("**") ? (
        <strong key={k++}>{tok.slice(2, -2)}</strong>
      ) : (
        <code key={k++} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
          {tok.slice(1, -1)}
        </code>
      )
    );
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** ແບ່ງເປັນຫົວຂໍ້ (##) ສຳລັບການຄົ້ນຫາ */
export function sections(md: string): Section[] {
  const res: Section[] = [];
  let cur: Section | null = null;
  for (const line of md.split("\n")) {
    const h = /^##\s+(.*)$/.exec(line);
    if (h) {
      cur = { id: slug(h[1]), title: h[1].trim(), text: "" };
      res.push(cur);
    } else if (cur) cur.text += line.replace(/[#*`>-]/g, " ") + " ";
  }
  return res;
}

export function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const lines = source.replace(/\r/g, "").split("\n");
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h2 = /^##\s+(.*)$/.exec(line);
    const h3 = /^###\s+(.*)$/.exec(line);
    if (h2) {
      blocks.push(
        <h2 key={k++} id={slug(h2[1])} className="mt-6 scroll-mt-20 border-b pb-1 text-lg font-semibold">
          {inline(h2[1])}
        </h2>
      );
      i++;
    } else if (h3) {
      blocks.push(
        <h3 key={k++} className="mt-4 font-semibold">
          {inline(h3[1])}
        </h3>
      );
      i++;
    } else if (/^\s*-\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*-\s+/, ""));
      blocks.push(
        <ul key={k++} className="ml-5 list-disc space-y-1">
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </ul>
      );
    } else if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ""));
      blocks.push(
        <ol key={k++} className="ml-5 list-decimal space-y-1">
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </ol>
      );
    } else if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(
        <p key={k++} className="rounded-md border-l-4 border-primary bg-primary/5 px-3 py-2 text-sm">
          {inline(quote.join(" "))}
        </p>
      );
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|\s*-\s|\s*\d+\.\s|>)/.test(lines[i])) para.push(lines[i++]);
      blocks.push(<p key={k++}>{inline(para.join(" "))}</p>);
    }
  }
  return <div className="space-y-3 leading-relaxed">{blocks.map((b, j) => <Fragment key={j}>{b}</Fragment>)}</div>;
}
