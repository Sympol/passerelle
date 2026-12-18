// The design rules, measured on the page instead of trusted to the eye (docs/design/README.md, "Space").
// Runs in the browser: tools/layout-check.mjs injects it into each screen at each width. It can also be
// pasted in a console. It returns what breaks a rule; an empty list means the screen passes.
//
// - Every gap between two neighbouring boxes is on the scale: 0, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233.
// - Neighbours stacked in one column share their left edge, or sit clearly apart: never a few pixels off.
// - Nothing spills out of its container, except a bleed the container asks for with a negative margin.
// - What a card, a tile or a field holds sits as far from its bottom edge as from its top one, or in the golden ratio.
// - The page never scrolls sideways.
// It walks the flattened tree, so it sees inside the components' shadow roots and what their slots hold.
(() => {
  const SCALE = [0, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233];
  const TOLERANCE = 0.6;
  const onScale = (v) => SCALE.some((s) => Math.abs(v - s) <= TOLERANCE);
  const findings = [];
  const seen = new Set();

  const kids = (n) => {
    const out = [];
    for (const c of n.shadowRoot ? n.shadowRoot.children : n.children) {
      if (c.tagName === 'SLOT') {
        const assigned = c.assignedElements({ flatten: true });
        out.push(...(assigned.length ? assigned : [...c.children]));
      } else if (getComputedStyle(c).display === 'contents' && !c.shadowRoot) out.push(...kids(c));
      else out.push(c);
    }
    return out;
  };
  const label = (el) => {
    const parts = [];
    for (let e = el, i = 0; e && i < 4; i++) {
      parts.unshift(e.tagName.toLowerCase() + (e.id ? `#${e.id}` : '') + (e.classList.length ? `.${[...e.classList].join('.')}` : ''));
      e = e.parentElement ?? e.getRootNode().host;
    }
    return parts.join(' > ');
  };
  const report = (rule, el, detail) => {
    const key = `${rule}|${label(el)}|${detail}`;
    if (!seen.has(key)) seen.add(key) && findings.push({ rule, where: label(el), detail });
  };
  const paints = (cs) => cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none';
  // An empty box that paints nothing is not seen, even when it takes room: the room it takes is what we measure.
  const empty = (el, cs) => !el.shadowRoot && !el.children.length && !el.textContent.trim() && !paints(cs) && !['IMG', 'INPUT', 'CANVAS', 'VIDEO', 'IFRAME'].includes(el.tagName);
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || empty(el, cs)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // Where the eye sees a box start: its edge if it paints one (a fill, a border), else where its content starts.
  const seenLeft = (el) => {
    const cs = getComputedStyle(el);
    const left = el.getBoundingClientRect().left;
    const paints = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || parseFloat(cs.borderLeftWidth) > 0;
    return paints ? left : left + parseFloat(cs.paddingLeft);
  };
  // A pinned (sticky) box leaves its place as the page scrolls: its gaps are not measured.
  const inFlow = (el) => ['static', 'relative'].includes(getComputedStyle(el).position) && getComputedStyle(el).float === 'none';
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'svg', 'SVG', 'PATH', 'BR', 'OPTION']);

  const walk = (el) => {
    if (SKIP.has(el.tagName) || el instanceof SVGElement || !visible(el)) return;
    const cs = getComputedStyle(el);
    const children = kids(el).filter((c) => !(c instanceof SVGElement) && !SKIP.has(c.tagName) && visible(c));
    const flow = children.filter(inFlow).filter((c) => !getComputedStyle(c).display.startsWith('inline') || getComputedStyle(c).display === 'inline-block' || getComputedStyle(c).display === 'inline-flex' || getComputedStyle(c).display === 'inline-grid');
    const box = el.getBoundingClientRect();
    const clips = ['hidden', 'auto', 'scroll', 'clip'].includes(cs.overflowX);

    for (const c of children) {
      if (!inFlow(c) || clips) continue;
      const r = c.getBoundingClientRect();
      const bleed = -parseFloat(getComputedStyle(c).marginLeft) || 0;
      const out = Math.max(box.left - r.left - bleed, r.right - box.right - (-parseFloat(getComputedStyle(c).marginRight) || 0));
      if (out > TOLERANCE + 0.4) report('spills out', c, `${out.toFixed(1)}px past its container`);
    }

    // Words set on one baseline are spaced by the type (in em), not by the layout.
    if (cs.alignItems === 'baseline') return children.forEach(walk);
    const row = cs.display.includes('flex') && !cs.flexDirection.startsWith('column');
    for (let i = 0; i < flow.length; i++) {
      const b = flow[i].getBoundingClientRect();
      // The box above it: the lowest earlier neighbour that shares some of its width.
      let above = null;
      let aboveEl = null;
      for (let j = 0; j < i; j++) {
        const r = flow[j].getBoundingClientRect();
        if (r.bottom <= b.top + TOLERANCE && r.left < b.right && b.left < r.right && (!above || r.bottom > above.bottom)) [above, aboveEl] = [r, flow[j]];
      }
      if (above) {
        const gap = b.top - above.bottom;
        if (!onScale(gap)) report('gap off the scale', flow[i], `${gap.toFixed(1)}px above it`);
        const dl = Math.abs(seenLeft(aboveEl) - seenLeft(flow[i]));
        const centred = Math.abs(above.left + above.width / 2 - (b.left + b.width / 2)) <= TOLERANCE;
        if (dl > TOLERANCE + 0.4 && dl < 5 && !centred) report('almost aligned', flow[i], `left edge ${dl.toFixed(1)}px off the box above`);
      }
      // In a row, the gap the layout sets. A wider one is free space (an auto margin, space-between), not a gap.
      if (row && i > 0) {
        const a = flow[i - 1].getBoundingClientRect();
        const gap = b.left - a.right;
        if (gap >= -TOLERANCE && gap <= (parseFloat(cs.columnGap) || 0) + TOLERANCE && !onScale(gap)) report('gap off the scale', flow[i], `${gap.toFixed(1)}px left of it`);
      }
    }
    // A card, a tile, a field: what it holds sits as far from its bottom edge as from its top one, or in the golden ratio.
    if (paints(cs) && flow.length && !clips) {
      const top = Math.min(...flow.map((c) => c.getBoundingClientRect().top)) - box.top;
      const bottom = box.bottom - Math.max(...flow.map((c) => c.getBoundingClientRect().bottom));
      const golden = Math.min(top, bottom) > 0 && Math.abs(Math.max(top, bottom) / Math.min(top, bottom) - 1.618) < 0.05;
      if (top >= 0 && bottom >= 0 && Math.abs(top - bottom) > 1.5 && !golden) report('lopsided', el, `${top.toFixed(1)}px inside the top, ${bottom.toFixed(1)}px inside the bottom`);
    }
    for (const c of children) walk(c);
  };

  if (document.documentElement.scrollWidth > innerWidth + 0.5) findings.push({ rule: 'page scrolls sideways', where: 'html', detail: `${document.documentElement.scrollWidth}px wide at ${innerWidth}px` });
  walk(document.body);
  return findings;
})();
