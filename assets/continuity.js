/* The live page switches immediately. A short-lived, inert layer handles only its visual hand-off. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let active = null;

  function locate(article, carry, destination) {
    const endpoint = destination ? carry.target : carry.source;
    if (carry.kind === 'title' || carry.kind === 'image') {
      const block = article.querySelector('[data-source-block="'+endpoint.block+'"]');
      if (endpoint.type === 'image') return block?.querySelector('img');
      const heading = endpoint.type === 'heading' ? article.querySelector(':scope > h1')
        : block?.children[endpoint.item]?.querySelector('h2');
      return heading?.textContent.trim() === carry.value ? heading : null;
    }
    if (destination) {
      const matches = [...article.querySelectorAll('[data-carry-value]')].filter(el =>
        !el.closest('.scene-summary,[aria-hidden="true"],[hidden]') &&
        el.dataset.carryLabel === carry.label && el.textContent.trim() === carry.value);
      return matches.length === 1 ? matches[0] : null;
    }
    const {block, row, column} = carry.source;
    const selector = block == null ? '.table-wrap, .scene-live' : '[data-source-block="'+block+'"]';
    const cells = [];
    for (const host of article.querySelectorAll(selector)) {
      const tr = host.querySelector('table')?.tBodies[0]?.rows[row];
      if (tr?.cells[0]?.textContent.trim() === carry.label && tr.cells[column]?.textContent.trim() === carry.value)
        cells.push(tr.cells[column]);
    }
    return cells.length === 1 ? cells[0] : null;
  }

  function bounds(element) {
    if (!element || element.closest('[hidden],[aria-hidden="true"]') || getComputedStyle(element).visibility !== 'visible') return null;
    if (element instanceof HTMLImageElement) {
      if (!element.complete || !element.naturalWidth) return null;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      if (getComputedStyle(element).objectFit !== 'contain') return rect;
      const fit = Math.min(rect.width / element.naturalWidth, rect.height / element.naturalHeight);
      const w = element.naturalWidth * fit, h = element.naturalHeight * fit;
      return new DOMRect(rect.left+(rect.width-w)/2, rect.top+(rect.height-h)/2, w, h);
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    // Wrapped headings have different line breaks; switch them normally.
    if (element.matches('h1,h2') && range.getClientRects().length !== 1) return null;
    const rect = range.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
  }

  function capture(oldSlide, newSlide, article) {
    if (document.hidden || reduced.matches || matchMedia('print').matches || !Element.prototype.animate) return null;
    const backward = newSlide.carry?.to === oldSlide.id;
    const carry = backward ? newSlide.carry : oldSlide.carry;
    const source = locate(article, carry, backward);
    const start = bounds(source);
    if (!start) return null;
    const outgoing = article.cloneNode(true);
    outgoing.classList.add('continuity-outgoing');
    outgoing.removeAttribute('data-slide-id');
    outgoing.querySelectorAll('.scene-summary,.motion-summary,[id]').forEach(el => {
      if (el.matches('.scene-summary,.motion-summary')) el.remove();
      else el.removeAttribute('id');
    });
    locate(outgoing, carry, backward)?.classList.add('continuity-muted');
    return {carry, backward, start, outgoing, ink:getComputedStyle(source).color};
  }

  function cancel() {
    if (!active) return false;
    const {token, layer, target, animations} = active;
    active = null;
    token.onfinish = null;
    animations.forEach(animation => animation.cancel());
    target.classList.remove('continuity-muted');
    layer.parentElement?.classList.remove('continuity-active');
    layer.remove();
    return true;
  }

  function play(snapshot, article) {
    const {carry, backward, start, outgoing, ink} = snapshot;
    const target = locate(article, carry, !backward);
    const end = bounds(target);
    if (!end || document.hidden || reduced.matches) return;

    const stage = article.parentElement;
    const scale = stage.getBoundingClientRect().width / stage.offsetWidth;
    if (!(scale > 0)) return;
    const style = getComputedStyle(target);
    const layer = document.createElement('div');
    layer.className = 'continuity-layer';
    layer.inert = true;
    layer.setAttribute('aria-hidden','true');
    layer.style.transform = stage.style.transform;
    const image = carry.kind === 'image';
    const visual = document.createElement(image ? 'img' : 'span');
    visual.className = 'continuity-token';
    if (image) {
      visual.alt = '';
      visual.src = target.currentSrc || target.src;
      visual.style.width = end.width / scale + 'px';
      visual.style.height = end.height / scale + 'px';
    } else {
      visual.textContent = carry.value;
      for (const prop of ['fontFamily','fontWeight','fontStyle','fontSize','fontStretch','letterSpacing','fontVariantNumeric','color'])
        visual.style[prop] = style[prop];
    }
    layer.append(outgoing, visual);
    stage.parentElement.append(layer);

    // Align the glyph bounds, not the padded cell or the line box around the headline.
    const box = visual.getBoundingClientRect();
    let natural = box;
    if (!image) {
      const range = document.createRange();
      range.selectNodeContents(visual);
      natural = range.getBoundingClientRect();
    }
    const originX = (natural.left - box.left) / scale;
    const originY = (natural.top - box.top) / scale;
    visual.style.transformOrigin = originX+'px '+originY+'px';
    visual.style.left = (end.left-natural.left)/scale+'px';
    visual.style.top = (end.top-natural.top)/scale+'px';
    const x = (start.left-end.left)/scale, y = (start.top-end.top)/scale;
    const atStart = 'translate('+x+'px,'+y+'px) scale('+start.width/natural.width+','+start.height/natural.height+')';
    const atEnd = 'scale('+end.width/natural.width+','+end.height/natural.height+')';
    target.classList.add('continuity-muted');
    layer.parentElement.classList.add('continuity-active');
    const token = visual.animate([{transform:atStart,color:ink},{transform:atEnd,color:visual.style.color || ink}],
      {duration:400,easing:'cubic-bezier(.32,0,.18,1)',fill:'both'});
    const exit = outgoing.animate([{opacity:1},{opacity:0}], {duration:145,easing:'ease-in',fill:'both'});
    const enter = article.querySelector('.slide-body').animate([{opacity:0},{opacity:1}],
      {delay:240,duration:160,easing:'ease-out',fill:'both'});
    active = {layer,target,token,animations:[token,exit,enter]};
    token.onfinish = cancel;
  }

  reduced.addEventListener('change',cancel);
  matchMedia('print').addEventListener('change',cancel);
  document.addEventListener('visibilitychange',() => { if (document.hidden) cancel(); });
  addEventListener('beforeprint',cancel);
  addEventListener('resize',cancel);
  window.TeachingContinuity = {capture,play,cancel};
})();
