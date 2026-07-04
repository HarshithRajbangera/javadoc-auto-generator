/**
 * Infers a human-readable description fragment from a Java type name,
 * used when generating `@return` text. Kept separate from
 * {@link JavadocGenerator} so new type-specific phrasing can be added
 * without touching the generator's control flow.
 */
export class JavaTypeUtils {
  private static readonly PRIMITIVE_WRAPPERS: Record<string, string> = {
    Integer: 'int',
    Long: 'long',
    Short: 'short',
    Byte: 'byte',
    Double: 'double',
    Float: 'float',
    Character: 'char',
    Boolean: 'boolean',
  };

  /** True when the return type is `void`. */
  static isVoid(type: string): boolean {
    return type.trim() === 'void';
  }

  /** Extracts the raw generic type name, e.g. "List<Employee>" -> "List". */
  static rawName(type: string): string {
    const trimmed = type.trim();
    const angleIndex = trimmed.indexOf('<');
    const base = angleIndex >= 0 ? trimmed.slice(0, angleIndex) : trimmed;
    return base.replace(/\[\]/g, '').trim();
  }

  /** Extracts generic type arguments, e.g. "Map<String, Integer>" -> ["String", "Integer"]. */
  static genericArguments(type: string): string[] {
    const trimmed = type.trim();
    const start = trimmed.indexOf('<');
    const end = trimmed.lastIndexOf('>');
    if (start === -1 || end === -1 || end <= start) {
      return [];
    }
    const inner = trimmed.slice(start + 1, end);
    const args: string[] = [];
    let depth = 0;
    let current = '';
    for (const ch of inner) {
      if (ch === '<') {
        depth++;
      }
      if (ch === '>') {
        depth--;
      }
      if (ch === ',' && depth === 0) {
        args.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim().length > 0) {
      args.push(current.trim());
    }
    return args;
  }

  static isArray(type: string): boolean {
    return /\[\]\s*$/.test(type.trim());
  }

  /** Builds the phrase that follows "@return " for a given return type and method name context. */
  static describeReturnType(type: string, isBooleanQuestionMethod: boolean): string {
    const trimmed = type.trim();
    const raw = this.rawName(trimmed);

    if (this.isArray(trimmed)) {
      const elementType = trimmed.replace(/\[\]\s*$/, '').trim();
      return `array of ${this.pluralize(this.friendlyTypeName(elementType))}`;
    }

    switch (raw) {
      case 'boolean':
      case 'Boolean':
        return isBooleanQuestionMethod ? 'true if the condition holds, false otherwise' : 'true if successful, false otherwise';
      case 'String':
        return 'the resulting string';
      case 'int':
      case 'Integer':
      case 'long':
      case 'Long':
      case 'short':
      case 'Short':
      case 'byte':
      case 'Byte':
        return 'the resulting numeric value';
      case 'double':
      case 'Double':
      case 'float':
      case 'Float':
        return 'the resulting numeric value';
      case 'char':
      case 'Character':
        return 'the resulting character';
      case 'List':
      case 'ArrayList':
      case 'LinkedList': {
        const args = this.genericArguments(trimmed);
        const element = args.length > 0 ? this.friendlyTypeName(args[0]) : 'items';
        return `list containing ${this.pluralize(element)}`;
      }
      case 'Set':
      case 'HashSet':
      case 'TreeSet': {
        const args = this.genericArguments(trimmed);
        const element = args.length > 0 ? this.friendlyTypeName(args[0]) : 'items';
        return `set containing ${this.pluralize(element)}`;
      }
      case 'Map':
      case 'HashMap':
      case 'TreeMap': {
        const args = this.genericArguments(trimmed);
        if (args.length === 2) {
          return `mapping of ${this.friendlyTypeName(args[0])} to ${this.friendlyTypeName(args[1])}`;
        }
        return 'mapping of keys to values';
      }
      case 'Optional': {
        const args = this.genericArguments(trimmed);
        const element = args.length > 0 ? this.friendlyTypeName(args[0]) : 'a value';
        return `optional containing ${element}, or an empty Optional if not present`;
      }
      case 'Collection':
      case 'Iterable': {
        const args = this.genericArguments(trimmed);
        const element = args.length > 0 ? this.friendlyTypeName(args[0]) : 'items';
        return `collection containing ${this.pluralize(element)}`;
      }
      default:
        return `the resulting ${this.friendlyTypeName(trimmed)}`;
    }
  }

  /** Converts a type name into a lowercase, space-separated friendly phrase, e.g. "EmployeeRecord" -> "employee record". */
  static friendlyTypeName(type: string): string {
    const raw = this.rawName(type);
    if (this.PRIMITIVE_WRAPPERS[raw]) {
      return this.PRIMITIVE_WRAPPERS[raw];
    }
    const spaced = raw
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
    return spaced.toLowerCase();
  }

  private static pluralize(word: string): string {
    if (word.endsWith('s')) {
      return word;
    }
    if (/[^aeiou]y$/.test(word)) {
      return `${word.slice(0, -1)}ies`;
    }
    return `${word}s`;
  }
}
