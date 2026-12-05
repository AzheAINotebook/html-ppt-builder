/* Two vector scenes. The deck owns the shared stop and the 0..100 slider. */
(() => {
  'use strict';
  const registry = window.TeachingScenes ||= {};
  const ns = 'http://www.w3.org/2000/svg';
  const views = new WeakMap();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const shapes = {sphere:'球体', torus:'圆环', knot:'环面结'};
  const width = 1100;
  const height = 290;
  const tau = Math.PI * 2;

  function svg(tag, attrs = {}, content) {
    const el = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (content !== undefined) el.textContent = content;
    return el;
  }
  function html(tag, className, content) {
    const el = document.createElement(tag);
    el.className = className;
    if (content !== undefined) el.textContent = content;
    return el;
  }
  function drawingSurface(label) {
    return svg('svg', {viewBox:'0 0 '+width+' '+height, class:'cine-space-surface', role:'img', 'aria-label':label});
  }
  function strokePath(points, close = false) {
    return 'M'+points.map(([x,y]) => x.toFixed(2)+','+y.toFixed(2)).join('L')+(close ? 'Z' : '');
  }
  const lerp = (a,b,t) => a + (b-a)*t;

  // All surfaces occupy adjacent intervals on a single curved strip. Lettering
  // uses the local tangent and cross-axis of its patch, so it travels with it.
  function ribbonPoint(s, across, count) {
    const a = (s+.5)/count;
    const roll = .08 + .73 * Math.sin(a*Math.PI*1.35);
    const depth = 116*a + 28*Math.sin(a*tau) + across*Math.sin(roll);
    const f = 860 / (860+depth);
    const centerX = s*208;
    const centerY = -86*Math.sin(a*Math.PI*1.55) + 54*Math.sin(a*tau);
    return [centerX*f + across*Math.sin(a*5)*.22, (centerY+across*Math.cos(roll))*f];
  }
  function patch(i, start, end, top, bottom, count) {
    const points = [];
    for (let k=0;k<=8;k++) points.push(ribbonPoint(i+lerp(start,end,k/8),top,count));
    for (let k=8;k>=0;k--) points.push(ribbonPoint(i+lerp(start,end,k/8),bottom,count));
    return points;
  }
  function wrapped(text, fontSize, allowed, maxLines) {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = fontSize+'px "Microsoft YaHei",sans-serif';
    const lines=[''];
    for (const ch of text) {
      const last = lines.length-1;
      if (ctx.measureText(lines[last]+ch).width<=allowed || !lines[last]) lines[last]+=ch;
      else if (lines.length<maxLines) lines.push(ch);
      else {lines[last]=lines[last].slice(0,-1)+'…';break;}
    }
    return lines;
  }
  function drawCard(group, card, index, count) {
    const color = card.color || 'var(--accent)';
    group.append(svg('path', {d:strokePath(patch(index,-.5,.5,35,38,count), true), fill:'#bec7bf'}));
    group.append(svg('path', {d:strokePath(patch(index,-.5,.5,-35,35,count), true), fill:'#fffdf6', stroke:'#c4cec5', 'stroke-width':.55}));
    group.append(svg('path', {d:strokePath(patch(index,-.465,.465,-31,-28,count), true), fill:color}));
    const textStart = index-.425;
    const [ox,oy] = ribbonPoint(textStart,0,count);
    const [mx,my] = ribbonPoint(textStart+.005,0,count);
    const [vx,vy] = ribbonPoint(textStart,1,count);
    const label = svg('g', {transform:'matrix('+[(mx-ox)/1.04,(my-oy)/1.04,vx-ox,vy-oy,ox,oy].join(' ')+')'});
    label.append(svg('text', {x:0,y:-16,fill:'#516259','font-size':6.2}, String(index+1).padStart(2,'0')+' / '+String(count).padStart(2,'0')));
    const title = wrapped(card.title,11.4,179,1)[0];
    label.append(svg('text', {x:0,y:0,fill:'#172c28','font-size':11.4,'font-weight':700},title));
    wrapped(card.body,7.5,177,2).forEach((line,i) =>
      label.append(svg('text', {x:0,y:13+9.5*i,fill:'#3a5046','font-size':7.5},line)));
    group.append(label);
  }
  function createRibbon(root, model, summary) {
    const list = html('ol',summary?'cine-ribbon-handout':'cine-ribbon-key');
    model.cards.forEach(card => {
      const row = document.createElement('li');
      row.style.setProperty('--cine-chip',card.color || 'var(--accent)');
      row.append(html('strong','',card.title));
      if (summary) row.append(html('p','',card.body));
      list.append(row);
    });
    if (summary) {
      root.append(list);
      return {paint(){}};
    }
    const map = drawingSurface('内容卡纸带，共 '+model.cards.length+' 张');
    map.classList.add('cine-ribbon-surface');
    const layer = svg('g');
    map.append(layer);
    root.append(map,list);
    const n = model.cards.length;
    const cards=[];
    for (let i=n-1;i>=0;i--) {
      const group=svg('g',{'data-ribbon-card':i});
      layer.append(group);
      drawCard(group,model.cards[i],i,n);
      cards[i]=group;
    }
    const bounds = model.cards.flatMap((card,i)=>patch(i,-.5,.5,-38,38,n));
    const xs=bounds.map(p=>p[0]), ys=bounds.map(p=>p[1]);
    const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
    const far=Math.min((width-90)/(xmax-xmin),(height-34)/(ymax-ymin),2.5);
    const first=patch(0,-.5,.5,-35,38,n);
    const left=Math.min(...first.map(p=>p[0])),right=Math.max(...first.map(p=>p[0]));
    const top=Math.min(...first.map(p=>p[1])),bottom=Math.max(...first.map(p=>p[1]));
    const near=Math.min((width-96)/(right-left),(height-20)/(bottom-top));
    const startX=(left+right)/2,startY=(top+bottom)/2;
    return {paint(view) {
      const t=view.position/100;
      const zoom=near*Math.pow(far/near,t);
      const cx=lerp(startX,(xmin+xmax)/2,t), cy=lerp(startY,(ymin+ymax)/2,t);
      layer.setAttribute('transform','translate('+width/2+' '+height/2+') scale('+zoom+') translate('+(-cx)+' '+(-cy)+')');
      for (let i=1;i<n;i++) {
        const opacity=Math.max(0,Math.min(1,(t*(n-1)-(i-1))*1.4));
        const caption=list.children[i];
        cards[i].setAttribute('opacity',opacity);
        cards[i].setAttribute('aria-hidden',String(opacity===0));
        caption.style.opacity=opacity;
        caption.style.visibility=opacity===0?'hidden':'visible';
      }
    }};
  }

  // Both line families sample the same parameter grid for all three topologies.
  // Morphing never changes the path structure, even when a new stop interrupts it.
  const normalize = v => {const d=Math.hypot(...v);return v.map(n=>n/d);};
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function knotCenter(u) {return [(1+.37*Math.cos(3*u))*Math.cos(2*u),(1+.37*Math.cos(3*u))*Math.sin(2*u),.53*Math.sin(3*u)];}
  function vertex(shape,u,v) {
    if (shape==='sphere') return [1.2*Math.sin(v/2)*Math.cos(u),1.2*Math.cos(v/2),1.2*Math.sin(v/2)*Math.sin(u)];
    if (shape==='torus') return [(1+.37*Math.cos(v))*Math.cos(u),(1+.37*Math.cos(v))*Math.sin(u),.37*Math.sin(v)];
    const c=knotCenter(u), ahead=knotCenter(u+.001);
    const t=normalize(ahead.map((x,i)=>x-c[i]));
    const n=normalize(cross(t,[0,0,1])),b=cross(t,n);
    return c.map((x,i)=>x+.19*(n[i]*Math.cos(v)+b[i]*Math.sin(v)));
  }
  const samples=[];
  for(let i=0;i<40;i++) samples.push(Array.from({length:28},(_,j)=>[i/40*tau,j/27*tau]));
  for(let j=0;j<16;j++) samples.push(Array.from({length:91},(_,i)=>[i/90*tau,j/16*tau]));
  const grids = {};
  function modelGrid(shape) {
    return grids[shape] ||= samples.map(row=>row.map(([u,v])=>vertex(shape,u,v)));
  }
  function createWire(root, model) {
    const picture=drawingSurface('空间线框模型');
    picture.classList.add('cine-wire-surface');
    const lines=svg('path',{class:'cine-wire-lines',fill:'none','stroke-width':1.1});
    const readout=svg('g',{class:'cine-wire-readout'});
    const shapeName=svg('text',{x:54,y:115,'font-size':36,'font-weight':650});
    const angleLabel=svg('text',{x:56,y:154,'font-size':18});
    readout.append(shapeName,angleLabel);
    picture.append(lines,readout);
    root.append(picture);
    return {paint(view) {
      const radians=view.position*tau/100,cs=Math.cos(radians+.39),sn=Math.sin(radians+.39);
      const gridsForView=Object.entries(view.weights).filter(([,weight])=>weight>0).map(([s,w])=>[modelGrid(s),w]);
      const result=[];
      for(let row=0;row<samples.length;row++){
        const points=[];
        for(let i=0;i<samples[row].length;i++){
          let x=0,y=0,z=0;
          for(const [grid,weight] of gridsForView){
            const p=grid[row][i];x+=p[0]*weight;y+=p[1]*weight;z+=p[2]*weight;
          }
          const rx=cs*x+sn*z,rz=-sn*x+cs*z;
          const ry=y*.85-rz*.527, depth=y*.527+rz*.85;
          const f=82*5/(5-depth);
          points.push([725+rx*f,height/2-ry*f]);
        }
        result.push(strokePath(points));
      }
      lines.setAttribute('d',result.join(''));
      lines.setAttribute('stroke',view.color);
      shapeName.textContent=shapes[view.shape];
      angleLabel.textContent='观察角度　'+Math.round(view.position*3.6)+'°';
      picture.setAttribute('aria-label',shapeName.textContent+'，'+angleLabel.textContent.trim());
    }};
  }
  function render(host, model, state, opts={}) {
    const ribbon=model.type==='curve-ribbon', stop=model.stages[state.stage];
    let v=views.get(host);
    if (!v || v.model!==model || v.root.parentNode!==host || v.summary!==!!opts.summary) {
      if (v) cancelAnimationFrame(v.frame);
      const root=html('div','cine-space');
      host.replaceChildren(root);
      v={model,root,summary:!!opts.summary,...(ribbon?createRibbon(root,model,opts.summary):createWire(root,model))};
      views.set(host,v);
    }
    const position=state.position??stop.value;
    const end={position,shape:stop.shape,color:stop.color||'var(--accent)',weights:ribbon?{}:{[stop.shape]:1}};
    const snap=opts.instant||opts.summary||reducedMotion.matches||document.hidden||host.closest('[hidden]');
    if(!snap && v.to===position && v.stage===state.stage)return;
    cancelAnimationFrame(v.frame);
    const previous=v.current;
    const stageChanged=v.stage!==state.stage;
    v.to=position;v.stage=state.stage;
    function setView(value){v.current=value;v.paint(value);}
    if(!previous||snap||!stageChanged) {setView(end);return;}
    const started=performance.now(), duration=ribbon?750:420;
    function step(now) {
      if (!host.isConnected || v.root.parentNode!==host) return;
      const t=Math.min(1,(now-started)/duration);
      if (t>=1 || document.hidden || reducedMotion.matches || host.closest('[hidden]')){setView(end);return;}
      const eased=t*t*(3-2*t);
      const weights={};
      if(!ribbon)for(const key of Object.keys(shapes)){
        weights[key]=lerp(previous.weights[key]||0,end.weights[key]||0,eased);
      }
      setView({...end,position:lerp(previous.position,position,eased),weights});
      v.frame=requestAnimationFrame(step);
    }
    v.frame=requestAnimationFrame(step);
  }
  registry['curve-ribbon']={render};
  registry['wire-shape']={render};
})();
