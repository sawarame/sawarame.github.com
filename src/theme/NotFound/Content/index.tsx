import React, { useEffect, type ReactNode } from 'react';
import Head from '@docusaurus/Head';
import { useLocation } from '@docusaurus/router';
import NotFoundContent from '@theme-original/NotFound/Content';
import type NotFoundContentType from '@theme/NotFound/Content';
import type { WrapperProps } from '@docusaurus/types';
import {
  getLegacyRedirectTarget,
  LEGACY_REDIRECT_INLINE_SCRIPT,
  PRODUCTION_BLOG_URL,
} from '@site/src/utils/legacyRedirects';

type Props = WrapperProps<typeof NotFoundContentType>;

/**
 * ルーターのパスおよびブラウザの現在パスから旧ディレクトリ用のリダイレクト先を判定する関数
 * @param routerPathname - Docusaurus ルーターが保持する現在のパス名
 * @returns リダイレクト対象の場合は遷移先 URL、対象外の場合は null
 */
export function resolveNotFoundRedirectTarget(routerPathname: string): string | null {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : undefined;
  const targetFromRouter = getLegacyRedirectTarget(routerPathname, hostname);
  if (targetFromRouter) {
    return targetFromRouter;
  }

  // 静的 404.html として読み込まれた直後はルーターが /404.html を指すことがあるため実際のパスも確認する
  if (
    typeof window !== 'undefined' &&
    (routerPathname === '/404.html' || routerPathname === '/404')
  ) {
    return getLegacyRedirectTarget(window.location.pathname, hostname);
  }

  return null;
}

/**
 * Docusaurus の NotFound/Content コンポーネントをラップし、旧ディレクトリ配下へのアクセスをブログへ誘導するコンポーネント
 * （docs.routeBasePath: '/' 環境の DocRoot 経由 404 および通常の NotFound ページの双方に適用される）
 * @param props - 元の NotFound/Content コンポーネントへ引き渡すプロパティ
 * @returns リダイレクト案内または通常の 404 コンテンツ要素
 */
export default function NotFoundContentWrapper(props: Props): ReactNode {
  const location = useLocation();
  const redirectTarget = resolveNotFoundRedirectTarget(location.pathname);

  useEffect(() => {
    if (redirectTarget && typeof window !== 'undefined') {
      // ブラウザ履歴に旧 URL を残さずに遷移させる
      window.location.replace(redirectTarget);
    }
  }, [redirectTarget]);

  return (
    <>
      <Head>
        <script>{LEGACY_REDIRECT_INLINE_SCRIPT}</script>
      </Head>
      {redirectTarget ? (
        <main className="container margin-vert--xl">
          <div className="row">
            <div className="col col--6 col--offset-3">
              <p>ブログへ移動しています…</p>
              <p>
                自動で移動しない場合は{' '}
                <a href={redirectTarget}>{PRODUCTION_BLOG_URL}</a> を開いてください。
              </p>
            </div>
          </div>
        </main>
      ) : (
        <NotFoundContent {...props} />
      )}
    </>
  );
}
