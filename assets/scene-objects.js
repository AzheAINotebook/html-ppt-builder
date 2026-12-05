/* Immutable content models; the shared deck controller owns all teaching state. */
(() => {
  'use strict';
  const views = new WeakMap();
  const svgNS = 'http://www.w3.org/2000/svg';
  const width = 1088;
  const height = 264;
  const colors = ['#087b69', '#a35432', '#386a9a', '#6e5883'];
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function svg(tag, attrs, text) {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function send(host, action) {
    host.dispatchEvent(new CustomEvent('scene-action', {bubbles:true, detail:action}));
  }
  function mayAnimate(opts) {
    return !opts.instant && !opts.summary && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function component(host, model, type, create) {
    let view = views.get(host);
    if (!view || view.model !== model || view.type !== type || view.shell.parentNode !== host) {
      const shell = node('div', 'tsx-scene tsx-' + type);
      host.replaceChildren(shell);
      view = Object.assign({shell, type, model}, create(shell));
      views.set(host, view);
    }
    return view;
  }
  function trackLegend(groups) {
    const legend = node('div', 'tsx-legend');
    groups.forEach((group, index) => {
      const item = node('span', 'tsx-origin');
      item.style.setProperty('--origin', colors[index % colors.length]);
      item.append(node('i'), document.createTextNode(group.label));
      legend.append(item);
    });
    return legend;
  }
  function groupCanvas(shell, host, model) {
    const top = node('div','tsx-top');
    const stageTitle = node('strong','tsx-stage-name');
    top.append(stageTitle, trackLegend(model.stages[0].groups));
    const picture = svg('svg', {class:'tsx-regroup-map', viewBox:'0 0 '+width+' '+height, role:'group', 'aria-label':'对象分组'});
    const backgrounds = svg('g', {'aria-hidden':'true'});
    const traces = svg('g', {'aria-hidden':'true', class:'tsx-traces'});
    const objects = svg('g', {});
    picture.append(backgrounds, traces, objects);
    const message = node('div','tsx-focus-line');
    shell.append(top, picture, message);
    const firstGroup = new Map();
    model.stages[0].groups.forEach((g,i) => g.members.forEach(id => firstGroup.set(id,i)));
    const tokens = new Map();
    for (const obj of model.objects) {
      const token = svg('g', {class:'tsx-token','data-object':obj.id,role:'button','aria-label':obj.label});
      token.style.setProperty('--origin', colors[(firstGroup.get(obj.id) || 0) % colors.length]);
      const plate = svg('rect',{x:0,y:0, height:37,rx:6,class:'tsx-plate'});
      const dot = svg('circle',{cx:14,cy:18.5,r:4,class:'tsx-token-dot'});
      const text = svg('text',{x:24,y:24.5,class:'tsx-token-label'},obj.label);
      token.append(plate, dot, text, svg('title',{},obj.detail||obj.label));
      function select() {
        if (token.getAttribute('tabindex') === '0') send(host,{type:'select',id:obj.id});
      }
      token.addEventListener('click', select);
      token.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault(); event.stopPropagation(); select();
        }
      });
      objects.append(token);
      tokens.set(obj.id,{token,plate,dot,text});
    }
    return {picture,stageTitle,backgrounds,traces,objects,tokens,message,locations:new Map(),index:-1};
  }
  function groupLayout(groups, objectMap) {
    const gap = 16;
    const available = width-(groups.length-1)*gap;
    const weights = groups.map(g=>Math.sqrt(Math.max(2,g.members.length)));
    const weightTotal = weights.reduce((a,b)=>a+b,0);
    let start = 0;
    return groups.map((group,i) => {
      const boxWidth = available*weights[i]/weightTotal;
      const room = boxWidth-32;
      const idealWidth = Math.max(95,...group.members.map(id => Math.min(190,27+objectMap.get(id).label.length*17)));
      const minColumns = Math.max(1,Math.ceil(group.members.length/4));
      const cols = Math.max(minColumns,Math.floor((room+8)/(idealWidth+8)),1);
      const cell = (room-(cols-1)*8)/cols;
      const result={group,start,boxWidth,cols,cell};
      start+=boxWidth+gap;
      return result;
    });
  }
  function assemblyLayout(groups,backgrounds){
    const [table,gallery]=groups;
    const headerWidth=Math.min(230,42+gallery.label.length*18);
    backgrounds.append(svg('rect',{x:1,y:2,width:width-2,height:63,rx:8,class:'tsx-bin'}),
      svg('text',{x:14,y:28,class:'tsx-gallery-title'},gallery.label),
      svg('text',{x:14,y:51,class:'tsx-gallery-total'},String(gallery.members.length)),
      svg('rect',{x:64,y:126,width:width-128,height:91,rx:45,class:'tsx-desk'}),
      svg('rect',{x:76,y:137,width:width-152,height:69,rx:34,class:'tsx-desk-inset'}),
      svg('text',{x:width/2,y:180,'text-anchor':'middle',class:'tsx-table-label'},table.label+'  ·  '+table.members.length));
    const gap=9;
    function row(group,start,span,count,top,secondY){
      const columns=Math.max(1,count),cell=Math.min(145,(span-(columns-1)*gap)/columns);
      return {group,cell,at(j){
        const rowIndex=Math.floor(j/columns);
        const rowCount=Math.min(columns,group.members.length-rowIndex*columns);
        const lead=start+(span-(rowCount*cell+(rowCount-1)*gap))/2;
        return {x:lead+(j%columns)*(cell+gap),y:rowIndex===0?top:secondY};
      }};
    }
    return [row(table,80,width-160,Math.ceil(table.members.length/2),88,218),
      row(gallery,headerWidth,width-headerWidth-12,gallery.members.length,15,15)];
  }
  function renderRegroup(host,model,state,opts={}) {
    const index = opts.summary ? model.summaryStage??model.stages.length-1 : state.stage;
    const stage = model.stages[index];
    const selected = opts.summary ? null : state.selection;
    const interactive = !opts.summary && opts.interactive!==false;
    const view = component(host,model,'regroup',shell=>groupCanvas(shell,host,model));
    if(view.index===index && view.selected===selected && view.interactive===interactive && view.summary===!!opts.summary)return;
    const animate = view.index>=0 && view.index!==index && mayAnimate(opts);
    const objectMap = new Map(model.objects.map(o=>[o.id,o]));
    view.stageTitle.textContent=stage.label;
    view.backgrounds.replaceChildren();
    const assembly=stage.layout==='assembly' && stage.groups.length===2;
    const layouts=assembly?assemblyLayout(stage.groups,view.backgrounds):groupLayout(stage.groups,objectMap);
    if (view.index!==index) view.traces.replaceChildren();
    view.shell.classList.toggle('tsx-tracking',!!selected);
    const locations = new Map();
    let selectionGroup;
    for (const {group,start,boxWidth,cols,cell,at} of layouts) {
      if(!assembly){
      const bg=svg('g',{transform:'translate('+start+' 0)'});
      bg.append(svg('rect',{x:0,y:1,width:boxWidth,height:height-2,rx:9,class:'tsx-bin'}),
        svg('text',{x:16,y:36,class:'tsx-bin-name'},group.label),
        svg('text',{x:boxWidth-17,y:38,'text-anchor':'end',class:'tsx-bin-count'},group.members.length),
        svg('line',{x1:16,y1:52,x2:boxWidth-16,y2:52,class:'tsx-bin-line'}));
      view.backgrounds.append(bg);
      }
      group.members.forEach((id,j) => {
        const obj=objectMap.get(id), e=view.tokens.get(id);
        const {x,y}=at?at(j):{x:start+16+(j%cols)*(cell+8), y:72+Math.floor(j/cols)*45};
        const previous=view.locations.get(id);
        const chosen=selected===id;
        if (chosen) selectionGroup=group;
        const font=Math.min(17,Math.max(12.5,(cell-30)/Math.max(1,obj.label.length)));
        e.plate.setAttribute('width',cell);
        e.text.style.fontSize=font+'px';
        if(index!==view.index || opts.instant) e.token.style.transition=animate?'transform 680ms cubic-bezier(.2,.72,.19,1)':'none';
        e.token.style.transform='translate('+x+'px,'+y+'px)';
        e.token.classList.toggle('tsx-chosen',chosen);
        e.token.setAttribute('aria-pressed',String(chosen));
        e.token.setAttribute('aria-label',obj.label+'，'+group.label);
        e.token.setAttribute('tabindex',interactive?'0':'-1');
        e.token.setAttribute('aria-disabled',String(!interactive));
        e.token.style.pointerEvents=interactive?'auto':'none';
        if (chosen && animate && previous && (previous.x!==x || previous.y!==y)) {
          const x0=previous.x+previous.cell/2, y0=previous.y+19;
          const x1=x+cell/2, y1=y+19;
          const trail=svg('path',{d:'M '+x0+' '+y0+' L '+x1+' '+y1,class:'tsx-trail'});
          view.traces.append(trail);
          if (trail.animate) trail.animate([{opacity:.8},{opacity:.8,offset:.45},{opacity:0}],{duration:1200,fill:'forwards'});
        }
        locations.set(id,{x,y,cell});
      });
    }
    const sel=objectMap.get(selected);
    view.message.replaceChildren();
    if (sel && selectionGroup) {
      view.message.append(node('strong', '',sel.label),node('span','tsx-status-group',selectionGroup.label));
      if(sel.detail)view.message.append(node('span','tsx-detail',sel.detail));
      if(interactive){
        const release=node('button','tsx-reset','取消追踪');
        release.type='button'; release.onclick=()=>send(host,{type:'select',id:selected});
        view.message.append(release);
      }
    } else {
      view.message.append(node('span','tsx-detail',opts.summary?(stage.summary||stage.label):'点选一个对象，可在切换分组时持续追踪。'));
    }
    view.locations=locations;view.index=index;view.selected=selected;view.interactive=interactive;view.summary=!!opts.summary;
  }

  function ancestry(nodeId,byId) {
    const path=[];
    for (let n=byId.get(nodeId);n;n=byId.get(n.parent))path.unshift(n);
    return path;
  }
  function atlasCanvas(shell,model) {
    const tools=node('div','tsx-atlas-tools'),crumbs=node('nav','tsx-crumbs'),up=node('button','tsx-back','← 返回上层');
    crumbs.setAttribute('aria-label','图中位置');
    up.type='button';tools.append(crumbs,up);
    const viewport=node('div','tsx-viewport');
    const locator=node('nav','tsx-locator');
    locator.setAttribute('aria-label','全景分支');
    const byId=new Map(model.nodes.map(n=>[n.id,n]));
    const children=new Map();
    model.nodes.forEach(n=>{if(!children.has(n.parent))children.set(n.parent,[]);children.get(n.parent).push(n);});
    shell.append(tools,viewport,locator);
    return {tools,crumbs,up,viewport,locator,byId,children,focus:null,level:null};
  }
  function atlasLevel(host,view,focus,interactive,summary,path) {
    const level=node('div','tsx-level'),heading=node('div','tsx-level-heading');
    heading.append(node('h3','tsx-level-title',focus.label),node('p','tsx-level-desc',focus.detail));
    level.append(heading);
    const nested=view.children.get(focus.id)||[];
    if(nested.length) {
      const map=node('div','tsx-atlas-grid');
      const columns=nested.length<=4?nested.length:Math.ceil(nested.length/2);
      map.style.setProperty('--atlas-cols',columns);
      map.classList.toggle('tsx-compact',nested.length>4);
      map.classList.toggle('tsx-flow',focus.layout==='flow' && nested.length>=2 && nested.length<=4);
      for(const child of nested) {
        const tile=node(interactive?'button':'div','tsx-tile');
        if(interactive)tile.type='button';
        tile.dataset.node=child.id;
        const childNodes=view.children.get(child.id)||[];
        const top=node('div','tsx-tile-head');
        top.append(node('strong','',child.label),node('span','tsx-drill','↗'));
        tile.append(top);
        if(childNodes.length) {
          const names=node('div','tsx-childlist');
          childNodes.slice(0,3).forEach(n=>names.append(node('span','',n.label)));
          if(childNodes.length>3)names.append(node('span','tsx-rest','另 '+(childNodes.length-3)+' 项'));
          tile.append(names);
        } else {
          tile.append(node('p','tsx-tile-desc',child.detail));
        }
        if(summary && path.some(n=>n.id===child.id))tile.classList.add('tsx-on-route');
        if(interactive)tile.onclick=()=>send(host,{type:'select',id:child.id});
        map.append(tile);
      }
      level.append(map);
    } else if(focus.items?.length) {
      const list=node('ul','tsx-evidence');
      for(const item of focus.items)list.append(node('li','',item));
      level.append(list);
    }
    return level;
  }
  function positionOf(outer,element) {
    const b=outer.getBoundingClientRect(), a=element?.getBoundingClientRect();
    if(!a || a.width<=0 || a.height<=0 || b.width<=0 || b.height<=0)return null;
    return {x:(a.left-b.left)/b.width*outer.clientWidth,y:(a.top-b.top)/b.height*outer.clientHeight,
      sx:a.width/b.width,sy:a.height/b.height};
  }
  function tileFor(level,id) {
    return [...level.querySelectorAll('.tsx-tile')].find(el=>el.dataset.node===id);
  }
  function moveCamera(view,oldLevel,newLevel,oldFocus,newFocus) {
    const path=ancestry(newFocus.id,view.byId),oldPath=ancestry(oldFocus.id,view.byId);
    const down=path.findIndex(n=>n.id===oldFocus.id),up=oldPath.findIndex(n=>n.id===newFocus.id);
    const inward=down>=0 && down<path.length-1,outward=up>=0 && up<oldPath.length-1;
    const target=inward ? tileFor(oldLevel,path[down+1].id) : outward ? tileFor(newLevel,oldPath[up+1].id) : null;
    const box=positionOf(view.viewport,target);
    const identity='translate(0px,0px) scale(1)';
    let oldEnd='translateX(-3%)',newStart='translateX(3%)';
    if(box){
      const small='translate('+box.x+'px,'+box.y+'px) scale('+box.sx+','+box.sy+')';
      const large='scale('+(1/box.sx)+','+(1/box.sy)+') translate('+(-box.x)+'px,'+(-box.y)+'px)';
      oldEnd=inward?large:small;newStart=inward?small:large;
    }
    oldLevel.setAttribute('aria-hidden','true');oldLevel.inert=true;
    oldLevel.style.pointerEvents='none';
    const timing={duration:510,easing:'cubic-bezier(.22,.72,.15,1)',fill:'both'};
    const oldAnim=oldLevel.animate([{transform:identity,opacity:1},{transform:oldEnd,opacity:0}],timing);
    const newAnim=newLevel.animate([{transform:newStart,opacity:.08},{transform:identity,opacity:1}],timing);
    oldAnim.onfinish=()=>oldLevel.remove();
    newAnim.onfinish=()=>newAnim.cancel();
  }
  function renderAtlas(host,model,state,opts={}) {
    const view=component(host,model,'atlas',shell=>atlasCanvas(shell,model));
    const stage=model.stages[opts.summary?(model.summaryStage??model.stages.length-1):state.stage];
    const root=model.nodes.find(n=>n.parent==null);
    const focus=opts.summary?root:(view.byId.get(state.selection)||view.byId.get(stage.focus)||root);
    const interactive=!opts.summary && opts.interactive!==false;
    const summarisedPath=ancestry(stage.focus,view.byId);
    const path=ancestry(focus.id,view.byId);
    if(view.focus===focus.id && view.interactive===interactive && view.summary===!!opts.summary)return;
    const oldLevel=view.level,oldFocus=view.byId.get(view.focus);
    const cameFromInside=oldLevel?.contains(document.activeElement) || view.crumbs.contains(document.activeElement) || document.activeElement===view.up;
    view.viewport.querySelectorAll('.tsx-level').forEach(layer=>{
      layer.getAnimations().forEach(a=>a.cancel());
      if(layer!==oldLevel)layer.remove();
    });
    view.crumbs.replaceChildren();
    const route=opts.summary?summarisedPath:path;
    route.forEach((n,i)=>{
      if(i)view.crumbs.append(node('span','tsx-divider','›'));
      const link=interactive&&i<route.length-1?node('button','tsx-crumb',n.label):node('span','tsx-crumb',n.label);
      if(link.tagName==='BUTTON'){link.type='button';link.onclick=()=>send(host,{type:'select',id:n.id});}
      view.crumbs.append(link);
    });
    view.up.hidden=!interactive || !focus.parent;
    view.up.onclick=()=>send(host,{type:'up'});
    view.locator.replaceChildren();
    view.locator.hidden=!!opts.summary || focus===root;
    if(!view.locator.hidden){
      view.locator.append(node('small','','全景位置'));
      [root,...(view.children.get(root.id)||[])].forEach((part,i)=>{
        const stop=node(interactive?'button':'span','tsx-map-stop',i===0?'全景':part.label);
        stop.classList.toggle('tsx-map-active',part.id===path[1]?.id);
        if(part.id===path[1]?.id)stop.setAttribute('aria-current','location');
        if(interactive){stop.type='button';stop.onclick=()=>send(host,{type:'select',id:part.id});}
        view.locator.append(stop);
      });
    }
    const newLevel=atlasLevel(host,view,focus,interactive,!!opts.summary,summarisedPath);
    view.shell.querySelector('.tsx-print-result')?.remove();
    const finalFocus=summarisedPath[summarisedPath.length-1];
    if(opts.summary && finalFocus && finalFocus!==root) {
      const result=node('div','tsx-print-result');
      result.append(node('strong','',finalFocus.label),node('span','',finalFocus.detail));
      view.shell.append(result);
    }
    view.viewport.append(newLevel);
    if(oldLevel && oldFocus && oldFocus!==focus && mayAnimate(opts) && newLevel.animate)
      moveCamera(view,oldLevel,newLevel,oldFocus,focus);
    else oldLevel?.remove();
    view.focus=focus.id;view.level=newLevel;view.interactive=interactive;view.summary=!!opts.summary;
    if(interactive && cameFromInside){
      const restore=oldFocus?.parent===focus.id?tileFor(newLevel,oldFocus.id):null;
      const target=restore||newLevel.querySelector('button')||(!view.up.hidden?view.up:null);
      target?.focus({preventScroll:true});
    }
  }
  window.TeachingScenes=Object.assign(window.TeachingScenes||{},{
    regroup:{render:renderRegroup},atlas:{render:renderAtlas}
  });
})();
