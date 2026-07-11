import * as vscode from 'vscode';

export type OverLimitBehavior = 'rulerOnly' | 'truncate' | 'none';

export interface HighlightConfig {
  /** 总开关。 */
  enabled: boolean;
  /** 单个选中最多高亮的匹配数；0 表示不限制。 */
  maxMatches: number;
  /** 超过 maxMatches 时的处理方式。 */
  overLimitBehavior: OverLimitBehavior;
  /** 编辑器内底色；空字符串表示取主题色 editor.selectionHighlightBackground。 */
  editorColor: string;
  /** overview 标尺标记色。 */
  overviewRulerColor: string;
  /** 是否区分大小写。 */
  caseSensitive: boolean;
  /** 触发高亮的最小选中字符数（>=1）。 */
  minSelectionLength: number;
}

/** 读取并归一化 highlightSelect.* 配置。 */
export function loadConfig(): HighlightConfig {
  const cfg = vscode.workspace.getConfiguration('highlightSelect');
  const rawMax = cfg.get<number>('maxMatches', 2000);

  return {
    enabled: cfg.get<boolean>('enabled', true),
    maxMatches: rawMax < 0 ? 0 : rawMax,
    overLimitBehavior: cfg.get<OverLimitBehavior>('overLimitBehavior', 'rulerOnly'),
    editorColor: cfg.get<string>('editorColor', '').trim(),
    overviewRulerColor: cfg.get<string>('overviewRulerColor', 'rgba(173, 214, 255, 0.2)'),
    caseSensitive: cfg.get<boolean>('caseSensitive', true),
    minSelectionLength: Math.max(1, cfg.get<number>('minSelectionLength', 1)),
  };
}
