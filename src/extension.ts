import * as vscode from 'vscode';
import { SelectionHighlighter } from './highlighter';

let highlighter: SelectionHighlighter | undefined;

export function activate(context: vscode.ExtensionContext): void {
  highlighter = new SelectionHighlighter();
  highlighter.activate(context);
}

export function deactivate(): void {
  highlighter?.dispose();
  highlighter = undefined;
}
