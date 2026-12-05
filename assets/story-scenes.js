/* The scene state owns the result of each gesture; motion only interpolates it. */
(() => {
  'use strict';
  const scenes = window.TeachingScenes ||= {};
  const views = new WeakMap();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function register(type, build) {
    scenes[type] = {render(host, model, state, options = {}) {
      let view = views.get(host);
      if (!view || view.model !== model || view.root.parentNode !== host) {
        const root = node('section', 'story-scene story-' + type);
        host.replaceChildren(root);
        view = {root, model, update:build(root, model)};
        views.set(host, view);
      }
      const instant = Boolean(options.summary || options.instant || reduced.matches);
      view.root.classList.toggle('story-instant', instant);
      view.root.classList.toggle('story-summary', !!options.summary);
      view.update(state.stage, instant, !!options.summary);
    }};
  }

  register('decision', (root, model) => {
    const analysis = node('div', 'story-analysis');
    if (model.metric) {
      const meter = node('div', 'story-figure');
      const value = node('span', 'story-figure-value', model.metric.value);
      value.dataset.carryValue = model.metric.value;
      value.dataset.carryLabel = model.metric.label;
      meter.append(node('p', 'story-figure-label', model.metric.label), value);
      analysis.append(meter);
    }
    const reasons = node('ul', 'story-reasons');
    for (const item of model.items) {
      const row = node('li', 'story-reason');
      row.append(node('h2', '', item.title), node('p', '', item.body));
      reasons.append(row);
    }
    analysis.append(reasons);
    const takeaway = node('section', 'story-takeaway');
    takeaway.append(node('p', 'story-takeaway-label', '决定'), node('h2', 'story-takeaway-text', model.takeaway));
    root.append(analysis, takeaway);
    return (stage, instant, summary) => {
      const alone = stage === 1 && !summary;
      root.dataset.phase = alone ? '1' : '0';
      analysis.setAttribute('aria-hidden', String(alone));
    };
  });

  function documentIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'story-document');
    svg.setAttribute('viewBox', '0 0 112 128');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const parts = [
      ['story-outline', 'M17 7H67L95 35V119H17Z'],
      ['story-fold', 'M67 7V35H95'],
      ['story-ink', 'M31 49H73M31 61H61'],
      ['story-checkmark', 'M33 87l13 13 30-30']
    ];
    for (const [cls, points] of parts) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('class', cls);
      path.setAttribute('d', points);
      path.setAttribute('pathLength', '1');
      svg.append(path);
    }
    return svg;
  }

  register('checklist', (root, model) => {
    const focus = model.items.findIndex(item => item.title === model.focus);
    const next = model.items[focus + 1];
    const panel = node('div', 'story-file-panel');
    const hero = node('div', 'story-hero-slot');
    const icon = documentIcon();
    hero.append(icon);
    const status = node('p', 'story-file-status');
    status.setAttribute('aria-live', 'polite');
    const nextDetail = node('div', 'story-next-detail');
    nextDetail.append(node('p', 'story-next-caption', next ? '下一步' : '已完成'),
                      node('h2', '', next ? next.title : model.focus));
    if (next) nextDetail.append(node('p', 'story-next-body', next.body));
    panel.append(hero, status, nextDetail);
    const list = node('ol', 'story-check-list');
    let dock;
    const rows = model.items.map((item, i) => {
      const row = node('li', 'story-check-item');
      const index = node('span', 'story-row-index', String(i + 1).padStart(2, '0'));
      index.setAttribute('aria-hidden', 'true');
      const text = node('div', 'story-row-copy');
      const title = node('h2', 'story-row-title', item.title);
      if (i === focus) {
        dock = node('span', 'story-dock');
        title.append(dock);
      }
      const body = node('p', '', item.body);
      text.append(title, body);
      row.append(index, text);
      list.append(row);
      return {row, title};
    });
    root.append(panel, list);

    function placeIcon(slot, instant) {
      if (icon.parentNode === slot) return;
      const from = icon.getBoundingClientRect();
      icon.getAnimations().forEach(animation => animation.cancel());
      slot.append(icon);
      if (instant || from.width === 0 || !root.offsetWidth) return;
      const to = icon.getBoundingClientRect();
      const scale = root.getBoundingClientRect().width / root.offsetWidth;
      if (!to.width || !scale) return;
      const x = (from.left - to.left) / scale, y = (from.top - to.top) / scale;
      icon.animate([
        {transform:'translate('+x+'px,'+y+'px) scale('+from.width/to.width+')'},
        {transform:'none'}
      ], {duration:320, easing:'cubic-bezier(.25,.78,.26,1)'});
    }

    return (stage, instant, summary) => {
      const old = root.dataset.phase;
      const phase = summary ? 2 : stage;
      const slot = phase === 2 ? dock : hero;
      if (instant) {
        icon.getAnimations({subtree:true}).forEach(animation => animation.cancel());
      } else if (phase !== 0) {
        icon.querySelectorAll('.story-outline,.story-fold,.story-ink').forEach(el =>
          el.getAnimations().forEach(animation => animation.cancel()));
      }
      root.dataset.phase = String(phase);
      root.dataset.checked = String(phase > 0);
      placeIcon(slot, instant);
      status.textContent = phase === 0 ? '待核对' : '已核对';
      rows.forEach(({row, title}, i) => {
        if (!summary && i === (phase === 2 && next ? focus + 1 : focus)) row.setAttribute('aria-current', 'step');
        else row.removeAttribute('aria-current');
        if (i === focus) title.setAttribute('aria-label', model.focus + (phase > 0 ? '，已核对' : '，待核对'));
      });
      if (old !== undefined && old !== String(phase) && old !== '2' && phase !== 2 && !instant) {
        const mark = icon.querySelector('.story-checkmark');
        mark.getAnimations().forEach(animation => animation.cancel());
        mark.animate([{strokeDashoffset:phase ? '1' : '0',opacity:1}, {strokeDashoffset:phase ? '0' : '1',opacity:phase ? 1 : 0}],
                     {duration:190, easing:'ease-out'});
      }
    };
  });

  document.addEventListener('slide-enter', event => {
    if (!event.detail?.animate || reduced.matches) return;
    const icon = event.target.querySelector('.scene-live .story-checklist[data-phase="0"] .story-document');
    if (!icon) return;
    for (const [cls, delay, duration] of [['story-outline',0,240],['story-fold',80,140],['story-ink',130,130]]) {
      const path = icon.querySelector('.' + cls);
      path.getAnimations().forEach(animation => animation.cancel());
      path.animate([{strokeDashoffset:'1'},{strokeDashoffset:'0'}],
                   {delay, duration, fill:'backwards', easing:'ease-out'});
    }
  });
})();
