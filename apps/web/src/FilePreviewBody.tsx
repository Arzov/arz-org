import React, { useMemo, useState } from 'react';
import { highlightedLines } from './fileSyntax';

export type FilePreview = { path: string; size: number; sensitive: boolean } & (
  /** `omitted` is why the source is not shown (too large for the code viewer) while an HTML file can still be rendered. */
  { kind?: 'text'; text: string; omitted?: string } | { kind: 'image'; mime: string; dataUrl: string }
);
export const isHtmlPath = (path: string) => /\.html?$/i.test(path);
/** Links in a previewed page may open new tabs; nothing else (forms, top navigation, storage, downloads) is allowed. */
const frameSandbox = (scripts: boolean) => `${scripts ? 'allow-scripts ' : ''}allow-popups allow-popups-to-escape-sandbox`;

/**
 * Syntax highlighting escapes source; images never enter an active document context. An HTML file with a `renderSrc`
 * can also be shown rendered: always in a sandboxed frame served with its own policy (web fonts, stylesheets and
 * images load over https; no fetch, forms or app origin), with scripts off unless the person turns them on for this view.
 */
export function FilePreviewBody({ file, renderSrc }: { file: FilePreview; renderSrc?: (scripts: boolean) => string }) {
  const text = file.kind === 'image' ? '' : file.text;
  const highlighted = useMemo(() => highlightedLines(file.path, text), [file.path, text]);
  const renderable = !!renderSrc && file.kind !== 'image' && isHtmlPath(file.path);
  const [mode, setMode] = useState<'preview' | 'code'>('preview');
  const [scripts, setScripts] = useState(false);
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
        <button type="button" className="ghost" aria-pressed={scripts} onClick={() => setScripts(value => !value)}>{scripts ? 'Scripts on' : 'Run scripts'}</button>
        <a className="file-open-link" href={renderSrc!(scripts)} target="_blank" rel="noopener noreferrer">Open in new tab<span className="sr-only"> (opens a new browser tab)</span></a>
      </div>}
    </div>
    {mode === 'preview'
      ? <>{scripts ? <p className="form-note">Scripts run isolated from Zorg: they cannot read your data or call its API, but the page can still load resources from the internet.</p>
          : <p className="form-note">Scripts are off. Pages that build themselves with JavaScript may look empty or incomplete until you run scripts.</p>}
        <iframe key={scripts ? 'scripts' : 'static'} className="file-html-frame" title={`Preview of ${file.path}`} sandbox={frameSandbox(scripts)} referrerPolicy="no-referrer" src={renderSrc!(scripts)} /></>
      : code}
  </div>;
}
