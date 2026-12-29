/// <reference types="@docusaurus/module-type-aliases" />

declare namespace JSX {
  type Element = import('react').JSX.Element;
  interface IntrinsicElements extends import('react').JSX.IntrinsicElements {}
}

declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}

declare module '*.jpeg' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  export const ReactComponent: import('react').FC<import('react').SVGProps<SVGSVGElement>>;
  const src: string;
  export default src;
}

declare module 'jsdom' {
  /**
   * JSDOM インスタンスの型定義（ブログフィード生成で使用する最小構成）
   */
  export class JSDOM {
    readonly window: {
      readonly document: Document;
    };
    constructor(html?: string | Buffer);
  }
}
