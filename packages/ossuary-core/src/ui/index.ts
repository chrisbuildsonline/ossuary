// UI entry: importing it registers every oss-* element.
export { deepActiveElement, tabbables, trapFocus } from './a11y/focus-trap';
export {
  type AlertEnv,
  type AlertItem,
  type AlertMessage,
  type Alerts,
  type AlertsOptions,
  type AlertsState,
  type EndContext,
  type StageCrossing,
  alertsToast,
  createAlerts,
  crossingMessage,
  endLine,
  endWhen,
  nextCheckDelayMs,
  showsLabel,
  stageCrossings,
  summaryMessage,
} from '../alerts/index';
export { ALERTS_LIMITS, OssAlerts } from './elements/oss-alerts';
export { type Countdown, DEFAULT_END_WORD, accessibleName, endClause, endLabel, expirySentence, formatCountdown, longDay, shortDay } from './countdown';
export { type Download, downloadText, saveCalendar } from './download';
export { dialogCss, openModal } from './elements/dialog';
export { OssBanner } from './elements/oss-banner';
export { OssButton } from './elements/oss-button';
export { OssDecay } from './elements/oss-decay';
export { OssEmpty } from './elements/oss-empty';
export { OssField } from './elements/oss-field';
export { OssImport } from './elements/oss-import';
export { OssItem } from './elements/oss-item';
export { OssLifespan } from './elements/oss-lifespan';
export { type ListEntry, OssList, groupEntries } from './elements/oss-list';
export { OssNote } from './elements/oss-note';
export { OssPill } from './elements/oss-pill';
export { OssSheet, type SheetAction, type SheetText } from './elements/oss-sheet';
export { OssShell } from './elements/oss-shell';
export { OssToast } from './elements/oss-toast';
export { OssTrace } from './elements/oss-trace';
export { type DisplayFont, displayFamilies, loadDisplayFont } from './fonts';
export { type GlyphName, glyph, toneGlyph } from './glyphs';
export { fieldText, shortLine, titleOf } from './item-text';
export { orderLifespans } from './lifespans';
export { type Motif, type MotifSize, motifSvg, quantise } from './motifs/index';
export { ensureDocumentTokens } from './styles';
export { applyTheme, themeProperties } from './theme';
export { type CryptColours, cryptTheme } from './crypt';
export { firstVisitKey, forgetSampleIds, readSampleIds, sampleIdsKey, seedFirstVisit } from './first-visit';
export { MODE_KEY, type Mode, currentMode, initMode, setMode } from './mode';
