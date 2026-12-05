import { useEffect, useState } from "react";
import { Text } from "theme-ui";
import { revealHtml, visibleCharAt, visibleLength } from "./typewriter-html";

/** About 60 characters a second: quick enough never to make a reader wait. */
const CHAR_MS = 16;
/** A beat after a sentence and a breath after a clause, so it reads like speech. */
const SENTENCE_PAUSE_MS = 160;
const CLAUSE_PAUSE_MS = 70;

const delayAfter = (char: string) =>
  /[.!?…]/.test(char) ? SENTENCE_PAUSE_MS : /[,;:—]/.test(char) ? CLAUSE_PAUSE_MS : CHAR_MS;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Types out `html` a character at a time, RPG style, starting over whenever the text changes.
 * Clicking shows the rest at once. Laid out at full size from the start, so nothing reflows.
 */
export const Typewriter = ({ html }: { html: string }) => {
  const total = visibleLength(html);
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? total : 0));

  /* New text starts over, reset while rendering so the old text never flashes in full */
  const [typed, setTyped] = useState(html);
  if (typed !== html) {
    setTyped(html);
    setShown(prefersReducedMotion() ? total : 0);
  }

  useEffect(() => {
    if (shown >= total) return;
    const timer = setTimeout(
      () => setShown((n) => n + 1),
      shown === 0 ? CHAR_MS : delayAfter(visibleCharAt(html, shown - 1)),
    );
    return () => clearTimeout(timer);
  }, [html, shown, total]);

  return (
    <Text
      as="span"
      aria-label={html.replace(/<[^>]*>/g, "")}
      onClick={() => setShown(total)}
      dangerouslySetInnerHTML={{ __html: revealHtml(html, shown) }}
    />
  );
};
