import { type TypingPassage } from './passages';

/**
 * 日本語変換タイピングツールのセマンティックバージョン
 */
export const TYPING_VERSION = '1.2.1';

/**
 * 選択可能なタイピングコースの制限時間（秒）
 */
export type CourseDuration = 60 | 180 | 300 | 600;

/**
 * タイピングツールの画面フェーズ
 */
export type GamePhase = 'idle' | 'countdown' | 'playing' | 'result';

/**
 * CPM に基づくタイピングランク評価
 */
export type TypingRank = 'S' | 'A' | 'B' | 'C' | 'D';

/**
 * コース別の自己ベスト記録データ
 */
export interface BestRecord {
  /** 総消化文字数 */
  chars: number;
  /** 1分あたりの消化文字数（CPM） */
  cpm: number;
  /** 完走文章数 */
  completedPassages: number;
  /** 達成日時（ISO 8601 形式） */
  achievedAt: string;
  /** 旧バージョンの保存データとの後方互換用に残す任意フィールド（正答率） */
  accuracy?: number;
}

/**
 * コース秒数をキーとした自己ベスト記録マップ
 */
export type BestRecordsMap = Partial<Record<CourseDuration, BestRecord>>;

/**
 * Enter 提出時の判定結果
 */
export interface SubmitEvaluation {
  /** 入力が空だったかどうか（空の場合は統計計上しない） */
  isEmpty: boolean;
  /** 提出された文字数（NFC 正規化後のコードポイント数） */
  submittedChars: number;
  /** 未消化部分の先頭から連続して一致した文字数 */
  matchedLen: number;
  /** 先頭一致分を取り除いた入力欄の残余文字列 */
  remainingInput: string;
  /** 消化後の例文カーソル位置 */
  nextCursor: number;
  /** 現在の例文を最後まで消化し終えたかどうか */
  isPassageCompleted: boolean;
  /** 1文字も一致しなかった（不一致）かどうか */
  isMismatch: boolean;
}

/**
 * 送信前の入力文字列に対する課題文（例文）側のリアルタイム色分け範囲
 */
export interface PassagePreviewRange {
  /** 未消化先頭から連続して一致した文字数（緑色表示する範囲の長さ） */
  matchedLen: number;
  /** 最初の不一致位置から入力長に応じて赤色表示する課題文の文字数 */
  mismatchLen: number;
}

/**
 * 結果画面で表示するスコア集計結果
 */
export interface TypingResultMetrics {
  /** 総消化文字数 */
  digestedChars: number;
  /** 1分あたりの消化文字数（CPM） */
  cpm: number;
  /** 完走文章数 */
  completedPassages: number;
  /** ランク評価 */
  rank: TypingRank;
}

/**
 * LocalStorage に自己ベスト記録を保存するキー
 */
export const TYPING_BEST_STORAGE_KEY = 'sawara_typing_best_records_v1';

/**
 * 利用可能なコース一覧（秒）
 */
export const AVAILABLE_COURSES: readonly CourseDuration[] = [60, 180, 300, 600];

/**
 * デフォルトのコース時間（秒）
 */
export const DEFAULT_COURSE: CourseDuration = 60;

/**
 * Safari 等の compositionend 直後の Enter 誤判定を防ぐガード時間（ミリ秒）
 */
export const COMPOSITION_END_GUARD_MS = 30;

/**
 * 1文字（NFC 正規化済み）を比較用に正規化する
 * 全角英数字・全角 ASCII 記号（U+FF01〜U+FF5E）を半角（U+0021〜U+007E）へ、
 * 全角スペース（U+3000）を半角スペース（U+0020）へ、
 * 長音符「ー」（U+30FC）をハイフン「-」（U+002D）へ変換する。
 * アルファベットの大文字・小文字およびその他の日本語文字はそのまま保持する。
 * @param char - NFC 正規化済みの1文字
 * @returns 比較用に正規化された1文字
 */
