import * as assert from 'assert';
import { JavaMethodParser } from '../parser/JavaMethodParser';
import { JavadocGenerator } from '../generator/JavadocGenerator';
import { JavaMemberKind } from '../model/JavaMember';

/** Convenience: parses `source` with the cursor on `cursorLine` and generates JavaDoc lines. */
function generateAt(source: string, cursorLine: number): string[] {
  const member = JavaMethodParser.parse(source, cursorLine);
  assert.ok(member, `expected a member to be found at line ${cursorLine}`);
  const generator = new JavadocGenerator();
  return generator.generate(member!);
}

describe('JavaMethodParser + JavadocGenerator', () => {
  it('generates JavaDoc for a simple method with two int params', () => {
    const source = [
      'public class Calculator {',
      '    public int addNumbers(int a, int b) {',
      '        return a + b;',
      '    }',
      '}',
    ].join('\n');
    const lines = generateAt(source, 1);
    assert.strictEqual(lines[0].trim(), '/**');
    assert.ok(lines.some((l) => l.includes('@param a')));
    assert.ok(lines.some((l) => l.includes('@param b')));
    assert.ok(lines.some((l) => l.includes('@return')));
    assert.strictEqual(lines[lines.length - 1].trim(), '*/');
  });

  it('detects method when cursor is inside the method body', () => {
    const source = [
      'public class Calculator {',
      '    public int addNumbers(int a, int b) {',
      '        int sum = a + b;',
      '        return sum;',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 2); // inside body
    assert.ok(member);
    assert.strictEqual(member!.name, 'addNumbers');
  });

  it('handles a void method', () => {
    const source = ['class X {', '    public void saveFile(String path) {', '    }', '}'].join('\n');
    const lines = generateAt(source, 1);
    assert.ok(!lines.some((l) => l.includes('@return')));
    assert.ok(lines.some((l) => l.toLowerCase().includes('saves')));
  });

  it('handles a boolean method starting with "is"', () => {
    const source = ['class X {', '    public boolean isEnabled() {', '        return true;', '    }', '}'].join(
      '\n',
    );
    const lines = generateAt(source, 1);
    assert.ok(lines.some((l) => l.includes('@return')));
    assert.ok(lines.some((l) => l.toLowerCase().includes('checks whether')));
  });

  it('handles List<T> return types', () => {
    const source = [
      'class X {',
      '    public List<Employee> findEmployees(String department) {',
      '        return null;',
      '    }',
      '}',
    ].join('\n');
    const lines = generateAt(source, 1);
    const returnLine = lines.find((l) => l.includes('@return'))!;
    assert.ok(returnLine.includes('list containing'));
  });

  it('handles Map<K,V> return types', () => {
    const source = [
      'class X {',
      '    public Map<String, Integer> loadConfiguration() {',
      '        return null;',
      '    }',
      '}',
    ].join('\n');
    const lines = generateAt(source, 1);
    const returnLine = lines.find((l) => l.includes('@return'))!;
    assert.ok(returnLine.includes('mapping of'));
  });

  it('handles array return types', () => {
    const source = ['class X {', '    public int[] getScores() {', '        return null;', '    }', '}'].join(
      '\n',
    );
    const lines = generateAt(source, 1);
    const returnLine = lines.find((l) => l.includes('@return'))!;
    assert.ok(returnLine.includes('array of'));
  });

  it('handles generic methods with type parameters', () => {
    const source = [
      'class X {',
      '    public <T extends Comparable<T>> T max(T a, T b) {',
      '        return null;',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.strictEqual(member!.name, 'max');
    assert.strictEqual(member!.returnType, 'T');
    assert.strictEqual(member!.parameters.length, 2);
  });

  it('handles constructors', () => {
    const source = [
      'public class Employee {',
      '    private String name;',
      '    public Employee(String name) {',
      '        this.name = name;',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 2);
    assert.ok(member);
    assert.strictEqual(member!.kind, JavaMemberKind.Constructor);
    assert.strictEqual(member!.name, 'Employee');
    const generator = new JavadocGenerator();
    const lines = generator.generate(member!);
    assert.ok(lines.some((l) => l.toLowerCase().includes('constructs')));
    assert.ok(!lines.some((l) => l.includes('@return')));
  });

  it('handles interface methods (no body)', () => {
    const source = [
      'public interface Repository {',
      '    Employee findById(String id);',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.strictEqual(member!.kind, JavaMemberKind.InterfaceMethod);
    assert.strictEqual(member!.name, 'findById');
  });

  it('handles abstract methods', () => {
    const source = [
      'public abstract class Shape {',
      '    public abstract double calculateArea();',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.strictEqual(member!.kind, JavaMemberKind.AbstractMethod);
    assert.ok(member!.isAbstract);
  });

  it('handles overloaded methods independently', () => {
    const source = [
      'class X {',
      '    public void process(String s) {}',
      '',
      '    public void process(int i) {}',
      '}',
    ].join('\n');
    const first = JavaMethodParser.parse(source, 1);
    const second = JavaMethodParser.parse(source, 3);
    assert.ok(first && second);
    assert.strictEqual(first!.parameters[0].type, 'String');
    assert.strictEqual(second!.parameters[0].type, 'int');
  });

  it('handles nested classes', () => {
    const source = [
      'public class Outer {',
      '    public static class Inner {',
      '        public int getValue() {',
      '            return 1;',
      '        }',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 2);
    assert.ok(member);
    assert.strictEqual(member!.name, 'getValue');
    assert.strictEqual(member!.enclosingTypeName, 'Inner');
  });

  it('handles methods with throws clauses', () => {
    const source = [
      'class X {',
      '    public void loadFile(String path) throws IOException, FileNotFoundException {',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.deepStrictEqual(member!.throwsTypes, ['IOException', 'FileNotFoundException']);
    const generator = new JavadocGenerator();
    const lines = generator.generate(member!);
    assert.ok(lines.some((l) => l.includes('@throws IOException')));
    assert.ok(lines.some((l) => l.includes('@throws FileNotFoundException')));
  });

  it('never duplicates an existing JavaDoc', () => {
    const source = [
      'class X {',
      '    /**',
      '     * Existing doc.',
      '     */',
      '    public void saveFile(String path) {',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 4);
    assert.ok(member);
    assert.strictEqual(member!.existingJavaDocStartLine, 1);
    assert.strictEqual(member!.existingJavaDocEndLine, 3);
  });

  it('detects records', () => {
    const source = 'public record Point(int x, int y) {}';
    const member = JavaMethodParser.parse(source, 0);
    assert.ok(member);
    assert.strictEqual(member!.name, 'Point');
    assert.strictEqual(member!.kind, JavaMemberKind.Constructor);
  });

  it('detects enum bodies with methods', () => {
    const source = [
      'public enum Status {',
      '    ACTIVE, INACTIVE;',
      '',
      '    public boolean isActive() {',
      '        return this == ACTIVE;',
      '    }',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 3);
    assert.ok(member);
    assert.strictEqual(member!.name, 'isActive');
  });

  it('handles varargs parameters', () => {
    const source = ['class X {', '    public void log(String... messages) {', '    }', '}'].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.strictEqual(member!.parameters[0].isVarargs, true);
    assert.strictEqual(member!.parameters[0].type, 'String[]');
  });

  it('does not treat a method call as a declaration', () => {
    const source = [
      'class X {',
      '    public void run() {',
      '        System.out.println("hello");',
      '        helper();',
      '    }',
      '',
      '    private void helper() {}',
      '}',
    ].join('\n');
    const member = JavaMethodParser.parse(source, 3); // cursor on helper() call line
    assert.ok(member);
    assert.strictEqual(member!.name, 'run');
  });

  it('parameter description inference works for common names', () => {
    const source = [
      'class X {',
      '    public void updateCustomer(String id, Customer customer, Map<String,String> config) {',
      '    }',
      '}',
    ].join('\n');
    const lines = generateAt(source, 1);
    const idLine = lines.find((l) => l.includes('@param id'))!;
    assert.ok(idLine.includes('unique identifier'));
    const customerLine = lines.find((l) => l.includes('@param customer'))!;
    assert.ok(customerLine.includes('customer object'));
  });

  it('preserves indentation of the method', () => {
    const source = ['class X {', '  public void save() {', '  }', '}'].join('\n');
    const member = JavaMethodParser.parse(source, 1);
    assert.ok(member);
    assert.strictEqual(member!.indentation, '  ');
    const generator = new JavadocGenerator();
    const lines = generator.generate(member!);
    assert.ok(lines[0].startsWith('  /**'));
  });
});
