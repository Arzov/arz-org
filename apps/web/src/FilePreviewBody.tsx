import React, { useMemo, useState } from 'react';
import { highlightedLines } from './fileSyntax';

export type FilePreview = { path: string; size: number; sensitive: boolean } & (
  /** `omitted` is why the source is not shown (too large for the code viewer) while an HTML file can still be rendered. */
  { kind?: 'text'; text: string; omitted?: string } | { kind: 'image'; mime: string; dataUrl: string }
);
export const isHtmlPath = (path: string) => /\.html?$/i.test(path);
/** Links in a previewed page may open new tabs; nothing else (forms, top navigation, storage, downloads) is allowed. */
const FRAME_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox';

/**
 * Syntax highlighting escapes source; images never enter an active document context. An HTML file with a `renderSrc`
 * can also be shown rendered: always in a sandboxed frame served with its own policy (web fonts, stylesheets and
 * images load over https; no fetch, forms or app origin). Its scripts run, but only inside that sandbox: they cannot reach Zorg.
 */
export function FilePreviewBody({ file, renderSrc }: { file: FilePreview; renderSrc?: string }) {
  const text = file.kind === 'image' ? '' : file.text;
  const highlighted = useMemo(() => highlightedLines(file.path, text), [file.path, text]);
  const renderable = !!renderSrc && file.kind !== 'image' && isHtmlPath(file.path);
  const [mode, setMode] = useState<'preview' | 'code'>('preview');
  if (file.kind === 'image') return <div className="file-image-preview"><img src={file.dataUrl} alt={file.path} /></div>;
  const code = file.omitted ? <p className="form-note file-omitted" role="status">Source not shown ({file.omitted}). Download the file to read it.</p> : <pre className="file-content" tabIndex={0}>{text.split('\n').map((_, index) => <div className="file-line" key={index}>
    <span className="file-line-number" aria-hidden="true">{index + 1}</span><span className="file-line-text" dangerouslySetInnerHTML={{ __html: highlighted[index] ?? '' }} /></div>)}</pre>;
  if (!renderable) return code;
  return <div className="file-html">
    <div className="file-mode-bar">
      <div className="segmented" role="group" aria-label="View as">
        <button type="button" aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>Preview</button>
        <button type="button" aria-pressed={mode === 'code'} onClick={() => setMode('code')}>Code</button>
      </div>
      {mode === 'preview' && <div className="file-mode-actions">
        <a className="file-open-link" href={renderSrc} target="_blank" rel="noopener noreferrer">Open in new tab<span className="sr-only"> (opens a new browser tab)</span></a>
      </div>}
    </div>
    {mode === 'preview'
      ? <iframe className="file-html-frame" title={`Preview of ${file.path}`} sandbox={FRAME_SANDBOX} referrerPolicy="no-referrer" src={renderSrc} />
      : code}
  </div>;
}