export function normalizeChar(char: string): string {
  if (char.length === 0) {
    return char;
  }
  const code = char.charCodeAt(0);
  // 全角スペースを半角スペースへ正規化
  if (code === 0x3000) {
    return ' ';
  }
  // 長音符「ー」をハイフン「-」と同一視して正規化
  if (code === 0x30fc) {
    return '-';
  }
  // 全角英数字・全角 ASCII 記号（全角ハイフン「－」U+FF0D を含む）を半角へ正規化
  if (code >= 0xff01 && code <= 0xff5e) {
    return String.fromCharCode(code - 0xfee0);
  }
  return char;
}

/**
 * 文字列を Unicode NFC 正規化し、コードポイント単位の文字配列へ分解する
 * @param text - 対象の文字列
 * @returns NFC 正規化済みの1文字ずつの配列
 */
export function splitNfcChars(text: string): string[] {
  return Array.from(text.normalize('NFC'));
}

/**
 * 文字列全体を比較用に正規化する（NFC 正規化＋半角・全角統一）
 * @param text - 対象の文字列
 * @returns 比較用に正規化された文字列
 */
export function normalizeText(text: string): string {
  return splitNfcChars(text).map(normalizeChar).join('');
}

/**
 * 変換確定後の入力文字列を現在の例文の未消化部分と先頭一致比較し、消化結果を算出する
 * @param passageText - 現在の課題例文テキスト
 * @param cursor - 現在の消化済み位置（NFC コードポイント単位）
 * @param rawInput - 入力欄の文字列
 * @returns 消化文字数・残余文字列・完走有無などを含む判定結果
 */
export function evaluateSubmission(
  passageText: string,
  cursor: number,
  rawInput: string
): SubmitEvaluation {
  const inputChars = splitNfcChars(rawInput);

  // 空入力での Enter は何もせず統計にも計上しない
  if (inputChars.length === 0) {
    return {
      isEmpty: true,
      submittedChars: 0,
      matchedLen: 0,
      remainingInput: '',
      nextCursor: cursor,
      isPassageCompleted: false,
      isMismatch: false,
    };
  }

  const passageChars = splitNfcChars(passageText);
  const safeCursor = Math.max(0, Math.min(cursor, passageChars.length));
  const remainingPassageLen = passageChars.length - safeCursor;
  const maxCompareLen = Math.min(remainingPassageLen, inputChars.length);

  // 未消化部分の先頭から1文字ずつ正規化比較して最長一致プレフィックス長を求める
  let matchedLen = 0;
  for (let i = 0; i < maxCompareLen; i += 1) {
    if (normalizeChar(passageChars[safeCursor + i]) === normalizeChar(inputChars[i])) {
      matchedLen += 1;
    } else {
      break;
    }
  }

  const nextCursor = safeCursor + matchedLen;
  const remainingInput = inputChars.slice(matchedLen).join('');

  return {
    isEmpty: false,
    submittedChars: inputChars.length,
    matchedLen,
    remainingInput,
    nextCursor,
    isPassageCompleted: nextCursor >= passageChars.length,
    isMismatch: matchedLen === 0,
  };
}

/**
 * 送信前の確定済み入力文字列を課題文の未消化部分と先頭から比較し、
 * 課題文（例文）側で緑（先頭連続一致）・赤（不一致区間）に色分けする範囲を算出する
 * @param passageText - 現在の課題例文テキスト
 * @param cursor - 現在の消化済み位置（NFC コードポイント単位）
 * @param rawInput - 入力欄の確定済み文字列（IME 変換中の未確定文字列を除く）
 * @returns 課題文側で緑表示する文字数（matchedLen）と赤表示する文字数（mismatchLen）
 */
export function evaluatePassagePreview(
  passageText: string,
  cursor: number,
  rawInput: string
): PassagePreviewRange {
  const inputChars = splitNfcChars(rawInput);
  if (inputChars.length === 0) {
    return { matchedLen: 0, mismatchLen: 0 };
  }

  const passageChars = splitNfcChars(passageText);
  const safeCursor = Math.max(0, Math.min(cursor, passageChars.length));
  const remainingPassageLen = passageChars.length - safeCursor;
  const comparableLen = Math.min(remainingPassageLen, inputChars.length);

  // 未消化部分の先頭から1文字ずつ正規化比較し、先頭連続一致長を求める
  let matchedLen = 0;
  for (let i = 0; i < comparableLen; i += 1) {
    if (normalizeChar(passageChars[safeCursor + i]) === normalizeChar(inputChars[i])) {
      matchedLen += 1;
    } else {
      break;
    }
  }

  // 不一致位置から入力文字列の長さに対応する未消化課題文の範囲を赤色表示対象とする
  const mismatchLen = comparableLen - matchedLen;

  return { matchedLen, mismatchLen };
}

