export class XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[] = [];
  text = "";

  constructor(name: string, attrs: Record<string, string> = {}) {
    this.name = name;
    this.attrs = attrs;
  }

  child(name: string): XmlElement | undefined {
    return this.children.find((c) => c.name === name);
  }

  all(name: string): XmlElement[] {
    return this.children.filter((c) => c.name === name);
  }

  childText(name: string): string | null {
    return this.child(name)?.text ?? null;
  }
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const ESCAPES: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" };

export function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (c) => ESCAPES[c]!);
}

export function unescapeXml(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (!code.startsWith("#")) return ENTITIES[code] ?? whole;
    const value = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : whole;
  });
}

const TAG = /<(\/?)([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTR = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const STREAM = "stream:stream";
const SKIPPED: [string, string][] = [
  ["<?", "?>"],
  ["<!--", "-->"],
];

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of raw.matchAll(ATTR)) attrs[m[1]!] = unescapeXml(m[2] ?? m[3] ?? "");
  return attrs;
}

export class StanzaReader {
  #buffer = "";

  push(chunk: string): XmlElement[] {
    this.#buffer += chunk;
    const buffer = this.#buffer;
    const stanzas: XmlElement[] = [];
    const stack: XmlElement[] = [];
    let consumed = 0;
    let i = 0;

    const complete = (el: XmlElement, end: number) => {
      const parent = stack.at(-1);
      if (parent) parent.children.push(el);
      else {
        stanzas.push(el);
        consumed = end;
      }
    };

    scan: while (i < buffer.length) {
      const lt = buffer.indexOf("<", i);
      if (lt === -1) break;
      const parent = stack.at(-1);
      if (parent) parent.text += unescapeXml(buffer.slice(i, lt));

      for (const [open, close] of SKIPPED) {
        if (!buffer.startsWith(open, lt)) continue;
        const end = buffer.indexOf(close, lt + open.length);
        if (end === -1) break scan;
        i = end + close.length;
        if (!stack.length) consumed = i;
        continue scan;
      }
      if (buffer.startsWith("<![CDATA[", lt)) {
        const end = buffer.indexOf("]]>", lt);
        if (end === -1) break;
        if (parent) parent.text += buffer.slice(lt + 9, end);
        i = end + 3;
        continue;
      }

      TAG.lastIndex = lt;
      const match = TAG.exec(buffer);
      if (!match) {
        if (buffer.indexOf(">", lt) === -1) break;
        throw new Error("XML inválido do chat da Riot");
      }
      const [whole, closing, name, rawAttrs, selfClosing] = match;
      i = lt + whole.length;

      if (closing) {
        if (name === STREAM && !stack.length) {
          complete(new XmlElement("stream:end"), i);
          continue;
        }
        const el = stack.pop();
        if (!el || el.name !== name) throw new Error(`XML inválido do chat da Riot: </${name}>`);
        complete(el, i);
        continue;
      }

      const el = new XmlElement(name!, parseAttrs(rawAttrs ?? ""));
      if ((name === STREAM && !stack.length) || selfClosing) complete(el, i);
      else stack.push(el);
    }

    this.#buffer = buffer.slice(consumed);
    return stanzas;
  }
}
