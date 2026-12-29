import fs from 'node:fs/promises';
import path from 'node:path';
import type { LoadContext, Plugin } from '@docusaurus/types';
import {
  buildLegacyRedirectHtml,
  LEGACY_BLOG_REDIRECT_PREFIXES,
} from '../utils/legacyRedirects';

/**
 * デフォルトロケールのビルド出力先にのみ旧ディレクトリ用の静的リダイレクト HTML を生成する Docusaurus プラグイン
 * （static/ 配置と異なり、en / zh-Hans / zh-Hant / ko 等の多言語ディレクトリへ不要なファイルを複製しない）
 * @param context - Docusaurus から渡されるプラグイン読み込みコンテキスト
 * @returns postBuild フックを備えた Docusaurus プラグインオブジェクト
 */
export default function legacyBlogRedirectsPlugin(
  context: LoadContext,
): Plugin<unknown> {
  return {
    name: 'legacy-blog-redirects-plugin',
    /**
     * ビルド完了後にデフォルトロケールの出力ディレクトリへリダイレクト HTML を書き出すフック
     * @param props - ビルド出力先ディレクトリを含む postBuild 引数
     * @returns 書き込み完了を表す Promise
     */
    async postBuild({ outDir }): Promise<void> {
      // 多言語ビルド時には生成せず、ルート直下（デフォルトロケール）にのみ出力する
      if (context.i18n.currentLocale !== context.i18n.defaultLocale) {
        return;
      }

      const redirectHtml = buildLegacyRedirectHtml();
      await Promise.all(
        LEGACY_BLOG_REDIRECT_PREFIXES.map(async (prefix) => {
          const targetDir = path.join(outDir, prefix);
          await fs.mkdir(targetDir, { recursive: true });
          await fs.writeFile(path.join(targetDir, 'index.html'), redirectHtml, 'utf8');
        }),
      );
    },
  };
}
