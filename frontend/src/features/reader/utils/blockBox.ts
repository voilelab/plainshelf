export interface BlockBox {
  height: number;
  marginTop: number;
  marginBottom: number;
}

type Edge = 'Top' | 'Bottom';

function px(value: string): number {
  return Number.parseFloat(value) || 0;
}

function edgeChild(el: Element, edge: Edge): Element | null {
  const nodes = Array.from(el.childNodes).filter(
    (node) => node instanceof Element || (node instanceof Text && node.data.trim() !== '')
  );
  const node = edge === 'Top' ? nodes[0] : nodes[nodes.length - 1];
  return node instanceof Element ? node : null;
}

function collapsedMargin(wrapper: Element, edge: Edge): number {
  let margin = 0;
  for (let el = edgeChild(wrapper, edge); el; el = edgeChild(el, edge)) {
    const style = getComputedStyle(el);
    if (style.display.startsWith('inline')) break;
    margin = Math.max(margin, px(style[`margin${edge}`]));
    const passesMarginThrough =
      (style.display === 'block' || style.display === 'list-item') &&
      (style.overflowY === 'visible' || style.overflowY === '') &&
      px(style[`padding${edge}`]) === 0 &&
      px(style[`border${edge}Width`]) === 0;
    if (!passesMarginThrough) break;
  }
  return margin;
}

export function measureBlockBox(wrapper: HTMLElement): BlockBox | null {
  if (wrapper.offsetHeight <= 0) return null;
  return {
    height: px(getComputedStyle(wrapper).height) || wrapper.offsetHeight,
    marginTop: collapsedMargin(wrapper, 'Top'),
    marginBottom: collapsedMargin(wrapper, 'Bottom')
  };
}
