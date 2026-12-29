/** 旧サイトからブログへリダイレクトする対象のルート直下ディレクトリ名一覧 */
export const LEGACY_BLOG_REDIRECT_PREFIXES = ['mysql', 'php', 'system'] as const;

/**
 * 旧ディレクトリ配下パスをセグメント境界で判定する正規表現
 * （/mysql-test や /systems のような前方一致のみの別パスを除外する）
 */
export const LEGACY_BLOG_REDIRECT_PATTERN = /^\/(mysql|php|system)(\/|$)/i;

/** 本番環境のホスト名 */
export const PRODUCTION_HOSTNAME = 'sawara.me';

/** 本番環境のブログ正規 URL（trailingSlash: false に合わせた末尾スラッシュなし） */
export const PRODUCTION_BLOG_URL = 'https://sawara.me/blog';

/** ローカル検証環境等で使用するブログの相対パス */
export const RELATIVE_BLOG_PATH = '/blog';

/**
 * 404.html の head 内に埋め込む早期リダイレクト用のインラインスクリプト
 * React ハイドレーションや 404 画面の描画を待たずに即時リダイレクトを実行する
 */
export const LEGACY_REDIRECT_INLINE_SCRIPT = `(function(){try{if(/^\\/(mysql|php|system)(\\/|$)/i.test(window.location.pathname)){var target=window.location.hostname==='${PRODUCTION_HOSTNAME}'?'${PRODUCTION_BLOG_URL}':'${RELATIVE_BLOG_PATH}';window.location.replace(target);}}catch(e){}})();`;

/**
 * ルート直下の旧ディレクトリ（/mysql/, /php/, /system/）用に生成する静的リダイレクト HTML を構築する関数
 * @returns canonical・meta refresh・即時リダイレクトスクリプト・手動リンクを含む HTML 文字列
 */
export function buildLegacyRedirectHtml(): string {
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ブログへ移動しています | sawara.me</title>
    <link rel="canonical" href="${PRODUCTION_BLOG_URL}" />
    <meta http-equiv="refresh" content="0; url=${PRODUCTION_BLOG_URL}" />
    <script>
      (function () {
        var target =
          window.location.hostname === '${PRODUCTION_HOSTNAME}'
            ? '${PRODUCTION_BLOG_URL}'
            : '${RELATIVE_BLOG_PATH}';
        window.location.replace(target);
      })();
    </script>
  </head>
  <body>
    <main>
      <p>ブログへ移動しています…</p>
      <p>
        自動で移動しない場合は
        <a href="${PRODUCTION_BLOG_URL}">${PRODUCTION_BLOG_URL}</a>
        を開いてください。
      </p>
    </main>
  </body>
</html>
`;
}

/**
 * 入力されたパス文字列からクエリパラメータとハッシュを除去して正規化する関数
 * @param pathname - 正規化対象のパス文字列
 * @returns 先頭スラッシュ付き・クエリおよびハッシュ除去済みのパス文字列
 */
export function normalizePathname(pathname: string): string {
  // クエリパラメータとハッシュを取り除いてパス部分のみを抽出する
  const withoutHash = pathname.split('#')[0] ?? '';
  const pathOnly = withoutHash.split('?')[0] ?? '';
  if (!pathOnly) {
    return '/';
  }
  return pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
}

/**
 * 指定されたパスが旧ディレクトリ（/mysql, /php, /system）配下のリダイレクト対象かを判定する関数
 * @param pathname - 判定対象の URL パス（クエリやハッシュが含まれていても可）
 * @returns リダイレクト対象の場合は true、対象外の場合は false
 */
export function isLegacyBlogRedirectPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return LEGACY_BLOG_REDIRECT_PATTERN.test(normalized);
}

/**
 * 現在のホスト名に応じたブログのリダイレクト先 URL を解決する関数
 * @param hostname - 現在のページホスト名（未指定時は相対パスを返す）
 * @returns 本番ホスト名の場合は絶対 URL、それ以外は相対パス `/blog`
 */
export function resolveBlogRedirectUrl(hostname?: string): string {
  if (hostname === PRODUCTION_HOSTNAME) {
    return PRODUCTION_BLOG_URL;
  }
  return RELATIVE_BLOG_PATH;
}

/**
 * 指定されたパスに対するリダイレクト先 URL を返す関数
 * @param pathname - 判定対象の URL パス
 * @param hostname - 現在のページホスト名（任意）
 * @returns リダイレクト対象の場合は遷移先 URL、対象外の場合は null
 */
export function getLegacyRedirectTarget(
  pathname: string,
  hostname?: string,
): string | null {
  if (!isLegacyBlogRedirectPath(pathname)) {
    return null;
  }
  return resolveBlogRedirectUrl(hostname);
}
