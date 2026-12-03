/**
 * The one-file rule. An item runs from a `blob:` URL, so nothing it points at can be found. A
 * value that names another file is a fault. These places can point at a file:
 *
 * - the attributes `src`, `href`, `poster`, `action`, `formaction` and `srcset`, and `data` on `<object>`;
 * - CSS `url()` and `@import`, in a `<style>` and in a `style` attribute.
 *
 * Only `data:`, `blob:` and `#fragment` values are fine. Text in a `<script>` is code, so it is
 * not read here. The headless run catches an address that a script builds.
 */

/** A value that points outside the file. */
export interface FileLink {
  /** Where it is in the text, so the caller can say its line. */
  index: number;
  /** The value as written. */
  value: string;
  /** The words for a message, given the value cut to a readable length. */
  describe: (shown: string) => string;
}

const INSIDE = /^\s*(?:data:|blob:|#)/i;

const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s][^)]*?))\s*\)/gi;
const CSS_IMPORT = /@import\s+(?:"([^"]*)"|'([^']*)')/gi;

const FILE_ATTRIBUTES = new Set([
  "src",
  "href",
  "poster",
  "action",
  "formaction",
]);
const SRCSET_ATTRIBUTES = new Set(["srcset", "imagesrcset"]);

interface Attribute {
  name: string;
  value: string;
  index: number;
}

interface Tag {
  name: string;
  attributes: Attribute[];
  /** The css inside a `<style>`. */
  css?: { text: string; index: number };
}

/** Every value in the text that points outside it, in the order found. */
export function findFileLinks(text: string): FileLink[] {
  const links: FileLink[] = [];
  const add = (
    index: number,
    value: string,
    describe: FileLink["describe"],
  ) => {
    if (!INSIDE.test(value)) links.push({ index, value, describe });
  };
  const addCss = (css: string, base: number) => {
    for (const m of css.matchAll(CSS_URL)) {
      const value = m[1] ?? m[2] ?? m[3] ?? "";
      add(base + m.index, value, (shown) => `url("${shown}") in CSS`);
    }
    for (const m of css.matchAll(CSS_IMPORT)) {
      const value = m[1] ?? m[2] ?? "";
      add(base + m.index, value, (shown) => `@import "${shown}" in CSS`);
    }
  };

  for (const tag of readTags(text)) {
    if (tag.css) addCss(tag.css.text, tag.css.index);
    for (const attribute of tag.attributes) {
      const local = attribute.name.slice(attribute.name.lastIndexOf(":") + 1);
      const describe = (shown: string) =>
        `<${tag.name} ${attribute.name}="${shown}">`;
      if (
        FILE_ATTRIBUTES.has(local) ||
        (local === "data" && tag.name === "object")
      ) {
        add(attribute.index, attribute.value, describe);
      } else if (SRCSET_ATTRIBUTES.has(local)) {
        for (const url of srcsetUrls(attribute.value)) {
          add(attribute.index, url, describe);
        }
      } else if (local === "style") {
        addCss(attribute.value, attribute.index);
      }
    }
  }
  return links;
}

const isSpace = (c: string) =>
  c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";

/**
 * Each start tag of the text, with its attributes. The text of a `<script>` is skipped: it is
 * code, not markup. One pass over the text, with no backtracking, so a large file is fast.
 */
function* readTags(text: string): Generator<Tag> {
  const n = text.length;
  let pos = 0;
  while (pos < n) {
    const lt = text.indexOf("<", pos);
    if (lt === -1) return;
    pos = lt + 1;
    if (!/[a-zA-Z]/.test(text.charAt(pos))) continue;

    let i = pos;
    while (
      i < n &&
      !isSpace(text.charAt(i)) &&
      !"/>".includes(text.charAt(i))
    ) {
      i++;
    }
    const name = text.slice(pos, i).toLowerCase();
    const attributes: Attribute[] = [];

    while (i < n) {
      while (i < n && (isSpace(text.charAt(i)) || text.charAt(i) === "/")) i++;
      if (i >= n) break;
      if (text.charAt(i) === ">") {
        i++;
        break;
      }
      const nameStart = i;
      while (
        i < n &&
        !isSpace(text.charAt(i)) &&
        !"/>=".includes(text.charAt(i))
      ) {
        i++;
      }
      if (i === nameStart) {
        i++; // a lone "="
        continue;
      }
      const attributeName = text.slice(nameStart, i).toLowerCase();
      while (i < n && isSpace(text.charAt(i))) i++;
      let value = "";
      if (text.charAt(i) === "=") {
        i++;
        while (i < n && isSpace(text.charAt(i))) i++;
        const quote = text.charAt(i);
        if (quote === '"' || quote === "'") {
          const close = text.indexOf(quote, i + 1);
          const end = close === -1 ? n : close;
          value = text.slice(i + 1, end);
          i = close === -1 ? n : close + 1;
        } else {
          const valueStart = i;
          while (i < n && !isSpace(text.charAt(i)) && text.charAt(i) !== ">") {
            i++;
          }
          value = text.slice(valueStart, i);
        }
      }
      attributes.push({ name: attributeName, value, index: nameStart });
    }
    pos = i;

    if (name === "script" || name === "style") {
      const close = new RegExp(`</${name}[\\s/>]`, "gi");
      close.lastIndex = pos;
      const end = close.exec(text)?.index ?? n;
      if (name === "style") {
        yield {
          name,
          attributes,
          css: { text: text.slice(pos, end), index: pos },
        };
      } else {
        yield { name, attributes };
      }
      pos = end;
    } else {
      yield { name, attributes };
    }
  }
}

/** The addresses in a `srcset`: `a.png 1x, b.png 2x` gives `a.png` and `b.png`. */
function srcsetUrls(value: string): string[] {
  const urls: string[] = [];
  const n = value.length;
  let i = 0;
  while (i < n) {
    while (i < n && (isSpace(value.charAt(i)) || value.charAt(i) === ",")) i++;
    const start = i;
    while (i < n && !isSpace(value.charAt(i))) i++;
    let url = value.slice(start, i);
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
    } else {
      // Skip the descriptor ("2x", "100w") up to the comma, as the html rules say.
      let depth = 0;
      while (i < n) {
        const c = value.charAt(i++);
        if (c === "(") depth++;
        else if (c === ")") depth--;
        else if (c === "," && depth === 0) break;
      }
    }
    if (url !== "") urls.push(url);
  }
  return urls;
}
