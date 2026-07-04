/**
 * Small, dependency-free string helpers used throughout the parser and
 * generator. Kept framework-agnostic (no `vscode` imports) so they can be
 * unit tested with plain Mocha, without spinning up the VS Code test host.
 */
export class StringUtils {
  /**
   * Splits an identifier written in camelCase or PascalCase into its
   * constituent lowercase words.
   *
   * Examples:
   *   "getName"        -> ["get", "name"]
   *   "isEnabled"       -> ["is", "enabled"]
   *   "loadHTTPConfig"  -> ["load", "http", "config"]
   *   "userId"          -> ["user", "id"]
   */
  static splitCamelCase(identifier: string): string[] {
    if (!identifier) {
      return [];
    }
    // Insert a boundary between a lowercase/digit and an uppercase letter,
    // and between a run of uppercase letters and a following
    // Uppercase+lowercase pair (handles acronyms like "HTTPConfig").
    const withBoundaries = identifier
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/[_$]+/g, ' ');
    return withBoundaries
      .split(/\s+/)
      .filter((w) => w.length > 0)
      .map((w) => w.toLowerCase());
  }

  /** Capitalizes only the first character of a string, leaving the rest untouched. */
  static capitalizeFirst(text: string): string {
    if (!text) {
      return text;
    }
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /** Ensures a sentence ends with a period (or keeps existing ?/!) . */
  static ensureSentenceEnding(text: string): string {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return trimmed;
    }
    if (/[.!?]$/.test(trimmed)) {
      return trimmed;
    }
    return `${trimmed}.`;
  }

  /** Extracts the leading whitespace (spaces/tabs) of a line. */
  static leadingWhitespace(line: string): string {
    const match = line.match(/^[ \t]*/);
    return match ? match[0] : '';
  }

  /**
   * Wraps `text` into multiple lines no longer than `maxWidth` characters,
   * breaking only on whitespace so words are never split.
   */
  static wrapText(text: string, maxWidth: number): string[] {
    if (maxWidth <= 0 || text.length <= maxWidth) {
      return [text];
    }
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`;
      if (candidate.length > maxWidth && current.length > 0) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current.length > 0) {
      lines.push(current);
    }
    return lines;
  }

  /** Joins words back into a lowercase, space-separated phrase, e.g. ["user", "id"] -> "user id". */
  static wordsToPhrase(words: string[]): string {
    return words.join(' ');
  }
}
