import { JavaMember, JavaMemberKind, JavaParameter } from '../model/JavaMember';
import { StringUtils } from '../utilities/StringUtils';
import { DescriptionDictionary } from './DescriptionDictionary';
import { JavaTypeUtils } from './JavaTypeUtils';

/** Options that influence how JavaDoc is rendered, sourced from user settings. */
export interface JavadocGeneratorOptions {
  includeAuthorTag: boolean;
  includeSinceTag: boolean;
  wrapLength: number;
}

const DEFAULT_OPTIONS: JavadocGeneratorOptions = {
  includeAuthorTag: false,
  includeSinceTag: false,
  wrapLength: 100,
};

/**
 * Turns a structurally-parsed {@link JavaMember} into a complete, correctly
 * indented JavaDoc comment block. This class only produces text — it has no
 * knowledge of the editor or the source document layout beyond the
 * indentation string already captured on the member.
 */
export class JavadocGenerator {
  private readonly options: JavadocGeneratorOptions;

  constructor(options: Partial<JavadocGeneratorOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /** Renders the full JavaDoc block (including indentation) as an array of lines, ready to insert above the signature. */
  generate(member: JavaMember): string[] {
    const indent = member.indentation;
    const lines: string[] = [];
    const bodyLines: string[] = [];

    bodyLines.push(...this.buildDescriptionLines(member));

    const hasParams = member.parameters.length > 0;
    const hasReturn =
      member.kind !== JavaMemberKind.Constructor && !JavaTypeUtils.isVoid(member.returnType || 'void');
    const hasThrows = member.throwsTypes.length > 0;

    if (hasParams || hasReturn || hasThrows || this.options.includeAuthorTag || this.options.includeSinceTag) {
      bodyLines.push('');
    }

    for (const param of member.parameters) {
      const description = this.describeParameter(param);
      const tagPrefix = `@param ${param.name} `;
      const wrapped = StringUtils.wrapText(description, Math.max(20, this.options.wrapLength - tagPrefix.length));
      wrapped.forEach((textLine, idx) => {
        bodyLines.push(idx === 0 ? `${tagPrefix}${textLine}` : `    ${textLine}`);
      });
    }

    if (hasReturn) {
      const description = this.describeReturn(member);
      const tagPrefix = '@return ';
      const wrapped = StringUtils.wrapText(description, Math.max(20, this.options.wrapLength - tagPrefix.length));
      wrapped.forEach((textLine, idx) => {
        bodyLines.push(idx === 0 ? `${tagPrefix}${textLine}` : `        ${textLine}`);
      });
    }

    for (const exceptionType of member.throwsTypes) {
      bodyLines.push(`@throws ${exceptionType} ${this.describeException(exceptionType)}`);
    }

    if (this.options.includeAuthorTag) {
      bodyLines.push('@author ');
    }
    if (this.options.includeSinceTag) {
      bodyLines.push('@since ');
    }

    lines.push(`${indent}/**`);
    for (const bodyLine of bodyLines) {
      lines.push(bodyLine.length > 0 ? `${indent} * ${bodyLine}` : `${indent} *`);
    }
    lines.push(`${indent} */`);
    return lines;
  }

  // ---------------------------------------------------------------------
  // Description generation
  // ---------------------------------------------------------------------

  private buildDescriptionLines(member: JavaMember): string[] {
    const summary = this.buildSummary(member);
    return StringUtils.wrapText(summary, this.options.wrapLength);
  }

  private buildSummary(member: JavaMember): string {
    if (member.kind === JavaMemberKind.Constructor) {
      const typeName = member.enclosingTypeName ?? member.name;
      const paramClause = member.parameters.length > 0 ? ' with the specified parameters' : '';
      return StringUtils.ensureSentenceEnding(
        `Constructs a new ${JavaTypeUtils.friendlyTypeName(typeName)} instance${paramClause}`,
      );
    }

    const words = StringUtils.splitCamelCase(member.name);
    if (words.length === 0) {
      return StringUtils.ensureSentenceEnding(`Performs the ${member.name} operation`);
    }

    const prefix = words[0];
    const phrase = DescriptionDictionary.VERB_PHRASES[prefix];

    if (phrase) {
      const remainder = words.slice(1);
      const subject = this.describeSubject(remainder, member);
      if (prefix === 'is' || prefix === 'has' || prefix === 'can' || prefix === 'should') {
        return StringUtils.ensureSentenceEnding(`${phrase} ${subject}`);
      }
      if (prefix === 'get') {
        return StringUtils.ensureSentenceEnding(`${phrase} ${subject}`);
      }
      if (prefix === 'set') {
        return StringUtils.ensureSentenceEnding(`${phrase} ${subject}`);
      }
      if (prefix === 'create') {
        return StringUtils.ensureSentenceEnding(`${phrase} ${subject}`.trim());
      }
      return StringUtils.ensureSentenceEnding(`${phrase} ${subject}`.trim());
    }

    // No recognized verb prefix: fall back to a generic action phrase built from the full name.
    const phraseFromName = StringUtils.wordsToPhrase(words);
    return StringUtils.ensureSentenceEnding(StringUtils.capitalizeFirst(`${phraseFromName}s`.replace(/ss$/, 's')));
  }

  /** Builds the "subject" portion of a summary, e.g. for "getEmployeeName" -> "the employee name". */
  private describeSubject(remainderWords: string[], member: JavaMember): string {
    if (remainderWords.length === 0) {
      // e.g. bare "get()", "save()" — fall back to describing via return/enclosing type.
      if (member.enclosingTypeName) {
        return `the ${JavaTypeUtils.friendlyTypeName(member.enclosingTypeName)}`;
      }
      return 'the value';
    }
    const phrase = StringUtils.wordsToPhrase(remainderWords);
    // Avoid doubling "the the ..." and keep natural phrasing for boolean-style prefixes.
    return `the ${phrase}`;
  }

  private describeParameter(param: JavaParameter): string {
    const words = StringUtils.splitCamelCase(param.name);
    const dictionaryHit = DescriptionDictionary.describeParameter(words);
    if (dictionaryHit) {
      return dictionaryHit;
    }
    if (param.isVarargs) {
      return `one or more ${StringUtils.wordsToPhrase(words)} values`;
    }
    if (JavaTypeUtils.rawName(param.type) === 'boolean' || JavaTypeUtils.rawName(param.type) === 'Boolean') {
      return `flag indicating whether ${StringUtils.wordsToPhrase(words)}`;
    }
    if (words.length === 1 && words[0].length <= 2) {
      // Short, non-dictionary names like "a", "b", "id"-lookalikes read oddly
      // as a bare repeat of the parameter name (e.g. "@param a a").
      return `the ${words[0]} parameter`;
    }
    return StringUtils.wordsToPhrase(words);
  }

  private describeReturn(member: JavaMember): string {
    const words = StringUtils.splitCamelCase(member.name);
    const isBooleanQuestion = ['is', 'has', 'can', 'should'].includes(words[0]) &&
      (JavaTypeUtils.rawName(member.returnType) === 'boolean' ||
        JavaTypeUtils.rawName(member.returnType) === 'Boolean');
    return JavaTypeUtils.describeReturnType(member.returnType, isBooleanQuestion);
  }

  private describeException(exceptionType: string): string {
    const friendly = JavaTypeUtils.friendlyTypeName(exceptionType);
    const article = /^[aeiou]/.test(friendly) ? 'an' : 'a';
    return `if ${article} ${friendly} occurs`;
  }
}
