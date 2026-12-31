import React, { type AnchorHTMLAttributes, type ReactNode } from 'react';

interface LinkMockProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to?: string;
  children?: ReactNode;
}

/**
 * テスト用の @docusaurus/Link モックコンポーネント
 * @param props - リンク先と子要素を含むプロパティ
 * @returns テスト用のアンカー要素
 */
export default function LinkMock({ to, href, children, ...rest }: LinkMockProps): ReactNode {
  return (
    <a href={to ?? href} {...rest}>
      {children}
    </a>
  );
}
