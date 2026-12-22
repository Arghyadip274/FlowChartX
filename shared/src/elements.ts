import type { ModelElement } from './model.ts';

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/**
 * Element ids whose names occur in the given text labels of a diagram.
 * Longer names win, so "Order Service" does not also count as "Order".
 */
export function findElements(labels: string[], elements: ModelElement[]): string[] {
  const byLength = [...elements].sort((a, b) => b.name.length - a.name.length);
  const found = new Set<string>();
  for (const label of labels) {
    let text = label.replace(/\s+/g, ' ').toLowerCase();
    for (const element of byLength) {
      const name = element.name.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!name) continue;
      let at = text.indexOf(name);
      while (at !== -1) {
        if (!isWordChar(text[at - 1]) && !isWordChar(text[at + name.length])) {
          found.add(element.id);
          text = text.slice(0, at) + '\u0000'.repeat(name.length) + text.slice(at + name.length);
        }
        at = text.indexOf(name, at + 1);
      }
    }
  }
  return [...found];
}
