import fs from 'node:fs/promises';
import path from 'node:path';
import { themes as prismThemes } from 'prism-react-renderer';
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import legacyBlogRedirectsPlugin from './src/plugins/legacyBlogRedirectsPlugin';

/** Docusaurus のブログ本文コンテナ要素の ID */
const BLOG_POST_CONTAINER_ID = '__blog-post-container';

/**
 * 出力済みのブログ記事 HTML ファイルを読み込む関数
 * @param permalink - ブログ記事のパーマリンク（baseUrl 除去済みの相対パス）
 * @param outDir - ビルド出力先ディレクトリ
 * @param trailingSlash - Docusaurus の trailingSlash 設定値
 * @returns 読み込んだ HTML 文字列
 */
async function readBlogOutputHtml(
  permalink: string,
  outDir: string,
  trailingSlash?: boolean,
): Promise<string> {
  const withTrailingSlashPath = path.join(outDir, permalink, 'index.html');
  const basePath = path.join(outDir, permalink.replace(/\/$/, ''));
  const withoutTrailingSlashPath = /\.html?$/i.test(basePath)
    ? basePath
    : `${basePath}.html`;

  const candidatePaths: string[] = [];
  if (trailingSlash !== false) {
    candidatePaths.push(withTrailingSlashPath);
  }
  if (trailingSlash !== true) {
    candidatePaths.push(withoutTrailingSlashPath);
  }

  for (const candidatePath of candidatePaths) {
    try {
      return await fs.readFile(candidatePath, 'utf8');
    } catch {
      // 存在しない候補パスはスキップして次の候補を確認する
    }
  }

  throw new Error(
    `Expected output HTML file to be found at ${withTrailingSlashPath} for permalink ${permalink}.`,
  );
}

/**
 * ブログ記事の絶対 URL を trailingSlash 設定に合わせて構築する関数
 * @param siteUrl - サイトのベース URL
 * @param permalink - 記事のパーマリンク
 * @param trailingSlash - Docusaurus の trailingSlash 設定値
 * @returns 正規化された記事の絶対 URL
 */
function buildBlogPostAbsoluteUrl(
  siteUrl: string,
  permalink: string,
  trailingSlash?: boolean,
): string {
  const normalizedBase = siteUrl.replace(/\/+$/, '');
  const normalizedPermalink = permalink.startsWith('/') ? permalink : `/${permalink}`;
  const fullUrl = `${normalizedBase}${normalizedPermalink}`;

  if (trailingSlash === true && !fullUrl.endsWith('/')) {
    return `${fullUrl}/`;
  }
  if (trailingSlash === false && fullUrl.length > normalizedBase.length + 1) {
    return fullUrl.replace(/\/+$/, '');
  }
  return fullUrl;
}

/**
 * srcset 属性内の各画像 URL を絶対 URL に変換する関数
 * @param srcsetAttr - 変換対象の srcset 属性値
 * @param toAbsoluteUrl - 相対 URL を絶対 URL に変換する関数
 * @returns 絶対 URL に変換された srcset 属性値
 */
