import { JavaMember, JavaMemberKind, JavaParameter } from '../model/JavaMember';
import { TextUtils } from '../utilities/TextUtils';
import { StringUtils } from '../utilities/StringUtils';

const MODIFIER_KEYWORDS = [
  'public',
  'protected',
  'private',
  'static',
  'final',
  'abstract',
  'synchronized',
  'native',
  'default',
  'strictfp',
  'transient',
];

// Keywords that can precede "(" but are never method/constructor declarations.
const CONTROL_FLOW_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'do',
  'synchronized',
  'return',
  'assert',
  'throw',
]);

interface RawCandidate {
  nameIndex: number;
  name: string;
  parenOpenIndex: number;
  parenCloseIndex: number;
  bodyOpenIndex: number; // -1 if none (abstract/interface method ending in ';')
  bodyCloseIndex: number; // -1 if none
  throwsText: string;
  terminatorIsBrace: boolean; // true => '{', false => ';'
}

/**
 * Parses Java source text with no dependency on the VS Code API, so it can
 * be exercised directly by unit tests. Given the full text of a `.java`
 * document and a zero-based cursor line, finds the method or constructor
 * that JavaDoc should be generated for and returns a structured
 * {@link JavaMember} describing it.
 */
export class JavaMethodParser {
  /**
   * Finds the method/constructor enclosing or immediately below the cursor
   * and returns its parsed structure, or null if none could be found.
   */
  static parse(documentText: string, cursorLine: number): JavaMember | null {
    const originalLines = documentText.split('\n');
    const stripped = TextUtils.stripComments(documentText);

    const candidates = this.findAllCandidates(stripped);
    if (candidates.length === 0) {
      return null;
    }

    const withLines = candidates.map((c) => ({
      candidate: c,
      startLine: this.lineNumberOfIndex(stripped, this.declarationStartIndex(stripped, c)),
      endLine:
        c.bodyCloseIndex >= 0
          ? this.lineNumberOfIndex(stripped, c.bodyCloseIndex)
          : this.lineNumberOfIndex(stripped, c.parenCloseIndex),
    }));

    // Mode 1: cursor is inside a method body -> pick the innermost enclosing one.
    const containing = withLines
      .filter((w) => w.candidate.bodyOpenIndex >= 0)
      .filter((w) => cursorLine >= w.startLine && cursorLine <= w.endLine)
      .sort((a, b) => b.startLine - a.startLine); // innermost = latest start
    if (containing.length > 0) {
      return this.buildMember(originalLines, stripped, containing[0].candidate);
    }

    // Mode 2: cursor is on/above a signature. Walk downward from the cursor,
    // skipping blank lines, comments, annotations, and an existing JavaDoc
    // block, to find the next declaration. If unrelated code is hit first,
    // there is no valid target.
    const sortedByStart = withLines
      .filter((w) => w.startLine >= cursorLine)
      .sort((a, b) => a.startLine - b.startLine);

    for (const candidateInfo of sortedByStart) {
      if (this.isReachableFromCursor(originalLines, cursorLine, candidateInfo.startLine)) {
        return this.buildMember(originalLines, stripped, candidateInfo.candidate);
      }
      break; // nearest candidate wasn't reachable cleanly; don't skip ahead
    }

    // Mode 3: cursor sits within a multi-line signature itself (between its
    // start line and the opening brace/semicolon).
    const withinSignature = withLines.find(
      (w) => cursorLine >= w.startLine && cursorLine <= w.endLine,
    );
    if (withinSignature) {
      return this.buildMember(originalLines, stripped, withinSignature.candidate);
    }

    return null;
  }

  /** True if only blank lines, line/block comments, annotations, or an existing JavaDoc lie between the two lines. */
  private static isReachableFromCursor(
    originalLines: string[],
    fromLine: number,
    toLine: number,
  ): boolean {
    let inBlockComment = false;
    for (let i = fromLine; i < toLine; i++) {
      const line = originalLines[i] ?? '';
      const trimmed = line.trim();
      if (inBlockComment) {
        if (trimmed.includes('*/')) {
          inBlockComment = false;
        }
        continue;
      }
      if (trimmed.length === 0) {
        continue;
      }
      if (trimmed.startsWith('/**') || trimmed.startsWith('/*')) {
        if (!trimmed.includes('*/')) {
          inBlockComment = true;
        }
        continue;
      }
      if (trimmed.startsWith('*') || trimmed.startsWith('//')) {
        continue;
      }
      if (trimmed.startsWith('@')) {
        continue;
      }
      // Anything else is unrelated code sitting between the cursor and the candidate.
      return false;
    }
    return true;
  }

