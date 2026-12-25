const OUTSIDE_URL = /^\s*(?:[a-z][a-z\d+.-]*:|\/\/)/i;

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

function keepOnlyBookLinks(doc: Document): void {
  for (const link of doc.querySelectorAll('a, area')) {
    link.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
    if (link.localName === 'area' || OUTSIDE_URL.test(link.getAttribute('href') ?? '')) link.removeAttribute('href');
  }
}

export function cleanSectionHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const element of doc.querySelectorAll('iframe, frame, template')) element.remove();
  keepOnlyStylesheetLinks(doc);
  keepOnlyBookLinks(doc);
  return doc.documentElement.outerHTML;
}

function deliversEventsToParent(doc: Document): boolean {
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
