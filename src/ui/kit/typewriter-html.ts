/** A tag, an entity (one visible character) or a single character. */
const TOKEN = /<[^>]*>|&#?\w+;|[\s\S]/g;

const HIDDEN_OPEN = '<span style="visibility:hidden">';

/** How many characters a reader sees in `html`: tags count for nothing, an entity for one. */
export const visibleLength = (html: string) =>
  (html.match(TOKEN) ?? []).filter((t) => !t.startsWith("<")).length;

/** The visible character at `index`, entities decoded only as far as "is it a pause". */
export const visibleCharAt = (html: string, index: number) =>
  (html.match(TOKEN) ?? []).filter((t) => !t.startsWith("<"))[index] ?? "";

/**
 * `html` with only its first `shown` characters visible. The rest stays in place but hidden, so
 * the text wraps where it will end up and nothing shifts while it types. Tags are kept whole.
 */
export function revealHtml(html: string, shown: number) {
  let seen = 0;
  let hiding = false;
  let out = "";
  for (const token of html.match(TOKEN) ?? []) {
    if (token.startsWith("<")) {
      /* Close the hidden run around a tag, so it never splits an element */
      if (hiding) out += "</span>";
      hiding = false;
      out += token;
      continue;
    }
    if (seen >= shown && !hiding) {
      out += HIDDEN_OPEN;
      hiding = true;
    }
    out += token;
    seen++;
  }
  return hiding ? out + "</span>" : out;
}