  /** Scans stripped source for every `identifier(` that looks like a declaration, not a call/control-statement. */
  private static findAllCandidates(stripped: string): RawCandidate[] {
    const candidates: RawCandidate[] = [];
    const identifierBeforeParen = /(\w+)[ \t\r\n]*\($/;

    for (let i = 0; i < stripped.length; i++) {
      if (stripped[i] !== '(') {
        continue;
      }
      const windowStart = Math.max(0, i - 200);
      const before = stripped.slice(windowStart, i + 1);
      const match = before.match(identifierBeforeParen);
      if (!match) {
        continue;
      }
      const name = match[1];
      if (CONTROL_FLOW_KEYWORDS.has(name)) {
        continue;
      }
      const actualNameIndex = windowStart + match.index!;

      // Reject method calls: "obj.name(" or "new Name(" or "keyword name(" that aren't declarations.
      const charBeforeName = this.charBeforeIdentifier(stripped, actualNameIndex);
      if (charBeforeName === '.') {
        continue;
      }
      const wordBeforeName = this.wordBeforeIdentifier(stripped, actualNameIndex);
      if (wordBeforeName === 'new') {
        continue;
      }

      const parenClose = this.findMatchingParen(stripped, i);
      if (parenClose === -1) {
        continue;
      }

      // Determine what follows the parameter list.
      let cursor = parenClose + 1;
      cursor = this.skipWhitespace(stripped, cursor);
      let throwsText = '';
      if (stripped.startsWith('throws', cursor) && /[\s(]/.test(stripped[cursor + 6] ?? ' ')) {
        cursor += 'throws'.length;
        const throwsStart = cursor;
        while (cursor < stripped.length && stripped[cursor] !== '{' && stripped[cursor] !== ';') {
          cursor++;
        }
        throwsText = stripped.slice(throwsStart, cursor).trim();
      }
      cursor = this.skipWhitespace(stripped, cursor);
      const terminator = stripped[cursor];
      if (terminator !== '{' && terminator !== ';') {
        continue; // not a declaration (lambda, call, grouping, etc.)
      }

      let bodyOpenIndex = -1;
      let bodyCloseIndex = -1;
      if (terminator === '{') {
        bodyOpenIndex = cursor;
        bodyCloseIndex = TextUtils.findMatchingBrace(stripped, cursor);
      }

      candidates.push({
        nameIndex: actualNameIndex,
        name,
        parenOpenIndex: i,
        parenCloseIndex: parenClose,
        bodyOpenIndex,
        bodyCloseIndex,
        throwsText,
        terminatorIsBrace: terminator === '{',
      });
    }
    return candidates;
  }

  private static charBeforeIdentifier(text: string, identifierStart: number): string {
    let i = identifierStart - 1;
    while (i >= 0 && /\s/.test(text[i])) {
      i--;
    }
    return i >= 0 ? text[i] : '';
  }

  private static wordBeforeIdentifier(text: string, identifierStart: number): string {
    let i = identifierStart - 1;
    while (i >= 0 && /\s/.test(text[i])) {
      i--;
    }
    const end = i + 1;
    while (i >= 0 && /\w/.test(text[i])) {
      i--;
    }
    return text.slice(i + 1, end);
  }

  private static skipWhitespace(text: string, index: number): number {
    let i = index;
    while (i < text.length && /\s/.test(text[i])) {
      i++;
    }
    return i;
  }

  private static findMatchingParen(text: string, openIndex: number): number {
    let depth = 0;
    for (let i = openIndex; i < text.length; i++) {
      if (text[i] === '(') {
        depth++;
      } else if (text[i] === ')') {
        depth--;
        if (depth === 0) {
          return i;
        }
      }
    }
    return -1;
  }

  private static lineNumberOfIndex(text: string, index: number): number {
    let count = 0;
    for (let i = 0; i < index && i < text.length; i++) {
      if (text[i] === '\n') {
        count++;
      }
    }
    return count;
  }

  /** Finds where the declaration "really" starts: the beginning of its modifier/return-type/annotation preamble. */
  private static declarationStartIndex(stripped: string, candidate: RawCandidate): number {
    // Find the previous statement/block boundary: ';', '{', or '}' before the name.
    let boundary = -1;
    let depth = 0;
    for (let i = candidate.nameIndex - 1; i >= 0; i--) {
      const ch = stripped[i];
      if (ch === '>' || ch === ')' || ch === ']') {
        depth++;
      } else if (ch === '<' || ch === '(' || ch === '[') {
        depth = Math.max(0, depth - 1);
      }
      if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
        boundary = i;
        break;
      }
    }
    const searchStart = boundary + 1;
    const preamble = stripped.slice(searchStart, candidate.nameIndex);
    // Advance past leading blank lines within the preamble so the
    // "declaration start" is the first non-blank line (annotation or modifier).
    const relativeMatch = preamble.match(/\S/);
    if (!relativeMatch) {
      return candidate.nameIndex;
    }
    return searchStart + relativeMatch.index!;
  }

  private static buildMember(
    originalLines: string[],
    stripped: string,
    candidate: RawCandidate,
  ): JavaMember {
    const declStart = this.declarationStartIndex(stripped, candidate);
    const declStartLine = this.lineNumberOfIndex(stripped, declStart);
    const preambleText = stripped.slice(declStart, candidate.nameIndex);

    const annotations = this.extractAnnotations(preambleText);
    let rest = this.removeAnnotations(preambleText).trim();

    const modifiers: string[] = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const mod of MODIFIER_KEYWORDS) {
        const re = new RegExp(`^${mod}\\b\\s*`);
        if (re.test(rest)) {
          modifiers.push(mod);
          rest = rest.replace(re, '');
          changed = true;
        }
      }
    }

