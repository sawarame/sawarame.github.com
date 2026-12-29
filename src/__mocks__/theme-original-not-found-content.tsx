import React, { type ReactNode } from 'react';

/**
 * テスト用の @theme-original/NotFound/Content モックコンポーネント
 * @returns 既存の 404 コンテンツを表すテスト用要素
 */
export default function OriginalNotFoundContentMock(): ReactNode {
  return <div data-testid="original-not-found">ページが見つかりません</div>;
}
