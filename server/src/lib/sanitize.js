import sanitizeHtml from 'sanitize-html';

/**
 * Email HTML sanitization — the security boundary between arbitrary inbound
 * mail and the user's browser. Sanitization happens once at ingest; the
 * database only ever contains cleaned HTML. Defense in depth: the frontend
 * additionally renders this HTML inside a sandboxed iframe with no scripts.
 *
 * Policy:
 *  - No scripts, iframes, objects, forms, or inputs (kills XSS + phishing forms).
 *  - No remote resources: images/styles pointing at http(s) are stripped,
 *    which also neutralizes tracking pixels. `cid:`/`data:` images are kept
 *    (data: images are inline and make no network request).
 *  - Links are kept (an inbox is useless without verification links) but
 *    restricted to http/https/mailto and forced to open in a new tab with
 *    rel="noopener noreferrer nofollow".
 *  - Inline styles are allowed only for a safe cosmetic subset.
 */

const SAFE_STYLE_PROPS = {
  color: [/^.*$/],
  'background-color': [/^.*$/],
  'font-size': [/^.*$/],
  'font-weight': [/^.*$/],
  'font-style': [/^.*$/],
  'font-family': [/^.*$/],
  'text-align': [/^.*$/],
  'text-decoration': [/^.*$/],
  'line-height': [/^.*$/],
  padding: [/^.*$/],
  margin: [/^.*$/],
  border: [/^.*$/],
  'border-radius': [/^.*$/],
  width: [/^.*$/],
  'max-width': [/^.*$/],
};

export function sanitizeEmailHtml(dirtyHtml) {
  if (!dirtyHtml) return null;

  return sanitizeHtml(dirtyHtml, {
    allowedTags: [
      'a', 'b', 'i', 'em', 'strong', 'u', 's', 'p', 'br', 'hr', 'div', 'span',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
      'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
      'img', 'center', 'small', 'sub', 'sup',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      td: ['colspan', 'rowspan', 'align', 'valign'],
      th: ['colspan', 'rowspan', 'align', 'valign'],
      table: ['cellpadding', 'cellspacing', 'align'],
      '*': ['style'],
    },
    // Block remote fetches entirely: only inline images survive.
    allowedSchemesByTag: {
      img: ['data', 'cid'],
      a: ['http', 'https', 'mailto'],
    },
    allowedStyles: { '*': SAFE_STYLE_PROPS },
    disallowedTagsMode: 'discard',
    // Drop the text content of interactive/phishing elements too, not just the tags.
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'form', 'button', 'input', 'select', 'iframe'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', {
        target: '_blank',
        rel: 'noopener noreferrer nofollow',
      }),
    },
    exclusiveFilter(frame) {
      // Drop images whose src was stripped by the scheme filter (ex-tracking pixels).
      return frame.tag === 'img' && !frame.attribs.src;
    },
  });
}
