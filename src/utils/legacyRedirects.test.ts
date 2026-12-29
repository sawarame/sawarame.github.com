import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { LoadContext } from '@docusaurus/types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import legacyBlogRedirectsPlugin from '../plugins/legacyBlogRedirectsPlugin';
import {
  buildLegacyRedirectHtml,
  getLegacyRedirectTarget,
  isLegacyBlogRedirectPath,
  LEGACY_BLOG_REDIRECT_PREFIXES,
  LEGACY_REDIRECT_INLINE_SCRIPT,
  normalizePathname,
  PRODUCTION_BLOG_URL,
  PRODUCTION_HOSTNAME,
  RELATIVE_BLOG_PATH,
  resolveBlogRedirectUrl,
} from './legacyRedirects';

/**
 * テスト用に window.location を差し替えて早期リダイレクトスクリプトを実行するヘルパー
 * @param pathname - テスト対象のパス名
 * @param hostname - テスト対象のホスト名
 * @returns replace モック関数
 */
function runInlineRedirectScript(
  pathname: string,
  hostname: string,
): ReturnType<typeof vi.fn> {
  const replaceMock = vi.fn();
  const mockWindow = {
    location: {
      pathname,
      hostname,
      replace: replaceMock,
    },
  };
  // 実際の 404.html に埋め込むスクリプト文字列をモック window コンテキストで実行する
  const executor = new Function('window', LEGACY_REDIRECT_INLINE_SCRIPT);
  executor(mockWindow);
  return replaceMock;
}

