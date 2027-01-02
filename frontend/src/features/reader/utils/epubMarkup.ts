const OUTSIDE_URL = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

const SECTION_POLICY = [
  "default-src 'none'",
  'img-src data: blob:',
  "style-src 'unsafe-inline' blob:",
  'font-src data: blob:'
].join('; ');

export function ensureHead(doc: Document): void {
  const root = doc.documentElement;
  if (root.localName !== 'html' || doc.querySelector('head')) return;
  root.insertBefore(doc.createElementNS(root.namespaceURI, 'head'), root.firstChild);
}

function keepOnlyStylesheetLinks(doc: Document): void {
  for (const link of doc.querySelectorAll('link')) {
    const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('stylesheet') && !rel.includes('alternate')) link.setAttribute('rel', 'stylesheet');
    else link.remove();
  }
}

function leavesBook(href: string): boolean {
  // The URL parser drops these characters and reads a backslash as a slash: https://url.spec.whatwg.org/#url-parsing
  const parsed = href.replace(/^[\0-\x20]+|[\t\n\r]/g, '').replaceAll('\\', '/');
  return OUTSIDE_URL.test(parsed);
}

function keepOnlyBookLinks(doc: Document): void {
  for (const link of doc.querySelectorAll('a, area')) {
    link.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
    if (link.localName === 'area' || leavesBook(link.getAttribute('href') ?? '')) link.removeAttribute('href');
  }
}

function blockOutsideResources(doc: Document): void {
  const policy = doc.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = SECTION_POLICY;
  doc.head.prepend(policy);
}

export function cleanSectionHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const element of doc.querySelectorAll('iframe, frame, template')) element.remove();
  keepOnlyStylesheetLinks(doc);
  keepOnlyBookLinks(doc);
  blockOutsideResources(doc);
  return doc.documentElement.outerHTML;
}

export function deliversEventsToParent(doc: Document): boolean {
  let delivered = false;
  const probe = () => { delivered = true; };
  doc.addEventListener('plainshelf-probe', probe);
  doc.dispatchEvent(new Event('plainshelf-probe'));
  doc.removeEventListener('plainshelf-probe', probe);
  return delivered;
}

export function disableUnhandledLinks(doc: Document): void {
  // https://bugs.webkit.org/show_bug.cgi?id=218086: without allow-scripts, WebKitGTK 2.52 drops the parent's
  // listeners in the frame, so a link would navigate the frame away and leave it blank.
  if (deliversEventsToParent(doc)) return;
  for (const link of doc.querySelectorAll('a[href]')) link.removeAttribute('href');
}