    // Optional method-level generic type parameters, e.g. "<T> T identity(T value)".
    let typeParameters: string[] = [];
    if (rest.startsWith('<')) {
      const closeIdx = this.findMatchingAngle(rest, 0);
      if (closeIdx > 0) {
        const inner = rest.slice(1, closeIdx);
        typeParameters = TextUtils.splitTopLevel(inner, ',');
        rest = rest.slice(closeIdx + 1).trim();
      }
    }

    // Whatever remains is either "ReturnType" (constructor has none -> rest is empty)
    // Constructors: rest is empty because name == class name and no return type precedes it.
    // Record canonical constructors look like "public record Point(int x, int y) {}";
    // the bare "record" keyword left over here should be treated the same as no return type.
    if (rest.trim() === 'record') {
      rest = '';
    }
    const returnType = rest.trim();

    const paramsText = stripped.slice(candidate.parenOpenIndex + 1, candidate.parenCloseIndex);
    const parameters = this.parseParameters(paramsText);

    const throwsTypes = candidate.throwsText
      ? TextUtils.splitTopLevel(candidate.throwsText, ',')
      : [];

    const enclosing = this.findEnclosingType(stripped, declStart);

    const isConstructor = returnType.length === 0;
    let kind: JavaMemberKind;
    if (isConstructor) {
      kind = JavaMemberKind.Constructor;
    } else if (!candidate.terminatorIsBrace) {
      kind = enclosing.isInterface ? JavaMemberKind.InterfaceMethod : JavaMemberKind.AbstractMethod;
    } else {
      kind = JavaMemberKind.Method;
    }

    const accessModifier =
      modifiers.find((m) => m === 'public' || m === 'protected' || m === 'private') ?? '';

    const indentation = StringUtils.leadingWhitespace(originalLines[declStartLine] ?? '');

    const existingDoc = this.findExistingJavaDoc(originalLines, declStartLine);

