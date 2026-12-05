/* Each renderer projects the shared stage state into one audience, print or presenter view. */
(() => {
  'use strict';
  const views = new WeakMap();
  const scenes = window.TeachingScenes ||= {};
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function animateIn(el, options) {
    if (options.instant || options.summary || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.getAnimations().forEach(animation => animation.cancel());
    el.animate([{opacity:.2, transform:'translateY(5px)'}, {opacity:1, transform:'none'}],
               {duration:240, easing:'ease-out'});
  }
  function register(type, build) {
    scenes[type] = {render(host, model, state, options = {}) {
      let view = views.get(host);
      if (!view || view.model !== model || view.root.parentNode !== host) {
        const root = node('div', 'day-scene day-' + type);
        host.replaceChildren(root);
        view = {root, model, update:build(root, model, options)};
        views.set(host, view);
      }
      view.root.classList.toggle('day-summary', !!options.summary);
      view.root.classList.toggle('day-instant', !!options.instant);
      view.update(state, options);
    }};
  }
  function tableFrame(parent, headers) {
    const table = node('table', 'day-table');
    const header = table.createTHead().insertRow();
    for (const title of headers) {
      const cell = node('th', '', title);
      cell.scope = 'col';
      header.append(cell);
    }
    parent.append(table);
    return {header, body:table.createTBody()};
  }
  register('focus', (root, model, options) => {
    const {body} = tableFrame(root, model.headers);
    const interactive = options.interactive !== false && !options.summary;
    const rows = model.rows.map((data, row) => {
      const el = body.insertRow();
      const label = node('th', 'day-row-label');
      label.scope = 'row';
      let button;
      if (interactive) {
        button = node('button', 'day-row-button', data[0]);
        button.type = 'button';
        button.dataset.focusRow = row;
        button.setAttribute('aria-label', '聚焦' + data[0]);
        label.append(button);
        el.classList.add('day-clickable');
        el.addEventListener('click', () => root.dispatchEvent(new CustomEvent('scene-action',
          {bubbles:true, detail:{type:'focus-row', row}})));
      } else {
        label.textContent = data[0];
      }
      el.append(label, ...data.slice(1).map(text => node('td', '', text)));
      return {el, button};
    });
    return state => {
      const row = state.selection == null ? model.stages[state.stage].row : Number(state.selection);
      root.classList.toggle('day-has-focus', Number.isInteger(row));
      rows.forEach(({el, button}, i) => {
        el.classList.toggle('day-selected', i === row);
        button?.setAttribute('aria-pressed', String(i === row));
      });
    };
  });
  register('compare', (root, model, opts) => {
    const print = !!opts.summary;
    const {header, body} = tableFrame(root, print ? model.headers : model.headers.slice(0, 2));
    const rows = model.rows.map(([field, before, after]) => {
      const row = body.insertRow();
      const name = node('th', '', field);
      name.scope = 'row';
      row.append(name);
      const old = node('span', 'day-old', before);
      const value = node('span', 'day-value', before);
      const cell = row.insertCell();
      if (print) {
        cell.textContent = before;
        row.insertCell().textContent = after;
      } else {
        cell.append(value, old);
      }
      return {row, old, value, before, after};
    });
    return (state, options) => {
      const revised = print || state.stage === 1;
      if (!print) header.cells[1].textContent = model.headers[revised ? 2 : 1];
      rows.forEach(({row, old, value, before, after}) => {
        const changed = before !== after;
        row.classList.toggle('day-changed', changed && revised);
        if (print) return;
        old.hidden = !(changed && revised);
        const current = revised ? after : before;
        if (value.textContent !== current) {
          value.textContent = current;
          animateIn(value, options);
        }
      });
    };
  });
  register('walkthrough', (root, model) => {
    const list = node('ol', 'day-walk-list');
    root.append(list);
    const items = model.items.map(item => {
      const row = node('li', 'day-walk-item');
      const title = node('h2', 'day-walk-title', item.title);
      const detail = node('div', 'day-walk-detail');
      detail.append(node('p', '', item.body));
      if (item.src) {
        const image = node('img', 'day-step-image');
        image.alt = item.alt;
        image.src = item.src;
        detail.append(image);
      }
      row.append(title, detail);
      list.append(row);
      return {row, detail};
    });
    return (state, options) => {
      items.forEach(({row, detail}, i) => {
        const show = options.summary || i + 1 === state.stage;
        row.classList.toggle('day-current', !options.summary && show);
        const wasHidden = detail.hidden;
        detail.hidden = !show;
        if (show && wasHidden) animateIn(detail, options);
      });
    };
  });
  register('reveal', (root, model) => {
    const quote = node('blockquote', 'day-material');
    const at = model.material.indexOf(model.evidence);
    const evidence = node('span', 'day-evidence', model.evidence);
    quote.append(document.createTextNode(model.material.slice(0,at)), evidence,
                 document.createTextNode(model.material.slice(at + model.evidence.length)));
    const result = node('section', 'day-answer');
    root.append(quote, result);
    return (state, options) => {
      const revealed = options.summary || state.stage === 1;
      evidence.classList.toggle('day-marked', revealed);
      if (revealed && !result.hasChildNodes()) {
        result.append(node('strong', 'day-answer-title', model.answer));
        if (model.explanation) result.append(node('p', '', model.explanation));
        animateIn(result, options);
      } else if (!revealed) result.replaceChildren();
      result.hidden = !revealed;
    };
  });
  const svgNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  }
  function rectFor(region, size) {
    return {x:region.x*size.w, y:region.y*size.h, w:region.w*size.w, h:region.h*size.h};
  }
  function cameraFor(area, size, aspect) {
    const width = Math.min(size.w, Math.max(area.w * 1.14, area.h * aspect * 1.14, size.w * .17));
    const height = Math.min(size.h, Math.max(width / aspect, area.h * 1.14));
    const x = Math.max(0, Math.min(size.w - width, area.x + area.w / 2 - width / 2));
    const y = Math.max(0, Math.min(size.h - height, area.y + area.h / 2 - height / 2));
    return [x, y, width, height];
  }
  function imageView(model, mini) {
    const picture = svg('svg', {class:mini ? 'day-map' : 'day-camera', role:'img',
      'aria-label':mini ? '全图中的位置' : model.alt, preserveAspectRatio:'xMidYMid meet'});
    const source = svg('image', {href:model.src,x:0,y:0,width:1,height:1,preserveAspectRatio:'none'});
    picture.append(source);
    const marks = model.regions.map(region => {
      const rect = svg('rect', {class:'day-region', 'vector-effect':'non-scaling-stroke'});
      picture.append(rect);
      return rect;
    });
    return {picture, source, marks};
  }
  register('zoom', (root, model) => {
    const main = imageView(model, false);
    const side = node('aside', 'day-zoom-aside');
    const heading = node('h2', 'day-zoom-heading');
    const detail = node('p', 'day-zoom-detail');
    const regionList = node('ul', 'day-region-list');
    const mini = imageView(model, true);
    const figure = node('figure', 'day-map-box');
    figure.append(mini.picture, node('figcaption', '', '全图位置'));
    side.append(heading, detail, regionList, figure);
    root.append(main.picture, side);
    let size, state, options, camera, frame;
    const preload = new Image();
    function applyCamera(next, moving) {
      cancelAnimationFrame(frame);
      if (!camera || !moving) {
        camera = next;
        main.picture.setAttribute('viewBox', camera.join(' '));
        return;
      }
      const from = camera;
      const start = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - start) / 320);
        const progress = t*t*(3-2*t);
        camera = from.map((n,i) => n + (next[i] - n) * progress);
        main.picture.setAttribute('viewBox', camera.join(' '));
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    function updateCamera(moving) {
      if (!size || !state) return;
      const index = options.summary ? -1 : state.stage - 1;
      const region = model.regions[index];
      const fullView = [0,0,size.w,size.h];
      const aspect = (main.picture.clientWidth || 820) / (main.picture.clientHeight || 365);
      applyCamera(region ? cameraFor(rectFor(region,size),size,aspect) : fullView, moving);
      mini.picture.setAttribute('viewBox', fullView.join(' '));
      for (const view of [main, mini]) {
        view.source.setAttribute('width', size.w);
        view.source.setAttribute('height', size.h);
        view.marks.forEach((rect,i) => {
          const bounds = rectFor(model.regions[i],size);
          for (const [key,value] of Object.entries({x:bounds.x,y:bounds.y,width:bounds.w,height:bounds.h})) {
            rect.setAttribute(key,value);
          }
          rect.style.display = (region ? i===index : options.summary) ? '' : 'none';
        });
      }
    }
    preload.onload = () => {
      size = {w:preload.naturalWidth, h:preload.naturalHeight};
      updateCamera(false);
    };
    preload.src = model.src;
    return (nextState, nextOptions) => {
      const changed = state && nextState.stage !== state.stage;
      state = nextState;
      options = nextOptions;
      const region = !options.summary && model.regions[state.stage - 1];
      heading.textContent = region ? region.label : options.summary ? '操作要点' : '查看位置';
      detail.textContent = region?.detail || '';
      detail.hidden = !region?.detail;
      regionList.hidden = !!region;
      if (!region) {
        regionList.replaceChildren(...model.regions.map(r => {
          const entry = node('li', '', r.label);
          if (options.summary && r.detail) entry.append(node('span', 'day-region-detail',r.detail));
          return entry;
        }));
      }
      figure.hidden = !region;
      updateCamera(changed && !options.instant && !options.summary &&
                   !matchMedia('(prefers-reduced-motion: reduce)').matches);
    };
  });
})();
