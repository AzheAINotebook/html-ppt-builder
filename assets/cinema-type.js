/* A fixed simulation gives the audience, presenter, scrubber and print view the same stops. */
(() => {
  'use strict';
  const registry = window.TeachingScenes ||= {};
  const views = new WeakMap();
  const glyphArea = {width:1000, height:248, floor:210};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const limit = (n, low, high) => Math.max(low, Math.min(high, n));
  const symbols = text => Array.from(text).filter(char => !/\s/u.test(char));
  function svgNode(tag, attrs, parent) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    parent.append(el);
    return el;
  }
  function launch(bodies, shot) {
    const x = shot.x * glyphArea.width, y = shot.y * glyphArea.height;
    if (shot.index >= 0) {
      const b = bodies[shot.index];
      b.x = limit(x, b.r, glyphArea.width-b.r);
      b.y = limit(y, b.r, glyphArea.floor-b.r);
      b.vx = shot.vx * glyphArea.width; b.vy = shot.vy * glyphArea.height;
      b.spin = 2 * shot.vx;
      return;
    }
    for (const b of bodies) {
      const dx = b.x-x, dy = b.y-y, dist = Math.max(18,Math.hypot(dx,dy));
      const push = 450 / (1 + dist/175);
      b.vx += dx/dist*push; b.vy += dy/dist*push-210; b.spin += 2.8*dx/dist;
    }
  }
  function advance(bodies) {
    const dt = 1/100;
    for (const b of bodies) {
      b.vy += 565*dt; b.x += b.vx*dt; b.y += b.vy*dt; b.angle += b.spin*dt;
      if (b.y >= glyphArea.floor-b.r) {
        b.y = glyphArea.floor-b.r; b.vy *= -.52; b.vx *= .93; b.spin *= .91;
      }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy)*.72; }
      if (b.x < b.r || b.x > glyphArea.width-b.r) {
        b.x = limit(b.x,b.r,glyphArea.width-b.r); b.vx *= -.72;
      }
    }
    for (let i=0; i<bodies.length; i++) for (let j=i+1; j<bodies.length; j++) {
      const a=bodies[i], b=bodies[j], dx=b.x-a.x, dy=b.y-a.y;
      const d=Math.hypot(dx,dy)||.01, overlap=a.r+b.r-d;
      if (overlap<=0) continue;
      const nx=dx/d, ny=dy/d, closing=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      a.x -= nx*overlap/2; a.y -= ny*overlap/2;
      b.x += nx*overlap/2; b.y += ny*overlap/2;
      if (closing<0) {
        const hit=-.72*closing;
        a.vx-=hit*nx; a.vy-=hit*ny; b.vx+=hit*nx; b.vy+=hit*ny;
      }
    }
  }
  function simulate(chars, shot) {
    const gap=Math.min(81,896/chars.length), r=Math.min(27,gap*.39);
    const bodies=chars.map((_,i)=>({x:500+(i-(chars.length-1)/2)*gap,y:54,
      vx:48*Math.sin(i*2.2+.6),vy:-21*Math.sin(i*1.45),r,angle:0,spin:.72*Math.sin(i*1.7+.25)}));
    const frames=[];
    for (let step=0;step<=300;step++) {
      if (shot && step===shot.at*3) launch(bodies,shot);
      if (step%3===0) frames.push(bodies.map(b=>[b.x,b.y,b.angle*180/Math.PI]));
      if (step<300) advance(bodies);
    }
    return frames;
  }
  function paint(view, percent) {
    const pos=limit(Math.round(percent),0,100);
    view.pos=pos;
    view.letters.forEach(({text,tail},i)=>{
      const [x,y,angle]=view.frames[pos][i];
      text.setAttribute('transform',`translate(${x} ${y}) rotate(${angle})`);
      const first=Math.max(view.shot && pos>=view.shot.at?view.shot.at:0,pos-4);
      const trail=view.frames.slice(first,pos+1).map(frame=>frame[i].slice(0,2).join(','));
      tail.setAttribute('points',trail.join(' '));
    });
  }
  function point(event, svg) {
    const matrix=svg.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  }
  function bindGestures(view) {
    const svg=view.svg;
    let drag=null;
    svg.addEventListener('pointerdown',e=>{
      if (!view.interactive || e.button!==0 || !e.isPrimary) return;
      const p=point(e,svg);
      if(!p) return;
      cancelAnimationFrame(view.raf);
      const target=e.target.closest('[data-glyph]');
      const index=target?Number(target.dataset.glyph):-1;
      drag={index,p,pressed:p,time:e.timeStamp,vx:0,vy:0,at:Math.min(90,view.pos)};
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove',e=>{
      if(!drag || !e.isPrimary) return;
      const p=point(e,svg); if(!p) return;
      const dt=Math.max(.008,(e.timeStamp-drag.time)/1000);
      drag.vx=limit((p.x-drag.p.x)/dt/glyphArea.width,-2,2);
      drag.vy=limit((p.y-drag.p.y)/dt/glyphArea.height,-2,2);
      drag.p=p;drag.time=e.timeStamp;
      if(drag.index>=0)view.letters[drag.index].text.setAttribute('transform',`translate(${p.x} ${p.y})`);
    });
    svg.addEventListener('pointerup',e=>{
      if(!drag || !e.isPrimary) return;
      const {index,p,vx,vy,at}=drag; drag=null;
      const impulse={index,at,x:limit(p.x/glyphArea.width,0,1),y:limit(p.y/glyphArea.height,0,1),vx,vy};
      view.host.dispatchEvent(new CustomEvent('scene-action',{bubbles:true,detail:{type:'cinema-throw',impulse}}));
    });
    svg.addEventListener('lostpointercapture',()=>{if(drag){drag=null;paint(view,view.pos);}});
  }
  function create(host,model,summary) {
    const chars=symbols(model.text), shell=document.createElement('figure');
    shell.className='cine-kinetic';
    const svg=svgNode('svg',{viewBox:'0 0 1000 248',role:'img','aria-label':model.text},shell);
    svgNode('line',{x1:22,x2:978,y1:211,y2:211,class:'kinetic-floor'},svg);
    const letters=chars.map((char,i)=>{
      const tail=svgNode('polyline',{class:'kinetic-tail'},svg);
      const text=svgNode('text',{'data-glyph':i,'text-anchor':'middle',dy:'.33em',class:i%3===0?'kinetic-accent':''},svg);
      text.textContent=char;
      return {text,tail};
    });
    const caption=document.createElement('figcaption');
    caption.textContent=summary?model.text:'拖动一个字后松手，或点空白处把字震开。';
    shell.append(caption);host.replaceChildren(shell);
    const view={host,svg,shell,letters,chars,frames:simulate(chars,null),shot:null,key:'null',pos:0,raf:0,stage:-1};
    if(!summary)bindGestures(view);
    return view;
  }
  registry['kinetic-type']={render(host,model,state,opts={}) {
    let view=views.get(host);
    if(!view || view.shell.parentNode!==host) {view=create(host,model,!!opts.summary);views.set(host,view)}
    view.interactive=!opts.summary && opts.interactive!==false;
    const shot=state.impulse||null,key=JSON.stringify(shot);
    const changed=key!==view.key;
    if(changed){view.key=key;view.shot=shot;view.frames=simulate(view.chars,shot)}
    const target=state.position,old=view.stage;
    view.stage=state.stage;
    cancelAnimationFrame(view.raf);
    if(opts.instant||opts.summary||reduced.matches||old<0||(!changed && old===state.stage)){
      paint(view,target);return;
    }
    const from=changed && shot?shot.at:view.pos, start=performance.now();
    const duration=Math.min(1200,Math.max(200,Math.abs(target-from)*25));
    function tick(now){
      if(!host.isConnected || host.closest('[hidden]') || document.hidden || reduced.matches){paint(view,target);return}
      const t=Math.min(1,(now-start)/duration);
      paint(view,from+(target-from)*t);
      if(t<1)view.raf=requestAnimationFrame(tick);
    }
    view.raf=requestAnimationFrame(tick);
  }};
})();