function rewriteSrcsetUrls(
  srcsetAttr: string,
  toAbsoluteUrl: (src: string) => string,
): string {
  return srcsetAttr
    .split(',')
    .map((candidate) => {
      const trimmed = candidate.trim();
      if (!trimmed) {
        return '';
      }
      const parts = trimmed.split(/\s+/);
      const url = parts[0];
      const descriptor = parts.slice(1).join(' ');
      const absoluteUrl = toAbsoluteUrl(url);
      return descriptor ? `${absoluteUrl} ${descriptor}` : absoluteUrl;
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * jsdom を用いてブログの RSS/Atom フィード項目を生成する関数
 * （domutils v4 の脆弱性対策適用時に cheerio-select との非互換を回避するための代替実装）
 * @param params - Docusaurus から渡されるフィード生成パラメータ
 * @returns 生成されたブログフィード項目の配列
 */
const createBlogFeedItems: NonNullable<
  NonNullable<
    Exclude<Preset.Options['blog'], false | undefined>['feedOptions']
  >['createFeedItems']
> = async ({ blogPosts, siteConfig, outDir }) => {
  const { JSDOM } = await import('jsdom');
  const { url: siteUrl, baseUrl, trailingSlash } = siteConfig;

  return Promise.all(
    blogPosts.map(async (post) => {
      const {
        metadata: { title, permalink, date, description, authors, tags },
      } = post;
      const relativePermalink = permalink.startsWith(baseUrl)
        ? permalink.slice(baseUrl.length)
        : permalink;
      const html = await readBlogOutputHtml(relativePermalink, outDir, trailingSlash);
      const dom = new JSDOM(html);
      const { document } = dom.window;

      const blogPostAbsoluteUrl = buildBlogPostAbsoluteUrl(
        siteUrl,
        permalink,
        trailingSlash,
      );
      const toAbsoluteUrl = (src: string): string =>
        String(new URL(src, blogPostAbsoluteUrl));

      // 記事コンテナ内のリンクと画像 URL を絶対 URL へ変換する
      const container = document.getElementById(BLOG_POST_CONTAINER_ID);
      if (container) {
        container.querySelectorAll('a, img').forEach((element) => {
          const tagName = element.tagName.toLowerCase();
          if (tagName === 'a') {
            const href = element.getAttribute('href');
            if (href) {
              element.setAttribute('href', toAbsoluteUrl(href));
            }
          } else if (tagName === 'img') {
            const src = element.getAttribute('src');
            if (src) {
              element.setAttribute('src', toAbsoluteUrl(src));
            }
            const srcsetAttr = element.getAttribute('srcset');
            if (srcsetAttr) {
              element.setAttribute(
                'srcset',
                rewriteSrcsetUrls(srcsetAttr, toAbsoluteUrl),
              );
            }
          }
        });
      }

      const feedItemAuthors = authors.map((author) => ({
        name: author.name,
        link: author.url,
        email: author.email,
      }));

      return {
        title,
        id: blogPostAbsoluteUrl,
        link: blogPostAbsoluteUrl,
        date,
        description,
        // Atom フィードは term、それ以外は name を参照する
        category: tags.map((tag) => ({ name: tag.label, term: tag.label })),
        content: container ? container.innerHTML : '',
        ...(feedItemAuthors.length > 0 ? { author: feedItemAuthors } : {}),
      };
    }),
  );
};

const config: Config = {
  title: 'sawara.me',
  tagline: 'Ship small things.',
  favicon: 'img/sawara_favicon.svg',

  // Docusaurus v4 互換フラグおよび Faster 機能を有効化する
  future: {
    v4: true,
  },

  // Set the production url of your site here
  url: 'https://sawara.me',
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/',

  // By default, Docusaurus generates location pages like /docs/intro.html and then
  // redirects from /docs/intro to /docs/intro.html. Many hosting providers already
  // do this automatically. So you can safely turn this off if you don't need it.
  //
  // This is recommended for GitHub Pages deployments.
  // See: https://docusaurus.io/docs/deployment#deploying-to-github-pages
  // See: https://docusaurus.io/docs/api/docusaurus-config#trailingSlash
  trailingSlash: false,

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: 'sawarame', // Usually your GitHub org/user name.
  projectName: 'sawarame.github.com', // Usually your repo name.

  onBrokenLinks: 'throw',

  markdown: {
    format: 'mdx',
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'ja',
    locales: ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko'],
    localeConfigs: {
      ja: {
        label: '日本語',
        htmlLang: 'ja',
      },
      en: {
        label: 'English',
        htmlLang: 'en',
      },
      'zh-Hans': {
        label: '简体中文',
        htmlLang: 'zh-Hans',
        path: 'zh-Hans',
      },
      'zh-Hant': {
        label: '繁體中文',
        htmlLang: 'zh-Hant',
        path: 'zh-Hant',
      },
      ko: {
        label: '한국어',
        htmlLang: 'ko',
        path: 'ko',
      },
    },
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          // editUrl:
          //   'https://github.com/sawarame/sawarame.github.com/tree/master/',
        },
        blog: {
          blogSidebarCount: 10,
          showReadingTime: true,
          feedOptions: {
            type: ['rss', 'atom'],
            xslt: true,
            createFeedItems: createBlogFeedItems,
          },
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          // editUrl:
          //   'https://github.com/sawarame/sawarame.github.com/tree/master/',
          // Useful options to enforce blogging best practices
          onInlineTags: 'warn',
          onInlineAuthors: 'warn',
          onUntruncatedBlogPosts: 'warn',
        },
        theme: {
          customCss: './src/css/custom.css',
        },
        gtag: {
          trackingID: 'G-TS0FPY690N',
          anonymizeIP: true,
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    'docusaurus-plugin-image-zoom',
    legacyBlogRedirectsPlugin,
  ],

  themes: ['@docusaurus/theme-mermaid'],

  themeConfig: {
    // Replace with your project's social card
    image: 'img/sawara-ogp.png',
    navbar: {
      logo: {
        alt: 'sawara.me',
        src: 'img/sawara_logo_light.svg',
        srcDark: 'img/sawara_logo_dark.svg',
      },
      items: [
        // MDX版でツールを公開すする場合は下記のコメントアウトを外す
        // 各ツールのURLが変わるため、旧ツールから301リダイレクトを設定する必要がある（or URLを書き換える）
        {
          type: 'docSidebar',
          sidebarId: 'toolsSidebar',
          position: 'left',
          label: 'Tools',
        },
        {
          type: 'docSidebar',
          sidebarId: 'extensionsSidebar',
          position: 'left',
          label: 'Extensions',
        },
        {to: '/about', label: 'About', position: 'left'},
        {to: '/blog', label: 'Blog', position: 'right'},
        {
          type: 'localeDropdown',
          position: 'right',
        },
        // {
        //   href: 'https://github.com/sawarame/sawara.me',
        //   label: 'GitHub',
        //   position: 'right',
        // },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        // {
        //   title: 'Docs',
        //   items: [
        //     {
        //       label: 'Install notes',
        //       to: '/docs/install',
        //     },
        //     {
        //       label: 'Cheat sheets',
        //       to: '/docs/cheatsheet',
        //     },
        //   ],
        // },
        // {
        //   title: 'Tools',
        //   items: [
        //     {
        //       label: 'パスワードジェネレーター',
        //       to: '/password',
        //     },
        //     {
        //       label: 'テキスト保存場所',
        //       to: '/text',
        //     },
        //   ],
        // },

        {
          title: 'sawara.me',
          items: [
            {to: '/', label: 'ホーム'},
            {to: '/about', label: 'sawara.meについて'},
          ],
        },
        {
          title: 'SNS',
          items: [
            {
              label: 'X',
              href: 'https://twitter.com/sawarame',
            },
            {
              label: 'LinkedIn',
              href: 'https://www.linkedin.com/in/sawarame',
            },
          ],
        },
        {
          title: 'More',
          items: [
            {
              label: 'Blog',
              to: '/blog',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/sawarame',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} sawara.me`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
    zoom: {
      selector: '.markdown img',
      background: {
        light: 'rgb(255, 255, 255)',
        dark: 'rgb(50, 50, 50)'
      },
      config: {
        // options you can specify via https://github.com/francoischalifour/medium-zoom#usage
      }
    },
    metadata: [
      { name: 'keywords', content: 'Webツール, 便利ツール, ミニツール, 開発者向けツール, ブラウザ拡張機能, sawara.me' },
      { name: 'description', content: 'sawara.me - Ship small things. 日常のちょっとした不便を解決する、小さな便利ツールやアプリケーションを公開しているサイトです。' },
      //{ name: 'twitter:card', content: 'summary_large_image' },
    ],
  } satisfies Preset.ThemeConfig,
};

export default config;
