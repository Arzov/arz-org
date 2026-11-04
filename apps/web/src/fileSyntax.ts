import hljs from 'highlight.js/lib/core';
import xml from 'highlight.js/lib/languages/xml';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import yaml from 'highlight.js/lib/languages/yaml';
import bash from 'highlight.js/lib/languages/bash';
import python from 'highlight.js/lib/languages/python';
import markdown from 'highlight.js/lib/languages/markdown';
import sql from 'highlight.js/lib/languages/sql';

for (const [name, grammar] of Object.entries({ xml, javascript, typescript, json, css, yaml, bash, python, markdown, sql })) hljs.registerLanguage(name, grammar);
const languages: Record<string, string> = { html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml', js: 'javascript', jsx: 'javascript', mjs: 'javascript', ts: 'typescript', tsx: 'typescript', json: 'json', css: 'css', yml: 'yaml', yaml: 'yaml', sh: 'bash', bash: 'bash', py: 'python', md: 'markdown', sql: 'sql' };
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

/** Grammar-generated, escaped markup only; unknown extensions remain readable plain text. */
export function highlightedLines(path: string, text: string): string[] {
  const language = languages[path.split('.').pop()?.toLowerCase() ?? ''];
  return text.split('\n').map(line => language ? hljs.highlight(line, { language, ignoreIllegals: true }).value : escape(line));
}
