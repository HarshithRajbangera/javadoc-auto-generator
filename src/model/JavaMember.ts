/**
 * Shared data model describing a parsed Java "member" — a method,
 * constructor, or compact record component list — that JavaDoc can be
 * generated for.
 *
 * Keeping this model separate from both the parser and the generator
 * follows the Single Responsibility Principle: the parser only knows how
 * to produce a JavaMember, and the generator only knows how to turn a
 * JavaMember into JavaDoc text. Neither needs to know about the other's
 * internals.
 */

/** A single formal parameter of a method or constructor. */
export interface JavaParameter {
  /** The declared type as written in source, e.g. "List<String>", "int[]", "Map<K, V>". */
  type: string;
  /** The parameter's identifier name, e.g. "userId". */
  name: string;
  /** True when declared as a varargs parameter, e.g. "String... args". */
  isVarargs: boolean;
}

/** The kind of member that was parsed, since JavaDoc phrasing differs by kind. */
export enum JavaMemberKind {
  Method = 'method',
  Constructor = 'constructor',
  AbstractMethod = 'abstractMethod',
  InterfaceMethod = 'interfaceMethod',
  AnnotationElement = 'annotationElement',
}

/** Complete structural description of a parsed Java method-like member. */
export interface JavaMember {
  kind: JavaMemberKind;
  /** Access modifier: "public", "protected", "private", or "" for package-private. */
  accessModifier: string;
  isStatic: boolean;
  isFinal: boolean;
  isAbstract: boolean;
  isSynchronized: boolean;
  isDefault: boolean;
  /** Generic type parameters declared on the method itself, e.g. ["T", "E extends Comparable<E>"]. */
  typeParameters: string[];
  /** Declared return type, e.g. "void", "int", "List<Employee>". Empty string for constructors. */
  returnType: string;
  /** Simple method or constructor name. */
  name: string;
  parameters: JavaParameter[];
  /** Checked/unchecked exception types listed in a "throws" clause. */
  throwsTypes: string[];
  /** Annotations found directly above the signature, e.g. ["@Override", "@Deprecated"]. */
  annotations: string[];
  /** The name of the innermost enclosing type (class/interface/enum/record), if determined. */
  enclosingTypeName: string | null;
  /** Whether the enclosing type is an interface (affects default description phrasing). */
  enclosingTypeIsInterface: boolean;
  /** Leading whitespace of the signature's first line, used to align the generated JavaDoc block. */
  indentation: string;
  /** Zero-based line number in the document where the signature begins. */
  signatureStartLine: number;
  /** Zero-based line number in the document where an existing JavaDoc (if any) begins. -1 if none. */
  existingJavaDocStartLine: number;
  /** Zero-based line number where an existing JavaDoc ends (inclusive). -1 if none. */
  existingJavaDocEndLine: number;
}
