/**
 * テスト用の @docusaurus/useBaseUrl モック関数
 * @param url - 変換対象のパス文字列
 * @returns 受け取ったパスをそのまま返す
 */
export default function useBaseUrlMock(url: string): string {
  return url;
}
