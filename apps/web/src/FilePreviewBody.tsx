import React, { useMemo, useState } from 'react';
import { highlightedLines } from './fileSyntax';

export type FilePreview = { path: string; size: number; sensitive: boolean } & (
  { kind?: 'text'; text: string } | { kind: 'image'; mime: string; dataUrl: string }
);
export const isHtmlPath = (path: string) => /\.html?$/i.test(path);

/**
 * Syntax highlighting escapes source; images never enter an active document context. An HTML file with a `renderSrc`
 * can also be shown rendered: always in a sandboxed frame served with its own restrictive policy (no network, no
 * app origin), with scripts off unless the person turns them on for this view.
 */
export function FilePreviewBody({ file, renderSrc }: { file: FilePreview; renderSrc?: (scripts: boolean) => string }) {
  const text = file.kind === 'image' ? '' : file.text;
  const highlighted = useMemo(() => highlightedLines(file.path, text), [file.path, text]);
  const renderable = !!renderSrc && file.kind !== 'image' && isHtmlPath(file.path);
  const [mode, setMode] = useState<'preview' | 'code'>('preview');
  const [scripts, setScripts] = useState(false);
  if (file.kind === 'image') return <div className="file-image-preview"><img src={file.dataUrl} alt={file.path} /></div>;
  const code = <pre className="file-content" tabIndex={0}>{text.split('\n').map((_, index) => <div className="file-line" key={index}>
    <span className="file-line-number" aria-hidden="true">{index + 1}</span><span className="file-line-text" dangerouslySetInnerHTML={{ __html: highlighted[index] ?? '' }} /></div>)}</pre>;
  if (!renderable) return code;
  return <div className="file-html">
    <div className="file-mode-bar">
      <div className="segmented" role="group" aria-label="View as">
        <button type="button" aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>Preview</button>
        <button type="button" aria-pressed={mode === 'code'} onClick={() => setMode('code')}>Code</button>
      </div>
      {mode === 'preview' && <button type="button" className="ghost" aria-pressed={scripts} onClick={() => setScripts(value => !value)}>{scripts ? 'Scripts on' : 'Run scripts'}</button>}
    </div>
    {mode === 'preview'
      ? <>{scripts && <p className="form-note">Scripts run isolated from Zorg and cannot reach the network, but they can change what this page shows.</p>}
        <iframe key={scripts ? 'scripts' : 'static'} className="file-html-frame" title={`Preview of ${file.path}`} sandbox={scripts ? 'allow-scripts' : ''} referrerPolicy="no-referrer" src={renderSrc!(scripts)} /></>
      : code}
  </div>;
}
