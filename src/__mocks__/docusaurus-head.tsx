import React, { type ReactNode } from 'react';

interface HeadMockProps {
  children?: ReactNode;
}

/**
 * テスト用の @docusaurus/Head モックコンポーネント
 * @param props - 子要素を含むプロパティ
 * @returns 子要素をラップしたテスト用コンテナ要素
 */
export default function HeadMock({ children }: HeadMockProps): ReactNode {
  return <div data-testid="docusaurus-head">{children}</div>;
}
