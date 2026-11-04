import React, { useMemo } from 'react';
import { highlightedLines } from './fileSyntax';

export type FilePreview = { path: string; size: number; sensitive: boolean } & (
  { kind?: 'text'; text: string } | { kind: 'image'; mime: string; dataUrl: string }
);
/** Syntax highlighting escapes source; images never enter an active document context. */
export function FilePreviewBody({ file }: { file: FilePreview }) {
  const text = file.kind === 'image' ? '' : file.text;
  const highlighted = useMemo(() => highlightedLines(file.path, text), [file.path, text]);
  return file.kind === 'image' ? <div className="file-image-preview"><img src={file.dataUrl} alt={file.path} /></div>
    : <pre className="file-content" tabIndex={0}>{text.split('\n').map((_, index) => <div className="file-line" key={index}>
      <span className="file-line-number" aria-hidden="true">{index + 1}</span><span className="file-line-text" dangerouslySetInnerHTML={{ __html: highlighted[index] ?? '' }} /></div>)}</pre>;
}