    return {
      kind,
      accessModifier,
      isStatic: modifiers.includes('static'),
      isFinal: modifiers.includes('final'),
      isAbstract: modifiers.includes('abstract'),
      isSynchronized: modifiers.includes('synchronized'),
      isDefault: modifiers.includes('default'),
      typeParameters,
      returnType,
      name: candidate.name,
      parameters,
      throwsTypes,
      annotations,
      enclosingTypeName: enclosing.name,
      enclosingTypeIsInterface: enclosing.isInterface,
      indentation,
      signatureStartLine: declStartLine,
      existingJavaDocStartLine: existingDoc ? existingDoc.startLine : -1,
      existingJavaDocEndLine: existingDoc ? existingDoc.endLine : -1,
    };
  }

  private static findMatchingAngle(text: string, openIndex: number): number {
    let depth = 0;
    for (let i = openIndex; i < text.length; i++) {
      if (text[i] === '<') {
        depth++;
      } else if (text[i] === '>') {
        depth--;
        if (depth === 0) {
          return i;
        }
      }
    }
    return -1;
  }

  private static extractAnnotations(preamble: string): string[] {
    const annotations: string[] = [];
    const regex = /@(\w+)(\([^)]*\))?/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(preamble)) !== null) {
      annotations.push(`@${m[1]}${m[2] ?? ''}`);
    }
    return annotations;
  }

  private static removeAnnotations(preamble: string): string {
    return preamble.replace(/@\w+(\([^)]*\))?/g, ' ');
  }

  private static parseParameters(paramsText: string): JavaParameter[] {
    const trimmed = paramsText.trim();
    if (trimmed.length === 0) {
      return [];
    }
    const parts = TextUtils.splitTopLevel(trimmed, ',');
    const parameters: JavaParameter[] = [];
    for (const part of parts) {
      // Strip parameter annotations like "@NonNull String name".
      const withoutAnnotations = part.replace(/@\w+(\([^)]*\))?\s*/g, '').trim();
      const withoutFinal = withoutAnnotations.replace(/^final\s+/, '').trim();
      const isVarargs = /\.\.\.\s*\w+$/.test(withoutFinal);
      const normalized = withoutFinal.replace(/\.\.\./, '[]');
      const lastSpace = this.lastTopLevelSpaceIndex(normalized);
      if (lastSpace === -1) {
        continue;
      }
      let type = normalized.slice(0, lastSpace).trim();
      let name = normalized.slice(lastSpace + 1).trim();
      // Handle trailing array brackets attached to the name, e.g. "int values[]".
      const trailingArray = name.match(/^(\w+)((?:\[\])+)$/);
      if (trailingArray) {
        name = trailingArray[1];
        type = `${type}${trailingArray[2]}`;
      }
      if (!name) {
        continue;
      }
      parameters.push({ type, name, isVarargs });
    }
    return parameters;
  }

  private static lastTopLevelSpaceIndex(text: string): number {
    let depthAngle = 0;
    let depthBracket = 0;
    let lastSpace = -1;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '<') {
        depthAngle++;
      } else if (ch === '>') {
        depthAngle = Math.max(0, depthAngle - 1);
      } else if (ch === '[') {
        depthBracket++;
      } else if (ch === ']') {
        depthBracket = Math.max(0, depthBracket - 1);
      } else if (ch === ' ' && depthAngle === 0 && depthBracket === 0) {
        lastSpace = i;
      }
    }
    return lastSpace;
  }

  private static findEnclosingType(
    stripped: string,
    beforeIndex: number,
  ): { name: string | null; isInterface: boolean } {
    const regex = /\b(class|interface|enum|record)\s+(\w+)/g;
    let last: { kind: string; name: string; index: number } | null = null;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(stripped)) !== null) {
      if (m.index >= beforeIndex) {
        break;
      }
      last = { kind: m[1], name: m[2], index: m.index };
    }
    if (!last) {
      return { name: null, isInterface: false };
    }
    return { name: last.name, isInterface: last.kind === 'interface' };
  }

  private static findExistingJavaDoc(
    originalLines: string[],
    declStartLine: number,
  ): { startLine: number; endLine: number } | null {
    // Walk upward past any annotation lines directly above the declaration.
    let line = declStartLine - 1;
    while (line >= 0 && /^\s*@\w+/.test(originalLines[line])) {
      line--;
    }
    // Skip a single blank line between annotations/decl and the doc comment? Standard style has none, so don't skip blanks.
    if (line < 0) {
      return null;
    }
    const candidateEndLine = line;
    if (!/\*\/\s*$/.test(originalLines[candidateEndLine])) {
      return null;
    }
    // Walk upward to find the opening "/**".
    let startLine = candidateEndLine;
    while (startLine >= 0 && !/^\s*\/\*\*/.test(originalLines[startLine])) {
      startLine--;
    }
    if (startLine < 0 || !/^\s*\/\*\*/.test(originalLines[startLine])) {
      return null;
    }
    return { startLine, endLine: candidateEndLine };
  }
}