describe('legacyRedirects ユーティリティおよび静的リダイレクト生成プラグイン', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizePathname がクエリ・ハッシュ除去および先頭スラッシュ補完を行うこと', () => {
    expect(normalizePathname('/mysql/article?id=1#top')).toBe('/mysql/article');
    expect(normalizePathname('php/2020/bar?x=1')).toBe('/php/2020/bar');
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname('?only-query=1')).toBe('/');
  });

  it.each([
    '/mysql',
    '/mysql/',
    '/mysql/foo',
    '/mysql/2020/01/post.html',
    '/mysql/article?id=1#top',
    '/MYSQL/UpperCase',
    '/php',
    '/php/',
    '/php/2020/bar?q=1#hash',
    '/PHP/Tips',
    '/system',
    '/system/',
    '/system/a/b/c',
    '/System/Sub/Page',
  ])('対象パス %s をリダイレクト対象として判定すること', (targetPath) => {
    expect(isLegacyBlogRedirectPath(targetPath)).toBe(true);
  });

  it.each([
    '/',
    '/blog',
    '/blog/mysql',
    '/mysql-test',
    '/mysql2/foo',
    '/phpinfo',
    '/php-tips/bar',
    '/systems',
    '/system-check/baz',
    '/en/mysql',
    '/en/mysql/foo',
    '/zh-Hans/php/bar',
    '/zh-Hant/system/baz',
    '/ko/mysql/',
    '/not-found-page',
    '/404.html',
  ])('対象外パス %s をリダイレクト対象外として判定すること', (nonTargetPath) => {
    expect(isLegacyBlogRedirectPath(nonTargetPath)).toBe(false);
  });

  it('resolveBlogRedirectUrl がホスト名に応じて適切な遷移先を返すこと', () => {
    expect(resolveBlogRedirectUrl(PRODUCTION_HOSTNAME)).toBe(PRODUCTION_BLOG_URL);
    expect(resolveBlogRedirectUrl('localhost')).toBe(RELATIVE_BLOG_PATH);
    expect(resolveBlogRedirectUrl('127.0.0.1')).toBe(RELATIVE_BLOG_PATH);
    expect(resolveBlogRedirectUrl(undefined)).toBe(RELATIVE_BLOG_PATH);
  });

  it('getLegacyRedirectTarget が対象パスのみ遷移先を返し、対象外は null を返すこと', () => {
    expect(getLegacyRedirectTarget('/mysql/foo', PRODUCTION_HOSTNAME)).toBe(
      PRODUCTION_BLOG_URL,
    );
    expect(getLegacyRedirectTarget('/php/2020/bar?q=1#hash', 'localhost')).toBe(
      RELATIVE_BLOG_PATH,
    );
    expect(getLegacyRedirectTarget('/system/a/b/c')).toBe(RELATIVE_BLOG_PATH);
    expect(getLegacyRedirectTarget('/mysql-test', PRODUCTION_HOSTNAME)).toBeNull();
    expect(getLegacyRedirectTarget('/en/mysql/foo', PRODUCTION_HOSTNAME)).toBeNull();
  });

  it('LEGACY_REDIRECT_INLINE_SCRIPT が対象パスでのみ window.location.replace を呼び出すこと', () => {
    const prodReplace = runInlineRedirectScript('/mysql/foo', PRODUCTION_HOSTNAME);
    expect(prodReplace).toHaveBeenCalledTimes(1);
    expect(prodReplace).toHaveBeenCalledWith(PRODUCTION_BLOG_URL);

    const localReplace = runInlineRedirectScript('/php/2020/bar', 'localhost');
    expect(localReplace).toHaveBeenCalledTimes(1);
    expect(localReplace).toHaveBeenCalledWith(RELATIVE_BLOG_PATH);

    const systemReplace = runInlineRedirectScript('/system/a/b/c', PRODUCTION_HOSTNAME);
    expect(systemReplace).toHaveBeenCalledTimes(1);
    expect(systemReplace).toHaveBeenCalledWith(PRODUCTION_BLOG_URL);

    // 対象外パスではリダイレクトを実行しないこと
    expect(runInlineRedirectScript('/mysql-test', PRODUCTION_HOSTNAME)).not.toHaveBeenCalled();
    expect(runInlineRedirectScript('/phpinfo', PRODUCTION_HOSTNAME)).not.toHaveBeenCalled();
    expect(runInlineRedirectScript('/systems', PRODUCTION_HOSTNAME)).not.toHaveBeenCalled();
    expect(runInlineRedirectScript('/en/mysql/foo', PRODUCTION_HOSTNAME)).not.toHaveBeenCalled();
    expect(runInlineRedirectScript('/not-found-page', PRODUCTION_HOSTNAME)).not.toHaveBeenCalled();
  });

  it('buildLegacyRedirectHtml が canonical・meta refresh・JS リダイレクト・手動リンクを含む HTML を返すこと', () => {
    const html = buildLegacyRedirectHtml();
    expect(html).toContain('<link rel="canonical" href="https://sawara.me/blog" />');
    expect(html).toContain(
      '<meta http-equiv="refresh" content="0; url=https://sawara.me/blog" />',
    );
    expect(html).toContain('window.location.replace(target)');
    expect(html).toContain('<a href="https://sawara.me/blog">https://sawara.me/blog</a>');
  });

  it('legacyBlogRedirectsPlugin がデフォルトロケール時のみ mysql/php/system の index.html を生成し、他ロケールでは生成しないこと', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'legacy-redirects-test-'));
    const jaOutDir = path.join(tmpRoot, 'ja');
    const enOutDir = path.join(tmpRoot, 'en');

    try {
      const jaPlugin = legacyBlogRedirectsPlugin({
        i18n: { currentLocale: 'ja', defaultLocale: 'ja' },
      } as unknown as LoadContext);
      await jaPlugin.postBuild?.({ outDir: jaOutDir } as never);

      for (const prefix of LEGACY_BLOG_REDIRECT_PREFIXES) {
        const htmlPath = path.join(jaOutDir, prefix, 'index.html');
        const content = await fs.readFile(htmlPath, 'utf8');
        expect(content).toContain('<link rel="canonical" href="https://sawara.me/blog" />');
      }

      const enPlugin = legacyBlogRedirectsPlugin({
        i18n: { currentLocale: 'en', defaultLocale: 'ja' },
      } as unknown as LoadContext);
      await enPlugin.postBuild?.({ outDir: enOutDir } as never);

      const enExists = await fs
        .access(enOutDir)
        .then(() => true)
        .catch(() => false);
      expect(enExists).toBe(false);
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
