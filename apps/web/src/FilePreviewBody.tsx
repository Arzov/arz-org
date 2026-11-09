import { ExternalLink } from 'lucide-react';
import React, { useMemo, useState, type ReactNode } from 'react';
import { highlightedLines } from './fileSyntax';
import { Markdown } from './Markdown';

export type FilePreview = { path: string; size: number; sensitive: boolean } & (
  /** `omitted` is why the source is not shown (too large for the code viewer) while an HTML file can still be rendered. */
  { kind?: 'text'; text: string; omitted?: string } | { kind: 'image'; mime: string; dataUrl: string }
);
export const isHtmlPath = (path: string) => /\.html?$/i.test(path);
export const isMarkdownPath = (path: string) => /\.(?:md|markdown|mdown)$/i.test(path);
/** Links in a previewed page may open new tabs; nothing else (forms, top navigation, storage, downloads) is allowed. */
const FRAME_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox';

/** The viewer's one toolbar: what is open on the left, its actions on the right. */
export function PreviewBar({ leading, children }: { leading: ReactNode; children?: ReactNode }) {
  return <div className="file-mode-bar"><div className="file-bar-lead">{leading}</div>{children && <div className="file-mode-actions">{children}</div>}</div>;
}

/**
 * Syntax highlighting escapes source; images never enter an active document context. An HTML file with a `renderSrc`
 * can also be shown rendered: always in a sandboxed frame served with its own policy (web fonts, stylesheets and
 * images load over https; no fetch, forms or app origin). Its scripts run, but only inside that sandbox: they cannot reach Zorg.
 * Markdown files are shown as formatted text with the source one click away: raw HTML in them is dropped, links open in a new tab and
 * images from other sites do not load (the app's own policy), so a document cannot do anything but read.
 * `leading` and `trailing` are the viewer's own controls (close, name, a menu), placed in the same toolbar as Preview, Code and Open.
 */
export function FilePreviewBody({ file, renderSrc, leading, trailing }: { file: FilePreview; renderSrc?: string; leading?: ReactNode; trailing?: ReactNode }) {
  const text = file.kind === 'image' ? '' : file.text;
  const highlighted = useMemo(() => highlightedLines(file.path, text), [file.path, text]);
  const renderable = !!renderSrc && file.kind !== 'image' && isHtmlPath(file.path);
  const markdown = file.kind !== 'image' && isMarkdownPath(file.path) && !file.omitted;
  const [mode, setMode] = useState<'preview' | 'code'>('preview');
  const bar = (leading || trailing) && <PreviewBar leading={leading}>{(renderable || markdown) && <>
    <div className="segmented" role="group" aria-label="View as">
      <button type="button" aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>Preview</button>
      <button type="button" aria-pressed={mode === 'code'} onClick={() => setMode('code')}>Code</button>
    </div>
    {renderable && <a className="file-open-link" href={renderSrc} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" />Open<span className="sr-only"> in a new browser tab</span></a>}
  </>}{trailing}</PreviewBar>;
  if (file.kind === 'image') return <>{bar}<div className="file-image-preview"><img src={file.dataUrl} alt={file.path} /></div></>;
  const code = file.omitted ? <p className="form-note file-omitted" role="status">Source not shown ({file.omitted}). Download the file to read it.</p> : <pre className="file-content" tabIndex={0}>{text.split('\n').map((_, index) => <div className="file-line" key={index}>
    <span className="file-line-number" aria-hidden="true">{index + 1}</span><span className="file-line-text" dangerouslySetInnerHTML={{ __html: highlighted[index] ?? '' }} /></div>)}</pre>;
  if (!renderable && !markdown) return <>{bar}{code}</>;
  return <div className="file-html">
    {bar}
    {mode === 'preview'
      ? renderable ? <iframe className="file-html-frame" title={`Preview of ${file.path}`} sandbox={FRAME_SANDBOX} referrerPolicy="no-referrer" src={renderSrc} />
        : <div className="file-markdown" tabIndex={0} aria-label={`Formatted ${file.path}`}><Markdown>{text}</Markdown></div>
      : code}
  </div>;
}