/**
 * IME 変換状態に基づいて Enter キーイベントを判定対象から除外すべきか判定する
 * @param params - キーイベントと IME 状態に関する情報
 * @returns 変換確定操作として判定をスキップすべき場合は true
 */
export function shouldIgnoreEnterKey(params: {
  key: string;
  isNativeComposing: boolean;
  isComposingRef: boolean;
  keyCode?: number;
  nowMs: number;
  lastCompositionEndMs: number;
}): boolean {
  if (params.key !== 'Enter') {
    return true;
  }
  if (params.isNativeComposing || params.isComposingRef || params.keyCode === 229) {
    return true;
  }
  // Safari 等で compositionend 直後に発火する変換確定 Enter を誤判定しないよう保護
  if (
    params.lastCompositionEndMs > 0 &&
    params.nowMs - params.lastCompositionEndMs < COMPOSITION_END_GUARD_MS
  ) {
    return true;
  }
  return false;
}

/**
 * 総消化文字数とコース秒数から CPM（1分あたりの消化文字数）を算出する
 * @param digestedChars - 総消化文字数
 * @param courseSeconds - コースの制限時間（秒）
 * @returns 四捨五入された CPM 値
 */
export function calculateCpm(digestedChars: number, courseSeconds: CourseDuration): number {
  if (digestedChars <= 0 || courseSeconds <= 0) {
    return 0;
  }
  return Math.round((digestedChars * 60) / courseSeconds);
}

/**
 * CPM に応じたランク評価（S / A / B / C / D）を判定する
 * @param cpm - 1分あたりの消化文字数
 * @returns 判定されたランク
 */
export function determineRank(cpm: number): TypingRank {
  if (cpm >= 200) return 'S';
  if (cpm >= 150) return 'A';
  if (cpm >= 100) return 'B';
  if (cpm >= 60) return 'C';
  return 'D';
}

/**
 * プレイ終了時の各種統計指標をまとめて算出する
 * @param params - 消化文字数・完走文章数・コース秒数
 * @returns 結果画面向けの統計指標オブジェクト
 */
export function computeResultMetrics(params: {
  digestedChars: number;
  completedPassages: number;
  courseSeconds: CourseDuration;
}): TypingResultMetrics {
  const cpm = calculateCpm(params.digestedChars, params.courseSeconds);
  const rank = determineRank(cpm);

  return {
    digestedChars: params.digestedChars,
    cpm,
    completedPassages: params.completedPassages,
    rank,
  };
}

/**
 * 例文配列を Fisher-Yates 法で重複なくシャッフルする
 * 再シャッフル時に直前の末尾例文が先頭へ連続しないよう調整する
 * @param passages - 元の例文配列
 * @param previousLastId - 直前サイクルの最後に表示した例文ID（任意）
 * @param rng - 0以上1未満の乱数を返す関数（テスト用に差し替え可能）
 * @returns シャッフルされた新しい例文配列
 */
export function shufflePassages(
  passages: readonly TypingPassage[],
  previousLastId?: string,
  rng: () => number = Math.random
): TypingPassage[] {
  const list = [...passages];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = list[i];
    list[i] = list[j];
    list[j] = temp;
  }

  // 全件巡回後の再シャッフルで同一例文が連続することを回避
  if (previousLastId && list.length > 1 && list[0].id === previousLastId) {
    const swapIndex = list.length - 1;
    const temp = list[0];
    list[0] = list[swapIndex];
    list[swapIndex] = temp;
  }

  return list;
}

/**
 * 任意オブジェクトが有効な BestRecord 形式かどうかを検証する
 * 旧バージョンの保存データ（accuracy を含む）および新規データ（accuracy を含まない）の双方を有効とする
 * @param value - 検証対象の値
 * @returns 有効な BestRecord であれば true
 */
