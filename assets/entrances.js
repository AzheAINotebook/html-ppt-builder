/* Presentation state stays with the deck. Only the travel to that state is animated. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const printing = matchMedia('print');
  const scenes = window.TeachingScenes ||= {};
  const views = new WeakMap();
  const running = new Set();
  const curves = 'cubic-bezier(.18,.72,.22,1)';
  const paths = {
    message: '<path d="M10 12h35v25H25l-9 8v-8h-6z"/><path class="en-icon-detail" d="M18 21h18m-18 7h11"/>',
    layers: '<path d="m6 21 22-12 22 12-22 12z"/><path class="en-icon-detail" d="m8 29 20 11 20-11M8 36l20 11 20-11"/>',
    package: '<path d="m8 18 20-10 20 10v22L28 50 8 40zm0 0 20 10 20-10M28 28v22"/><path class="en-icon-detail" d="m18 13 19 10v8"/>',
    chart: '<path d="M10 9v36h38M18 38v-9m11 9V23m11 15V17"/><path class="en-icon-detail" d="m15 21 10-8 7 3 12-8"/>',
    people: '<circle cx="23" cy="20" r="7"/><path d="M8 43c1-10 7-14 15-14s14 4 15 14z"/><path class="en-icon-detail" d="M36 14a7 7 0 0 1 0 13m3 4c5 1 9 5 10 11"/>',
    clock: '<circle cx="28" cy="28" r="20"/><path class="en-icon-detail" d="M28 15v14l9 6"/>',
    document: '<path d="M13 6h20l11 11v33H13zm20 0v11h11"/><path class="en-icon-detail" d="M20 26h17M20 33h17m-17 7h9"/>',
    shield: '<path d="m28 7 18 7v13c0 11-8 18-18 23-10-5-18-12-18-23V14z"/><path class="en-icon-detail" d="m20 28 6 6 11-12"/>',
    search: '<circle cx="23" cy="23" r="15"/><path class="en-icon-detail" d="m34 34 14 14"/>',
    tool: '<path d="M45 8a13 13 0 0 0-17 16L10 42a4 4 0 0 0 6 6l18-18a13 13 0 0 0 16-17l-9 9-7-2-2-7z"/><circle class="en-icon-detail" cx="14" cy="44" r="1.3"/>',
    check: '<circle cx="28" cy="28" r="20"/><path class="en-icon-detail" d="m17 28 7 7 15-16"/>',
    target: '<circle cx="28" cy="28" r="20"/><circle cx="28" cy="28" r="12"/><circle class="en-icon-detail" cx="28" cy="28" r="4"/>',
    grid: '<path d="M9 9h15v15H9zm23 0h15v15H32zM9 32h15v15H9z"/><path class="en-icon-detail" d="M32 32h15v15H32z"/>'
  };
  const byTitle = [
    [/维修|报修|检修|修理/,'tool'], [/核对|确认|验收|检查/,'check'],
    [/咨询|沟通|客服|接待|支持|联系/,'message'], [/交付|物流|配送|仓储|货物/,'package'],
    [/方案|配置|组合|架构/,'layers'], [/报表|数据|统计|分析/,'chart'],
    [/团队|协作|成员|人员|回访/,'people'], [/周期|进度|时间|安排/,'clock'],
    [/安全|保障|风控|合规/,'shield'], [/查询|检索|搜索|调研/,'search'],
    [/目标|指标|定位/,'target'], [/资料|文件|文档|合同/,'document']
  ];
  function icon(item) {
    const requested = item.icon === 'tools' ? 'tool' : item.icon;
    const name = Object.hasOwn(paths,requested) ? requested :
      byTitle.find(([pattern])=>pattern.test(item.title))?.[1] || 'grid';
    return '<svg class="entrance-glyph" data-icon="'+name+'" viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+paths[name]+'</svg>';
  }
  function effect(el, frames, timing) {
    const a = el.animate(frames, {easing: curves, fill:'backwards', ...timing});
    running.add(a);
    a.onfinish = a.oncancel = () => running.delete(a);
  }
  function cancel(root) {
    for (const a of running) {
      if (!root || root.contains(a.effect.target)) {
        a.cancel(); running.delete(a);
      }
    }
  }
  function canAnimate() {
    return !reduced.matches && !printing.matches && !document.hidden && typeof Element.prototype.animate==='function';
  }
  function chapter(article, {animate=true}={}) {
    if (article?.dataset.entrance!=='chapter') return;
    cancel(article);
    if (!animate || !canAnimate() || article.hidden) return;
    const rule=article.querySelector('.entrance-rule');
    const title=article.querySelector('.entrance-title');
    const subtitle=article.querySelector(':scope > .subtitle');
    effect(rule, [{transform:'scaleX(0)'},{transform:'scaleX(1)'}], {duration:180});
    // Subtract the translation at the lower clipping edge so the baseline stays fixed.
    effect(title,[{transform:'translateY(.65em)',clipPath:'inset(0 0 .65em 0)',opacity:0},
                  {transform:'none',clipPath:'inset(0)',opacity:1}],{delay:80,duration:350});
    if (subtitle) effect(subtitle,[{opacity:0},{opacity:1}],{delay:260,duration:200});
  }
  scenes['icon-group'] = {render(host, model, state, opts={}) {
    let view=views.get(host);
    if (!view || view.model!==model || view.root.parentNode!==host) {
      const group=document.createElement('ul');
      group.className='entrance-group';
      const count=model.items.length;
      group.style.setProperty('--en-columns',String(count<=4 ? count : Math.min(4,Math.ceil(count/2))));
      if (count>4) group.classList.add('entrance-compact');
      for (const item of model.items) {
        const li=document.createElement('li');
        li.className='entrance-item';
        li.innerHTML=icon(item);
        const title=document.createElement('h2');
        title.textContent=item.title;
        li.append(title);
        if (item.body) {
          const details=document.createElement('p');
          details.textContent=item.body;
          li.append(details);
        }
        group.append(li);
      }
      host.replaceChildren(group);
      view={model,root:group};
      views.set(host,view);
    }
    const group=view.root;
    const phase=opts.summary ? '1' : String(state.stage);
    const changed=group.dataset.phase!==phase;
    if (opts.instant || changed) cancel(group);
    group.dataset.phase=phase;
    group.setAttribute('aria-hidden',String(phase==='0'));
    if (changed && phase==='1' && !opts.instant && !opts.summary && canAnimate()) {
      [...group.children].forEach((card,i)=>effect(card,
        [{opacity:0,transform:'translateY(17px)'},{opacity:1,transform:'none'}],
        {delay:i*60,duration:290}));
    }
  }};
  document.addEventListener('slide-enter', e=>chapter(e.target,e.detail));
  addEventListener('beforeprint',()=>cancel());
  reduced.addEventListener('change',()=>{if(reduced.matches)cancel();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  window.TeachingEntrances={chapter,icon,cancel};
})();
