import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LEGACY_REDIRECT_INLINE_SCRIPT,
  PRODUCTION_BLOG_URL,
  PRODUCTION_HOSTNAME,
  RELATIVE_BLOG_PATH,
} from '@site/src/utils/legacyRedirects';

const mockUseLocation = vi.fn(() => ({
  pathname: '/',
  search: '',
  hash: '',
  state: null,
}));

vi.mock('@docusaurus/router', () => ({
  useLocation: () => mockUseLocation(),
}));

import NotFoundContentWrapper from './index';

// React 18 の act 環境フラグを有効化する
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('NotFoundContentWrapper コンポーネント', () => {
  let container: HTMLDivElement;
  let root: Root;
  let replaceMock: ReturnType<typeof vi.fn>;
  let originalLocation: Location;

  /**
   * テスト用に window.location の pathname / hostname / replace を設定するヘルパー
   * @param pathname - 設定するパス名
   * @param hostname - 設定するホスト名
   */
  function setWindowLocation(pathname: string, hostname: string): void {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        pathname,
        hostname,
        replace: replaceMock,
      },
    });
  }

  beforeEach(() => {
    originalLocation = window.location;
    replaceMock = vi.fn();
    setWindowLocation('/', 'localhost');
    mockUseLocation.mockReturnValue({
      pathname: '/',
      search: '',
      hash: '',
      state: null,
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
    vi.clearAllMocks();
  });

  it('Head に早期リダイレクト用のインラインスクリプトを出力すること', () => {
    mockUseLocation.mockReturnValue({
      pathname: '/not-found-page',
      search: '',
      hash: '',
      state: null,
    });

    act(() => {
      root.render(<NotFoundContentWrapper />);
    });

    const headContainer = container.querySelector('[data-testid="docusaurus-head"]');
    const script = headContainer?.querySelector('script');
    expect(script).not.toBeNull();
    expect(script?.textContent).toBe(LEGACY_REDIRECT_INLINE_SCRIPT);
  });

  it.each([
    '/mysql',
    '/mysql/',
    '/mysql/foo',
    '/php/2020/bar',
    '/system/a/b/c',
  ])('対象パス %s のとき window.location.replace を呼び出しリダイレクト案内を表示すること', (targetPath) => {
    setWindowLocation(targetPath, 'localhost');
    mockUseLocation.mockReturnValue({
      pathname: targetPath,
      search: '?q=1',
      hash: '#hash',
      state: null,
    });

    act(() => {
      root.render(<NotFoundContentWrapper />);
    });

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith(RELATIVE_BLOG_PATH);
    expect(container.querySelector('[data-testid="original-not-found"]')).toBeNull();
    expect(container.textContent).toContain('ブログへ移動しています…');

    const fallbackLink = container.querySelector('a');
    expect(fallbackLink?.getAttribute('href')).toBe(RELATIVE_BLOG_PATH);
  });

  it('本番ホスト名（sawara.me）では絶対 URL https://sawara.me/blog へリダイレクトすること', () => {
    setWindowLocation('/php/legacy-post', PRODUCTION_HOSTNAME);
    mockUseLocation.mockReturnValue({
      pathname: '/php/legacy-post',
      search: '',
      hash: '',
      state: null,
    });

    act(() => {
      root.render(<NotFoundContentWrapper />);
    });

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith(PRODUCTION_BLOG_URL);
    const fallbackLink = container.querySelector('a');
    expect(fallbackLink?.getAttribute('href')).toBe(PRODUCTION_BLOG_URL);
  });

  it('ルーターが /404.html を返している場合でも window.location.pathname が対象パスならリダイレクトすること', () => {
    setWindowLocation('/system/old-article', PRODUCTION_HOSTNAME);
    mockUseLocation.mockReturnValue({
      pathname: '/404.html',
      search: '',
      hash: '',
      state: null,
    });

    act(() => {
      root.render(<NotFoundContentWrapper />);
    });

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith(PRODUCTION_BLOG_URL);
  });

  it.each([
    '/mysql-test',
    '/phpinfo',
    '/systems',
    '/en/mysql/foo',
    '/not-found-page',
  ])('対象外パス %s のときはリダイレクトせず通常の 404 ページを表示すること', (nonTargetPath) => {
    setWindowLocation(nonTargetPath, PRODUCTION_HOSTNAME);
    mockUseLocation.mockReturnValue({
      pathname: nonTargetPath,
      search: '',
      hash: '',
      state: null,
    });

    act(() => {
      root.render(<NotFoundContentWrapper />);
    });

    expect(replaceMock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="original-not-found"]')).not.toBeNull();
  });
});