function isValidBestRecord(value: unknown): value is BestRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const hasValidOptionalAccuracy =
    candidate.accuracy === undefined ||
    (typeof candidate.accuracy === 'number' &&
      Number.isFinite(candidate.accuracy) &&
      candidate.accuracy >= 0);

  return (
    typeof candidate.chars === 'number' &&
    Number.isFinite(candidate.chars) &&
    candidate.chars >= 0 &&
    typeof candidate.cpm === 'number' &&
    Number.isFinite(candidate.cpm) &&
    candidate.cpm >= 0 &&
    hasValidOptionalAccuracy &&
    typeof candidate.completedPassages === 'number' &&
    Number.isFinite(candidate.completedPassages) &&
    candidate.completedPassages >= 0 &&
    typeof candidate.achievedAt === 'string'
  );
}

/**
 * LocalStorage からコース別の自己ベスト記録を安全に読み込む
 * @param storage - 参照する Storage インスタンス（省略時はブラウザの localStorage）
 * @returns 読み込まれた自己ベスト記録マップ
 */
export function loadBestRecords(storage?: Storage): BestRecordsMap {
  try {
    const targetStorage = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!targetStorage) {
      return {};
    }
    const raw = targetStorage.getItem(TYPING_BEST_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const parsedObj = parsed as Record<string, unknown>;
    const result: BestRecordsMap = {};
    for (const course of AVAILABLE_COURSES) {
      const candidate = parsedObj[String(course)];
      if (isValidBestRecord(candidate)) {
        result[course] = candidate;
      }
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * 今回の結果でコース別自己ベストが更新されたか判定し、更新時のみ LocalStorage へ保存する
 * @param course - 対象コース秒数
 * @param currentRecord - 今回のプレイ記録
 * @param storage - 保存先の Storage インスタンス（省略時はブラウザの localStorage）
 * @returns 更新後の自己ベストマップ、新記録フラグ、更新前の自己ベスト
 */
export function saveBestRecordIfImproved(
  course: CourseDuration,
  currentRecord: BestRecord,
  storage?: Storage
): {
  records: BestRecordsMap;
  isNewBest: boolean;
  previousBest: BestRecord | null;
} {
  const existingRecords = loadBestRecords(storage);
  const previousBest = existingRecords[course] ?? null;
  const isNewBest =
    currentRecord.chars > 0 && (!previousBest || currentRecord.chars > previousBest.chars);

  if (!isNewBest) {
    return {
      records: existingRecords,
      isNewBest: false,
      previousBest,
    };
  }

  const nextRecords: BestRecordsMap = {
    ...existingRecords,
    [course]: currentRecord,
  };

  try {
    const targetStorage = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (targetStorage) {
      targetStorage.setItem(TYPING_BEST_STORAGE_KEY, JSON.stringify(nextRecords));
    }
  } catch {
    // プライベートブラウズや容量上限などによる保存失敗時はアプリ動作を止めない
  }

  return {
    records: nextRecords,
    isNewBest: true,
    previousBest,
  };
}

/**
 * 残り秒数（ミリ秒）を表示用の MM:SS 形式へフォーマットする
 * @param remainingMs - 残り時間（ミリ秒）
 * @returns "01:00" のような分:秒フォーマット文字列
 */
export function formatRemainingTime(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * ユーザーエージェント文字列からブラウザ名・メジャーバージョン・OS を抽出し、
 * スコア画像向けのデバイス情報文字列を返す（ECMAScript バージョン表記は含めない）
 * @param customUa - テスト用等のカスタム User-Agent 文字列
 * @param customMaxTouchPoints - iPadOS 判定用の最大タッチ点数（省略時は navigator.maxTouchPoints）
 * @returns デバイス情報文字列（例: "Chrome 128 (macOS)"、"Safari 18 (iOS)"）
 */
export function getTypingDeviceInfo(
  customUa?: string,
  customMaxTouchPoints?: number
): string {
  const ua = customUa ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!ua) {
    return '';
  }

  let browser = 'Unknown Browser';
  let versionStr = '';

  // 判定順序が重要: Edge / Opera / Samsung Browser 等は Chrome や Safari の文字列を含むため先に判定する
  if (ua.indexOf('Firefox') > -1 || ua.indexOf('FxiOS') > -1) {
    browser = 'Firefox';
    const match = ua.match(/(?:firefox|fxios)[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('SamsungBrowser') > -1) {
    browser = 'Samsung Browser';
    const match = ua.match(/samsungbrowser[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('Opera') > -1 || ua.indexOf('OPR') > -1) {
    browser = 'Opera';
    const match = ua.match(/(?:opr|opera)[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('Trident') > -1) {
    browser = 'Internet Explorer';
    const match = ua.match(/(?:rv:|msie )([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('Edge') > -1 || ua.indexOf('Edg') > -1 || ua.indexOf('EdgiOS') > -1) {
    browser = 'Edge';
    const match = ua.match(/(?:edge|edg|edgios)[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('Chrome') > -1 || ua.indexOf('CriOS') > -1) {
    browser = 'Chrome';
    const match = ua.match(/(?:chrome|crios)[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  } else if (ua.indexOf('Safari') > -1) {
    browser = 'Safari';
    const match = ua.match(/version[/: ]([\d.]+)/i);
    if (match) versionStr = match[1];
  }

  let major = versionStr ? parseInt(versionStr.split('.')[0], 10) || 0 : 0;

  let os = 'Unknown OS';
  if (ua.indexOf('Win') > -1) {
    os = 'Windows';
  } else if (ua.indexOf('Android') > -1) {
    os = 'Android';
  } else if (ua.indexOf('iPhone') > -1 || ua.indexOf('iPad') > -1) {
    os = 'iOS';
  } else if (ua.indexOf('Mac') > -1) {
    const touchPoints =
      customMaxTouchPoints ??
      (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);
    os = touchPoints > 0 ? 'iOS' : 'macOS';
  } else if (ua.indexOf('Linux') > -1) {
    os = 'Linux';
  }

  // iOS 上の Safari で Version/ トークンが欠落している場合は OS メジャーバージョンを補完
  if (os === 'iOS' && browser === 'Safari' && major === 0) {
    const iosMatch = ua.match(/OS (\d+)[_.](\d+)/i);
    if (iosMatch) {
      major = parseInt(iosMatch[1], 10) || 0;
    }
  }

  return major > 0 ? `${browser} ${major} (${os})` : `${browser} (${os})`;
}

/**
 * 結果共有用テキストの組み立てに必要な入力パラメータ
 */
export interface TypingShareTextParams {
  /** 共有タイトル */
  title: string;
  /** コース表示名 */
  courseLabel: string;
  /** ランク項目のラベル */
  rankLabel: string;
  /** 判定ランク */
  rank: TypingRank;
  /** 総消化文字数のラベル */
  charsLabel: string;
  /** 総消化文字数 */
  digestedChars: number;
  /** 文字数の単位 */
  charsUnit: string;
  /** CPM のラベル */
  cpmLabel: string;
  /** CPM 値 */
  cpm: number;
  /** 完走文章数のラベル */
  passagesLabel: string;
  /** 完走文章数 */
  completedPassages: number;
  /** 文章数の単位 */
  passagesUnit: string;
  /** 末尾に付与するツール URL（省略時は付与しない） */
  url?: string;
}

/**
 * SNS・Web Share API 向けの共有テキストを組み立てる（正答率は含めない）
 * @param params - 共有テキストを構成するラベルとスコア値
 * @returns 改行区切りの共有テキスト
 */
export function buildTypingShareText(params: TypingShareTextParams): string {
  const lines = [
    `【${params.title}】(${params.courseLabel})`,
    `${params.rankLabel}: Rank ${params.rank}`,
    `${params.charsLabel}: ${params.digestedChars}${params.charsUnit}`,
    `${params.cpmLabel}: ${params.cpm}`,
    `${params.passagesLabel}: ${params.completedPassages}${params.passagesUnit}`,
  ];
  if (params.url) {
    lines.push(params.url);
  }
  return lines.join('\n');
}
