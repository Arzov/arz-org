import { Check } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { artifactIdFromHref } from './artifactLinks';

/** GitHub-flavoured markdown (task lists, tables). Raw HTML is dropped, never rendered. */
export function Markdown({ children, onArtifact }: { children: string; onArtifact?: (id: string) => void }) {
  return <div className="markdown">
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
      a: ({ node: _node, ...props }) => {
        const id = onArtifact && artifactIdFromHref(props.href, window.location.origin);
        return id ? <a {...props} onClick={event => { event.preventDefault(); onArtifact!(id); }} />
          : <a {...props} target="_blank" rel="noopener noreferrer" />;
      },
      // Task-list items render as read-only themed checks instead of browser checkboxes.
      // With raw HTML skipped, the only inputs are GFM task-list checkboxes.
      input: ({ node: _node, checked }) => <span className="task-check" role="checkbox" aria-checked={!!checked} aria-disabled="true">{checked && <Check size={12} strokeWidth={3} aria-hidden="true" />}</span>,
    }}>{children}</ReactMarkdown>
  </div>;
}
