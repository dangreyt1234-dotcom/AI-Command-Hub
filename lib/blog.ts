import sanitizeHtml from 'sanitize-html';
import { marked } from 'marked';

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'post';

export function cleanHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption'],
    allowedAttributes: { a: ['href', 'title', 'target', 'rel'], img: ['src', 'alt', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      h1: 'h2',
      a: (tag, attribs) => {
        const external = /^https?:\/\//i.test(attribs.href ?? '') && !/aicommandhub\.site/i.test(attribs.href ?? '');
        return { tagName: 'a', attribs: external ? { ...attribs, target: '_blank', rel: 'noopener noreferrer' } : attribs };
      },
    },
    exclusiveFilter: frame => ['p', 'li', 'h2', 'h3', 'h4'].includes(frame.tag) && !frame.text.trim() && !frame.mediaChildren?.length,
  });
}

// Accepts pasted HTML, or Markdown / plain text, and returns safe HTML.
export function toSafeHtml(input: string) {
  const looksHtml = /<\/?(p|h[1-6]|ul|ol|li|div|br|strong|em|a)\b/i.test(input);
  const html = looksHtml ? input : (marked.parse(input, { async: false }) as string);
  return cleanHtml(html);
}

export const htmlToText = (html: string) => sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();

export function makeExcerpt(html: string, max = 200) {
  const t = htmlToText(html);
  return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, '')}…` : t;
}

export const readingMinutes = (html: string) => Math.max(1, Math.round(htmlToText(html).split(' ').length / 220));
