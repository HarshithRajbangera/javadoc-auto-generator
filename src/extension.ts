import * as vscode from 'vscode';
import { JavaMethodParser } from './parser/JavaMethodParser';
import { JavadocGenerator } from './generator/JavadocGenerator';
import { JavaMember } from './model/JavaMember';

/**
 * Called once when the extension is activated (on opening a .java file).
 * Registers both commands and wires them to the shared implementation.
 */
export function activate(context: vscode.ExtensionContext): void {
  const generateCommand = vscode.commands.registerCommand('javadocAutoGenerator.generate', () =>
    generateForCursor(),
  );
  const generateForFileCommand = vscode.commands.registerCommand(
    'javadocAutoGenerator.generateForFile',
    () => generateForEntireFile(),
  );

  context.subscriptions.push(generateCommand, generateForFileCommand);
}

export function deactivate(): void {
  // No resources to release: the extension holds no timers, watchers, or connections.
}

/** Reads the current user configuration into generator options. */
function readGeneratorOptions() {
  const config = vscode.workspace.getConfiguration('javadocAutoGenerator');
  return {
    includeAuthorTag: config.get<boolean>('authorTag', false),
    includeSinceTag: config.get<boolean>('sinceTag', false),
    wrapLength: config.get<number>('wrapLength', 100),
    overwriteExisting: config.get<boolean>('overwriteExisting', false),
  };
}

/** Handles the "generate JavaDoc for the method at/near the cursor" command. */
async function generateForCursor(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage('JavaDoc Auto Generator: open a Java file first.');
    return;
  }
  if (editor.document.languageId !== 'java') {
    vscode.window.showWarningMessage('JavaDoc Auto Generator: the active file is not a Java file.');
    return;
  }

  const document = editor.document;
  const cursorLine = editor.selection.active.line;
  const options = readGeneratorOptions();

  const member = JavaMethodParser.parse(document.getText(), cursorLine);
  if (!member) {
    vscode.window.showInformationMessage(
      'JavaDoc Auto Generator: no Java method, constructor, or interface member was found at or below the cursor.',
    );
    return;
  }

  const applied = await applyJavadoc(editor, member, options);
  if (!applied) {
    vscode.window.showInformationMessage(
      'JavaDoc Auto Generator: this member already has a JavaDoc comment. Enable "overwriteExisting" in settings to replace it.',
    );
  }
}

/** Handles the "generate JavaDoc for every method in the file" command. */
async function generateForEntireFile(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showWarningMessage('JavaDoc Auto Generator: open a Java file first.');
    return;
  }
  if (editor.document.languageId !== 'java') {
    vscode.window.showWarningMessage('JavaDoc Auto Generator: the active file is not a Java file.');
    return;
  }

  const document = editor.document;
  const options = readGeneratorOptions();
  const generator = new JavadocGenerator(options);

  let insertedCount = 0;
  let skippedCount = 0;

  // Re-parse after every insertion because line numbers shift as JavaDoc
  // blocks are added above earlier members. We scan top-to-bottom and
  // repeatedly find "the next member starting at or after line N" until
  // no more are found, applying edits one at a time through the editor so
  // subsequent parses see updated line numbers.
  let searchFromLine = 0;
  const maxIterations = 5000; // safety bound against pathological input
  let iterations = 0;

  while (iterations < maxIterations) {
    iterations++;
    const text = document.getText();
    const member = findNextMember(text, searchFromLine);
    if (!member) {
      break;
    }

    if (member.existingJavaDocStartLine >= 0 && !options.overwriteExisting) {
      skippedCount++;
      searchFromLine = member.signatureStartLine + 1;
      continue;
    }

    const applied = await applyJavadoc(editor, member, options, generator);
    if (applied) {
      insertedCount++;
    } else {
      skippedCount++;
    }
    searchFromLine = member.signatureStartLine + 1;
  }

  vscode.window.showInformationMessage(
    `JavaDoc Auto Generator: generated ${insertedCount} JavaDoc comment(s), skipped ${skippedCount} existing.`,
  );
}

/** Finds the next member whose signature starts at or after `fromLine`, scanning the whole document. */
function findNextMember(documentText: string, fromLine: number): JavaMember | null {
  const totalLines = documentText.split('\n').length;
  for (let line = fromLine; line < totalLines; line++) {
    const member = JavaMethodParser.parse(documentText, line);
    if (member && member.signatureStartLine >= fromLine) {
      return member;
    }
  }
  return null;
}

/**
 * Inserts (or replaces) the JavaDoc comment for a single parsed member.
 * Returns false without editing when a JavaDoc already exists and
 * overwriting is disabled.
 */
async function applyJavadoc(
  editor: vscode.TextEditor,
  member: JavaMember,
  options: ReturnType<typeof readGeneratorOptions>,
  sharedGenerator?: JavadocGenerator,
): Promise<boolean> {
  if (member.existingJavaDocStartLine >= 0 && !options.overwriteExisting) {
    return false;
  }

  const generator = sharedGenerator ?? new JavadocGenerator(options);
  const javadocLines = generator.generate(member);
  const javadocText = `${javadocLines.join('\n')}\n`;

  const success = await editor.edit((editBuilder) => {
    if (member.existingJavaDocStartLine >= 0) {
      const start = new vscode.Position(member.existingJavaDocStartLine, 0);
      const end = new vscode.Position(member.existingJavaDocEndLine + 1, 0);
      editBuilder.replace(new vscode.Range(start, end), javadocText);
    } else {
      const insertPosition = new vscode.Position(member.signatureStartLine, 0);
      editBuilder.insert(insertPosition, javadocText);
    }
  });

  return success;
}
