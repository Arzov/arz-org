import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** GitHub-flavoured markdown (task lists, tables). Raw HTML is dropped, never rendered. */
export function Markdown({ children }: { children: string }) {
  return <div className="markdown">
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{ a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" /> }}>{children}</ReactMarkdown>
  </div>;
}
