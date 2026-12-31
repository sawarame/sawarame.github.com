import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { macApps } from './index';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const SUPPORTED_I18N_LOCALES = ['en', 'zh-Hans', 'zh-Hant', 'ko'] as const;

describe('macApps 一覧データとアセット・翻訳の整合性', () => {
  it('Wintch の後ろ（2 番目）に OCRft が期待通りの設定で定義されていること', () => {
    expect(macApps.map((app) => app.title)).toEqual(['Wintch', 'OCRft']);

    const ocrft = macApps[1];
    expect(ocrft).toEqual({
      iconPath: '/img/ocrft/app-icon.png',
      title: 'OCRft',
      descriptionId: 'home.macApps.ocrft.desc',
      description:
        'メニューバー常駐・完全オフラインの macOS 向け OCR ユーティリティ。表・見出し・リスト構造を保ったまま Markdown / HTML / テキストへ変換し、プレビュー上でそのまま編集・コピーできます。',
      link: 'https://ocrft.sawara.me/',
      badge: 'macOS 14.0+',
    });
  });

  it('各 Mac アプリの iconPath に対応する画像ファイルが static/ 配下に存在すること', () => {
    for (const app of macApps) {
      const staticAssetPath = path.join(REPO_ROOT, 'static', app.iconPath.replace(/^\/+/, ''));
      expect(fs.existsSync(staticAssetPath)).toBe(true);
      expect(fs.statSync(staticAssetPath).size).toBeGreaterThan(0);
    }
  });

  it('Wintch のアプリアイコンが最新の W モノグラム SVG へ更新されていること', () => {
    const wintchIconPath = path.join(REPO_ROOT, 'static/img/wintch/app-icon.svg');
    const svgContent = fs.readFileSync(wintchIconPath, 'utf-8');
    expect(svgContent).toContain('id="stroke4Grad"');
    expect(svgContent).toContain('Wintch モノグラム');
  });

  it('各 Mac アプリの descriptionId が全 4 言語の code.json に定義されていること', () => {
    for (const locale of SUPPORTED_I18N_LOCALES) {
      const codeJsonPath = path.join(REPO_ROOT, 'i18n', locale, 'code.json');
      const translations = JSON.parse(fs.readFileSync(codeJsonPath, 'utf-8')) as Record<
        string,
        { message?: string }
      >;

      for (const app of macApps) {
        const entry = translations[app.descriptionId];
        expect(entry, `${locale}/code.json に ${app.descriptionId} が存在すること`).toBeDefined();
        expect(entry?.message?.trim().length ?? 0).toBeGreaterThan(0);
      }
    }
  });
});
