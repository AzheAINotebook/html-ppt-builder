/* Data-driven teaching scenes. The shared player owns stops and live position. */
(() => {
  'use strict';
  const scenes = window.TeachingScenes ||= {};
  const views = new WeakMap();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const svgNS = 'http://www.w3.org/2000/svg';
  const W = 1080, H = 249;
  const plot = {left: 78, right: 1036, top: 22, base: 198};
  const span = plot.right - plot.left;
  const decimal = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2});
  const low = new Intl.NumberFormat('zh-CN', {maximumSignificantDigits: 3});
  const integer = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 0});

  function format(n) {
    if (Math.abs(n) >= 1e12) return n.toExponential(2);
    return Math.abs(n) > 0 && Math.abs(n) < 1 ? low.format(n) : decimal.format(n);
  }
  function html(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function svg(tag, attributes, text) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function sceneRoot(host, model, summary, initialize) {
    let view = views.get(host);
    if (!view || view.model !== model || view.summary !== summary || view.root.parentNode !== host) {
      const root = html('div', 'cnd-scene');
      host.replaceChildren(root);
      view = {root, model, summary, ...initialize(root, model)};
      views.set(host, view);
    }
    return view;
  }
  function bindPlot() {
    return svg('svg', {class:'cnd-chart', viewBox:`0 0 ${W} ${H}`, role:'img'});
  }
  function grid(surface) {
    const labels = [];
    for (let i = 0; i <= 2; i++) {
      const y = plot.base - i * (plot.base - plot.top) / 2;
      const label = svg('text', {x: plot.left - 12, y: y + 5, 'text-anchor':'end', class:'cnd-axis'});
      surface.append(svg('line', {x1: plot.left, x2: plot.right, y1:y, y2:y, class:'cnd-grid'}), label);
      labels.push(label);
    }
    return labels;
  }
  function center(index, count) { return plot.left + span * (index + .5) / count; }
  function addTextRow(root, text, cls = '') {
    const el = html('div', 'cnd-reading ' + cls, text);
    root.append(el);
    return el;
  }
  function fullSummary(root, cells, cols) {
    const list = html('dl', 'cnd-summary');
    list.style.setProperty('--cnd-cols', cols);
    cells.forEach(([name,value]) => {
      const cell = html('div', 'cnd-summary-cell');
      cell.append(html('dt', '', name), html('dd', '', value));
      list.append(cell);
    });
    root.append(list);
  }

  function growthChart(root, model) {
    const reading = addTextRow(root, '');
    const label = html('span','cnd-grow-name',`第 ${model.periods} 期`);
    const total = html('strong', 'cnd-total');
    const rateCaption = html('span', 'cnd-rate');
    reading.append(label, total, html('span', 'cnd-unit', model.unit), rateCaption);
    const chart = bindPlot(), ticks = grid(chart), bars = [], dots = [];
    const barWidth = Math.min(85, span/model.periods*.57);
    for (let i = 0; i < model.periods; i++) {
      const x = center(i,model.periods);
      const bar = svg('rect', {x:x-barWidth/2, width:barWidth, class:'cnd-grow-bar'});
      bar.append(svg('title', {}));
      bars.push(bar);
      chart.append(bar);
      if (i === 0 || i === model.periods - 1 || model.periods <= 12) {
        chart.append(svg('text', {x,y:229,'text-anchor':'middle',class:'cnd-axis'},String(i+1)));
      }
      dots.push(svg('circle', {cx:x,r:model.periods>16?2.6:3.7,class:'cnd-tip'}));
    }
    const trace = svg('polyline', {fill:'none',class:'cnd-trace'});
    chart.append(trace, ...dots);
    root.append(chart);
    return {total, rateCaption, chart, ticks, bars, dots, trace, value:null, stage:null, animation:0};
  }
  function numbers(model, position) {
    const rate = model.rateMin + (model.rateMax - model.rateMin) * position / 100;
    const values = Array.from({length:model.periods}, (_,i) => model.start * (1+rate/100)**i);
    return {rate, values};
  }
  function growthValue(value, unit) {
    // A forecast of people or orders is read in whole units. Monetary units retain decimals.
    if (/^(人|位|户|个|件|份|单|台|笔|人次|次)$/.test(unit) && Math.abs(value) < 1e12) {
      return integer.format(value);
    }
    return format(value);
  }
  function updateGrowth(view, position) {
    const model = view.model, {rate, values} = numbers(model, position);
    const last = values[values.length - 1], coords = [];
    view.value = position;
    view.total.textContent = growthValue(last,model.unit);
    view.rateCaption.textContent = `首期 ${format(model.start)} ${model.unit}　·　每期增长 ${format(rate)}%`;
    view.chart.setAttribute('aria-label', `第 1 期 ${format(model.start)}，第 ${model.periods} 期 ${growthValue(last,model.unit)} ${model.unit}，每期增长 ${format(rate)}%`);
    view.ticks.forEach((el,i)=>el.textContent = growthValue(last*(i/2),model.unit));
    values.forEach((v,i) => {
      const h = (plot.base-plot.top) * (v/last);
      const y = plot.base - h;
      coords.push(`${center(i,model.periods)},${y}`);
      view.bars[i].setAttribute('y',y);
      view.bars[i].setAttribute('height',h);
      view.bars[i].firstChild.textContent = `第 ${i+1} 期 · ${growthValue(v,model.unit)} ${model.unit}`;
      view.dots[i].setAttribute('cy',y);
    });
    view.trace.setAttribute('points',coords.join(' '));
  }
  scenes['growth-series'] = { render(host, model, state, opts = {}) {
    const position = state.position, summary = Boolean(opts.summary);
    if (summary) {
      const {rate,values} = numbers(model,position);
      const root = html('div','cnd-scene');
      addTextRow(root, `每期增长 ${format(rate)}%　·　${model.periods} 期　·　单位 ${model.unit}`);
      fullSummary(root, values.map((v,i)=>[`第 ${i+1} 期`,growthValue(v,model.unit)]), Math.min(model.periods, 6));
      host.replaceChildren(root);
      return;
    }
    const view = sceneRoot(host,model,false,growthChart);
    if (view.target === position && view.stage === state.stage && !opts.instant) return;
    cancelAnimationFrame(view.animation);
    const interpolate = view.value !== null && view.stage !== state.stage && !opts.instant && !reduceMotion.matches;
    view.stage = state.stage;
    view.target = position;
    if (!interpolate) {updateGrowth(view,position);return;}
    const from = view.value, start = performance.now();
    const advance = now => {
      const t = Math.min(1,(now-start)/260);
      updateGrowth(view,from+(position-from)*(1-(1-t)**3));
      if (t<1 && host.isConnected) view.animation=requestAnimationFrame(advance);
    };
    view.animation=requestAnimationFrame(advance);
  }};

  function shortened(text, length) {
    const chars = Array.from(text);
    return chars.length<=length ? text : chars.slice(0,length-1).join('')+'…';
  }
  function splitLayer(chart, model, values, cls, limit) {
    const group = svg('g',{class:'cnd-layer '+cls}), pts = [];
    const width = Math.min(92,span/model.categories.length*.53);
    values.forEach((v,i) => {
      const x = center(i,values.length), h = v/limit*(plot.base-plot.top), y = plot.base-h;
      const bar = svg('rect',{x:x-width/2,y,width,height:h,class:'cnd-series-bar'});
      bar.append(svg('title',{},`${model.categories[i]} · ${format(v)} ${model.unit}`));
      group.append(bar,svg('text',{x,y:y-7,'text-anchor':'middle',class:'cnd-point-value'},format(v)));
      pts.push(`${x},${y}`);
    });
    group.append(svg('polyline',{points:pts.join(' '),fill:'none',class:'cnd-series-line'}));
    chart.append(group);
    return group;
  }
  function splitChart(root, model) {
    const legend = addTextRow(root,'','cnd-legend');
    legend.append(html('span','cnd-old-label',model.beforeLabel),html('span','cnd-new-label',model.afterLabel),html('span','cnd-unit',`单位 ${model.unit}`));
    const chart = bindPlot(), ticks = grid(chart);
    chart.setAttribute('aria-label', `${model.beforeLabel}与${model.afterLabel}共用一组类别和纵轴`);
    const maximum = Math.max(...model.before,...model.after);
    const limit = maximum || 1;
    ticks.forEach((el,i)=>el.textContent = maximum>0 ? format(maximum*(i/2)) : (i===0?'0':''));
    const before = splitLayer(chart,model,model.before,'cnd-old',limit);
    const after = splitLayer(chart,model,model.after,'cnd-new',limit);
    model.categories.forEach((s,i)=>{
      const x = center(i,model.categories.length);
      const display = svg('text',{x,y:231,'text-anchor':'middle',class:'cnd-axis'},shortened(s,Math.max(4,Math.floor(span/model.categories.length/18))));
      display.append(svg('title',{},s));
      chart.append(display);
    });
    const handle = svg('g', {class:'cnd-handle','aria-hidden':'true'});
    handle.append(svg('rect',{x:-18,y:3,width:36,height:plot.base+5,class:'cnd-hit'}),
      svg('line',{x1:0,x2:0,y1:1,y2:plot.base+7,class:'cnd-divider'}),
      svg('circle',{cx:0,cy:112,r:15,class:'cnd-knob'}),
      svg('path',{d:'m-4 108-4 4 4 4m8-8 4 4-4 4',class:'cnd-arrows',fill:'none'}));
    chart.append(handle);
    root.append(chart);
    const view = {root,chart,handle,before,after,dragging:null,interactive:false,position:0};
    function report(e) {
      // SVG coordinates remain valid through projection scaling and pointer capture.
      const transform = chart.getScreenCTM();
      if (!transform) return;
      const point = new DOMPoint(e.clientX,e.clientY).matrixTransform(transform.inverse());
      const position = Math.round(100*Math.max(0,Math.min(1,(plot.right-point.x)/span)));
      if (position !== view.position) root.dispatchEvent(new CustomEvent('scene-action',{bubbles:true,detail:{type:'cinema-position',position}}));
    }
    handle.addEventListener('pointerdown',e=>{
      if (!view.interactive || !e.isPrimary || e.button!==0) return;
      e.preventDefault();view.dragging=e.pointerId;handle.setPointerCapture(e.pointerId);report(e);
    });
    handle.addEventListener('pointermove',e=>{if(view.dragging===e.pointerId) report(e)});
    handle.addEventListener('pointerup',e=>{
      if(view.dragging!==e.pointerId)return;
      report(e);view.dragging=null;
    });
    handle.addEventListener('lostpointercapture',()=>{view.dragging=null});
    handle.addEventListener('pointercancel',()=>{view.dragging=null});
    return {split:view};
  }
  scenes['split-reveal'] = {render(host, model, state, opts={}) {
    if (opts.summary) {
      const root=html('div','cnd-scene');
      addTextRow(root,`${model.beforeLabel} → ${model.afterLabel}　·　单位 ${model.unit}`);
      fullSummary(root,model.categories.map((name,i)=>[name,`${format(model.before[i])} → ${format(model.after[i])}`]),Math.min(model.categories.length,4));
      host.replaceChildren(root);
      return;
    }
    const view = sceneRoot(host,model,false,splitChart).split;
    view.interactive = opts.interactive!==false;
    view.position = state.position;
    const division = plot.right-span*state.position/100;
    // Clip against the SVG viewport. Neither data layer is rescaled when the divide moves.
    view.before.style.clipPath = `inset(0 ${100-division/W*100}% 0 0) view-box`;
    view.after.style.clipPath = `inset(0 0 0 ${division/W*100}%) view-box`;
    view.handle.setAttribute('transform',`translate(${division},0)`);
    view.handle.classList.toggle('cnd-readonly',!view.interactive);
  }};
})();
