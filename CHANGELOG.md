# Change Log

All notable changes to the **JavaDoc Auto Generator** extension are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-07-01

### Added

- Initial release.
- `JavaDoc Auto Generator: Generate JavaDoc for Method` command (default keybinding `Ctrl+Alt+J` /
  `Cmd+Alt+J`), generating JavaDoc for the method, constructor, or interface/abstract method at or
  below the cursor, including when the cursor is anywhere inside the method body.
- `JavaDoc Auto Generator: Generate JavaDoc for All Methods in File` command to batch-generate
  JavaDoc for every eligible member in the active file.
- Fully offline, dependency-free static analysis parser — no network access, no external services.
- Support for:
  - Regular instance and static methods
  - Constructors
  - `void`, `boolean`, primitive, `String`, array, and object return types
  - Generic types (`List<T>`, `Map<K, V>`, `Optional<T>`, wildcards, bounded type parameters)
  - Generic methods (`<T> T identity(T value)`)
  - `throws` clauses with multiple exception types
  - Varargs parameters
  - Interfaces and abstract methods (semicolon-terminated signatures)
  - Nested and inner classes
  - Overloaded methods (each overload documented independently and correctly)
  - Records (canonical constructor headers)
  - Enums with methods
  - Annotated methods (`@Override`, `@Deprecated`, custom annotations preserved above the inserted
    JavaDoc)
- Intelligent method-name-based summary generation (`getName` → "Returns the name.",
  `calculateSalary` → "Calculates the salary.", etc.)
- Parameter description inference from common naming conventions (`id`, `count`, `path`, `list`,
  `map`, `user`, `config`, and more)
- Return-type-aware `@return` phrasing for booleans, collections, maps, optionals, arrays, and
  primitives
- Duplicate-prevention: existing JavaDoc comments are detected and left untouched unless
  `javadocAutoGenerator.overwriteExisting` is enabled
- Indentation-preserving insertion directly above the method signature
- Configurable settings: `authorTag`, `sinceTag`, `overwriteExisting`, `wrapLength`

## [Unreleased]

### Planned

- Class-level and field-level JavaDoc generation
- Quick Fix / lightbulb integration for missing JavaDoc diagnostics
- User-configurable custom phrase dictionaries
