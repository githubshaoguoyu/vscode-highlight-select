import * as vscode from 'vscode';
import { HighlightConfig, loadConfig } from './config';

/**
 * 在全文中查找 needle 的所有出现位置（大小写敏感由参数控制，位置为任意子串）。
 * 采用单次线性扫描（indexOf 循环推进），无需正则转义。
 */
function searchOccurrences(
  document: vscode.TextDocument,
  needle: string,
  caseSensitive: boolean,
): vscode.Range[] {
  const text = document.getText();
  const hay = caseSensitive ? text : text.toLowerCase();
  const key = caseSensitive ? needle : needle.toLowerCase();
  const len = needle.length;

  const ranges: vscode.Range[] = [];
  let from = 0;
  let idx: number;
  while ((idx = hay.indexOf(key, from)) !== -1) {
    ranges.push(new vscode.Range(document.positionAt(idx), document.positionAt(idx + len)));
    from = idx + len;
  }
  return ranges;
}

/**
 * 监听选区变化，高亮所有相同内容：编辑器内底色 + overview 标尺标记。
 * 超过 maxMatches 时按 overLimitBehavior 降级。
 */
export class SelectionHighlighter {
  private config: HighlightConfig = loadConfig();
  private fullType: vscode.TextEditorDecorationType | undefined;
  private rulerOnlyType: vscode.TextEditorDecorationType | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** 注册事件与命令；context.subscriptions 由 VSCode 在停用时统一释放。 */
  activate(context: vscode.ExtensionContext): void {
    this.recreateDecorations();

    context.subscriptions.push(
      vscode.window.onDidChangeTextEditorSelection((e) => this.schedule(e.textEditor)),
      vscode.window.onDidChangeActiveTextEditor((editor) => this.schedule(editor)),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('highlightSelect')) {
          this.config = loadConfig();
          this.recreateDecorations();
          for (const ed of vscode.window.visibleTextEditors) {
            this.update(ed);
          }
        }
      }),
      vscode.commands.registerCommand('highlightSelect.toggle', async () => {
        const cfg = vscode.workspace.getConfiguration('highlightSelect');
        const current = cfg.get<boolean>('enabled', true);
        await cfg.update('enabled', !current, vscode.ConfigurationTarget.Global);
      }),
    );

    // 启动时对已打开的编辑器立即应用一次。
    for (const ed of vscode.window.visibleTextEditors) {
      this.update(ed);
    }
  }

  /** 防抖调度：拖选过程中避免频繁重算。 */
  private schedule(editor: vscode.TextEditor | undefined): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (editor) {
        this.update(editor);
      }
    }, 80);
  }

  private update(editor: vscode.TextEditor): void {
    const full = this.fullType;
    const ruler = this.rulerOnlyType;
    if (!full || !ruler) {
      return;
    }

    const clear = () => {
      editor.setDecorations(full, []);
      editor.setDecorations(ruler, []);
    };

    if (!this.config.enabled) {
      clear();
      return;
    }

    const sel = editor.selections && editor.selections[0];
    if (!sel || sel.isEmpty) {
      clear();
      return;
    }

    const needle = editor.document.getText(sel);
    if (
      !needle ||
      needle.trim().length === 0 ||
      needle.length < this.config.minSelectionLength
    ) {
      clear();
      return;
    }

    const ranges = searchOccurrences(editor.document, needle, this.config.caseSensitive);
    const overLimit = this.config.maxMatches > 0 && ranges.length > this.config.maxMatches;

    let editorRanges: vscode.Range[] = [];
    let rulerRanges: vscode.Range[] = [];

    if (!overLimit) {
      // 正常：编辑器底色 + 标尺，全部显示。
      editorRanges = ranges;
    } else {
      switch (this.config.overLimitBehavior) {
        case 'rulerOnly':
          // 超限：编辑器不画底色，标尺仍标记全部位置。
          rulerRanges = ranges;
          break;
        case 'truncate':
          // 超限：截断到前 N 个，编辑器 + 标尺都只显示这些。
          editorRanges = ranges.slice(0, this.config.maxMatches);
          break;
        case 'none':
        default:
          // 超限：完全不显示。
          break;
      }
    }

    editor.setDecorations(full, editorRanges);
    editor.setDecorations(ruler, rulerRanges);
  }

  /** 按当前配置重建两个装饰类型（配置变化时调用）。 */
  private recreateDecorations(): void {
    this.fullType?.dispose();
    this.rulerOnlyType?.dispose();

    const editorBg: string | vscode.ThemeColor = this.config.editorColor
      ? this.config.editorColor
      : new vscode.ThemeColor('editor.selectionHighlightBackground');

    // 编辑器底色 + 标尺标记（正常情况使用）。
    this.fullType = vscode.window.createTextEditorDecorationType({
      backgroundColor: editorBg,
      overviewRulerColor: this.config.overviewRulerColor,
      overviewRulerLane: vscode.OverviewRulerLane.Full,
    });

    // 仅标尺标记（超限降级 rulerOnly 时使用，不在编辑器内画底色）。
    this.rulerOnlyType = vscode.window.createTextEditorDecorationType({
      overviewRulerColor: this.config.overviewRulerColor,
      overviewRulerLane: vscode.OverviewRulerLane.Full,
    });
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.fullType?.dispose();
    this.rulerOnlyType?.dispose();
  }
}
