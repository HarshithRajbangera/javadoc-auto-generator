/**
 * Bracket/paren/brace-aware text utilities. Java generics (`Map<K, V>`)
 * mean a naive `split(',')` on a parameter list breaks; these helpers
 * track nesting depth across (), [], <>, and "" so commas *inside*
 * generic type arguments are not treated as parameter separators.
 */
export class TextUtils {
  /**
   * Splits `text` on top-level commas only — commas nested inside
   * (), [], <>, or string/char literals are ignored.
   */
  static splitTopLevel(text: string, delimiter: string = ','): string[] {
    const parts: string[] = [];
    let depthParen = 0;
    let depthBracket = 0;
    let depthAngle = 0;
    let inString = false;
    let inChar = false;
    let current = '';

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const prev = i > 0 ? text[i - 1] : '';

      if (inString) {
        current += ch;
        if (ch === '"' && prev !== '\\') {
          inString = false;
        }
        continue;
      }
      if (inChar) {
        current += ch;
        if (ch === "'" && prev !== '\\') {
          inChar = false;
        }
        continue;
      }

      switch (ch) {
        case '"':
          inString = true;
          current += ch;
          continue;
        case "'":
          inChar = true;
          current += ch;
          continue;
        case '(':
          depthParen++;
          break;
        case ')':
          depthParen--;
          break;
        case '[':
          depthBracket++;
          break;
        case ']':
          depthBracket--;
          break;
        case '<':
          depthAngle++;
          break;
        case '>':
          // Guard against "->" and ">=" / right-shift false positives is
          // out of scope for method signatures; simple decrement is safe
          // for generic type argument lists in this context.
          if (depthAngle > 0) {
            depthAngle--;
          }
          break;
        default:
          break;
      }

      const atTopLevel = depthParen === 0 && depthBracket === 0 && depthAngle === 0;
      if (atTopLevel && ch === delimiter) {
        parts.push(current);
        current = '';
        continue;
      }
      current += ch;
    }
    if (current.trim().length > 0 || parts.length > 0) {
      parts.push(current);
    }
    return parts.map((p) => p.trim()).filter((p) => p.length > 0);
  }

  /**
   * Given source text and the index of an opening brace `{`, returns the
   * index of its matching closing brace, accounting for nested braces and
   * braces that appear inside string/char literals or comments.
   * Returns -1 if no match is found.
   */
  static findMatchingBrace(text: string, openBraceIndex: number): number {
    if (text[openBraceIndex] !== '{') {
      return -1;
    }
    let depth = 0;
    let inString = false;
    let inChar = false;
    let inLineComment = false;
    let inBlockComment = false;

    for (let i = openBraceIndex; i < text.length; i++) {
      const ch = text[i];
      const next = i + 1 < text.length ? text[i + 1] : '';
      const prev = i > 0 ? text[i - 1] : '';

      if (inLineComment) {
        if (ch === '\n') {
          inLineComment = false;
        }
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inString) {
        if (ch === '"' && prev !== '\\') {
          inString = false;
        }
        continue;
      }
      if (inChar) {
        if (ch === "'" && prev !== '\\') {
          inChar = false;
        }
        continue;
      }

      if (ch === '/' && next === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "'") {
        inChar = true;
        continue;
      }
      if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return i;
        }
      }
    }
    return -1;
  }

  /** Removes single-line and block comments from a snippet, preserving line breaks. */
  static stripComments(text: string): string {
    let result = '';
    let inString = false;
    let inChar = false;
    let inLineComment = false;
    let inBlockComment = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = i + 1 < text.length ? text[i + 1] : '';
      const prev = i > 0 ? text[i - 1] : '';

      if (inLineComment) {
        if (ch === '\n') {
          inLineComment = false;
          result += ch;
        }
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        } else if (ch === '\n') {
          result += ch;
        }
        continue;
      }
      if (inString) {
        result += ch;
        if (ch === '"' && prev !== '\\') {
          inString = false;
        }
        continue;
      }
      if (inChar) {
        result += ch;
        if (ch === "'" && prev !== '\\') {
          inChar = false;
        }
        continue;
      }
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"') {
        inString = true;
        result += ch;
        continue;
      }
      if (ch === "'") {
        inChar = true;
        result += ch;
        continue;
      }
      result += ch;
    }
    return result;
  }
}
