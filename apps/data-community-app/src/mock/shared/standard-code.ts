/**
 * 标准编号归一化
 * 仓库里同时存在 STD_001（FieldLinkStore）与 STD-001（StandardStore）两种写法，
 * 统一转换为 STD-001 大写形式后再比较/展示。
 */
export function normalizeStandardCode (code: string): string {
  return String(code || '').replace(/_/g, '-').trim().toUpperCase()
}
