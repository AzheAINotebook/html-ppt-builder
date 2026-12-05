/* Three offline, stage-driven teaching figures. Inputs are data; no user expressions are executed. */
(() => {
  'use strict';
  const sessions = new WeakMap();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const format = (n, digits=2) => Number(n.toFixed(digits)).toString();
  const between = (v, min, max) => Math.min(max, Math.max(min, v));
  const shortDate = time => new Date(time).toISOString().slice(0,10).replaceAll('-','.');
  const timeOf = date => Date.parse(date+'T00:00:00Z');

  function axisText(x, y, label, anchor='start', style='') {
    return '<text x="'+x+'" y="'+y+'" class="'+style+'" text-anchor="'+anchor+'">'+escape(label)+'</text>';
  }
  function line(x1,y1,x2,y2,style='tm-gridline') {
    return '<line class="'+style+'" x1="'+x1+'" x2="'+x2+'" y1="'+y1+'" y2="'+y2+'"/>';
  }
  function circle(x,y,style='tm-point',r=7) {
    return '<circle class="'+style+'" r="'+r+'" cx="'+x+'" cy="'+y+'"/>';
  }
  function svg(contents, description) {
    return '<svg class="tm-svg" viewBox="0 0 660 270" preserveAspectRatio="xMinYMid meet" role="img" aria-label="'+escape(description)+'">'+contents+'</svg>';
  }
  function big(value, unit) {
    return '<div class="tm-reading"><span class="tm-value">'+escape(value)+'</span><span class="tm-unit">'+escape(unit)+'</span></div>';
  }
  function row(label,value) {
    return '<div class="tm-result"><span>'+escape(label)+'</span><b>'+escape(value)+'</b></div>';
  }
  function label(s) { return '<div class="tm-label">'+escape(s)+'</div>'; }
  function caption(s) { return s ? '<div class="tm-caption">'+escape(s)+'</div>' : ''; }
  function domain(lo,hi,intervals=4) {
    if(lo===hi){const pad=Math.abs(lo)*.05||1;lo-=pad;hi+=pad;}
    const raw=(hi-lo)/intervals, order=10**Math.floor(Math.log10(raw));
    const step=([1,2,2.5,5,10].find(x=>x>=raw/order-1e-12) || 10)*order;
    const from=Math.floor(lo/step + 1e-10)*step, to=Math.ceil(hi/step - 1e-10)*step;
    const ticks=Array.from({length: Math.round((to-from)/step)+1},(_,i)=>from+i*step);
    return {from,to,ticks};
  }
  function scalar(model,x) {
    const f=model.formula;
    return f.kind==='discount' ? f.face/(1+x/100)**f.years : f.intercept+f.slope*x;
  }
  function comparison(model,index,summary) {
    const stage=model.stages[index], first=model.stages[0], symbols=model.series;
    const values=model.stages.flatMap(s=>s.values);
    const low=Math.min(0,...values), high=Math.max(1e-7,model.max ?? Math.max(...values));
    const x=v=>167+398*(v-low)/(high-low);
    const tracks=[45,123,201], palette=['#548a77','#b08458','var(--tm-accent)'];
    const charts=tracks.map((y,j)=>axisText(0,y+8,symbols[j],'start',j===2?'tm-bold':'')+
      line(x(low),y,x(high),y)+
      '<rect data-tm-bar="'+j+'" y="'+(y-10)+'" height="20" rx="2" fill="'+palette[j]+'"/>'+
      '<text class="tm-bold" x="651" y="'+(y+8)+'" text-anchor="end" data-tm-number="'+j+'"></text>').join('');
    const baseline=x(first.values[2]);
    let board=svg(charts+line(baseline,178,baseline,222,'tm-guide')+
      axisText(baseline,250,'起点 '+format(first.values[2]),'middle'),stage.label);
    if(summary){
      const head='<tr>'+['阶段',...symbols].map(t=>'<th>'+escape(t)+'</th>').join('')+'</tr>';
      const body=model.stages.map(s=>'<tr><td>'+escape(s.label)+'</td>'+
        s.values.map(v=>'<td>'+format(v)+'</td>').join('')+'</tr>').join('');
      board='<table class="tm-summary"><thead>'+head+'</thead><tbody>'+body+'</tbody></table>';
    }
    const main='<div class="tm-chart-title">'+escape((model.title||'分项对照')+(model.unit?'（'+model.unit+'）':''))+'</div>'+board;
    const side=label(stage.label)+big(format(stage.values[2]),model.unit)+
      row(symbols[2]+'起点',format(first.values[2])+' '+(model.unit||''))+caption(stage.summary);
    return {main,side,foot:model.footnote, target:stage.values, bind(host){
      const bars=host.querySelectorAll('[data-tm-bar]'), numbers=host.querySelectorAll('[data-tm-number]');
      return a=>bars.forEach((bar,j)=>{
        bar.setAttribute('x',Math.min(x(0),x(a[j])));
        bar.setAttribute('width',Math.abs(x(a[j])-x(0)));
        numbers[j].textContent=format(a[j],2);
      });
    }};
  }
  function parameter(model,index,value,summary) {
    const stage=model.stages[index], xSpec=model.x, ySpec=model.y;
    const custom=value!==null && value!==undefined && Number.isFinite(value) && !summary;
    const current=between(custom?value:stage.x,xSpec.min,xSpec.max), base=model.stages[0].x;
    const predict=!!stage.predict && !custom && !summary;
    const baseline=scalar(model,base), result=scalar(model,current);
    const money=v=>v.toFixed(ySpec.decimals ?? 2);
    const x=v=>65+558*(v-xSpec.min)/(xSpec.max-xSpec.min);
    const samples=[scalar(model,xSpec.min),scalar(model,xSpec.max)];
    const yr=domain(Math.min(...samples),Math.max(...samples));
    const y=v=>219-173*(v-yr.from)/(yr.to-yr.from);
    function path(from,to){
      const pts=[];
      for(let i=0;i<=48;i++){const v=from+(to-from)*i/48;pts.push((i?'L':'M')+x(v).toFixed(2)+' '+y(scalar(model,v)).toFixed(2));}
      return pts.join(' ');
    }
    let art=yr.ticks.map(n=>line(65,y(n),623,y(n))+axisText(54,y(n)+5,format(n,4),'end')).join('');
    for(let i=0;i<=4;i++){
      const n=xSpec.min+(xSpec.max-xSpec.min)*i/4;
      art+=axisText(x(n),250,format(n,3)+xSpec.unit,'middle');
    }
    const full=!predict && (index>0 || custom);
    if(full) art+='<path class="tm-ghost" d="'+path(xSpec.min,xSpec.max)+'"/>';
    art+='<path class="tm-trace" d="'+path(xSpec.min,base)+'" style="opacity:.55"/>'+
      '<path class="tm-trace" data-tm-curve/>'+
      circle(x(base),y(baseline),'tm-anchor')+
      '<g data-tm-indicator><line class="tm-guide" y1="32" y2="219"/><circle data-tm-dot class="tm-point" r="7"/></g>';
    const fixed=model.fixed?'<div class="tm-fixed">'+label(model.fixed.label)+'<strong>'+escape(model.fixed.value)+'</strong></div>':'';
    const main='<div class="tm-chart-title">'+escape(ySpec.label+'（'+ySpec.unit+'）')+'</div>'+svg(art,stage.label)+'<div class="tm-legend" style="text-align:right">'+escape(xSpec.label)+'</div>';
    const resultRow=predict?'<div class="tm-prompt">？</div>':big(money(result),ySpec.unit);
    let side=fixed+label(xSpec.label+' '+format(current,4)+xSpec.unit+' · '+ySpec.label)+resultRow;
    if(index>0||custom){
      side+=row('起点 '+format(base)+xSpec.unit,money(baseline)+' '+ySpec.unit);
      if(!predict){
        // Compare the two displayed quotes at the precision chosen for this figure.
        const diff=Number(money(result))-Number(money(baseline));
        side+=row('较起点变化',(diff>0?'+':'')+money(diff)+' '+ySpec.unit);
      }
    }
    let expression=model.formulaText||'';
    if(!predict){
      const f=model.formula;
      if(f.kind==='discount'){
        const factor=format(1+current/100,8);
        expression=f.face+' ÷ '+factor+(f.years===1?'':' ^ '+f.years)+' = '+money(result);
      }else{
        const add=f.intercept<0?' − '+Math.abs(f.intercept):' + '+f.intercept;
        expression=f.slope+' × '+(current<0?'('+current+')':current)+add+' = '+money(result);
      }
    }
    side+='<div class="tm-formula">'+escape(expression)+'</div>';
    return {main,side,target:[current,predict?base:current],bind(host){
      const indicator=host.querySelector('[data-tm-indicator]'), curve=host.querySelector('[data-tm-curve]'), dot=host.querySelector('[data-tm-dot]');
      return ([mark,point])=>{
        indicator.setAttribute('transform','translate('+x(mark)+' 0)');
        curve.setAttribute('d',path(base,point));
        dot.style.display=predict?'none':'';
        dot.setAttribute('cx',x(point)-x(mark));dot.setAttribute('cy',y(scalar(model,point)));
      };
    }};
  }
  function timeline(model,index) {
    const stage=model.stages[index], events=model.events.map(([d,v])=>[timeOf(d),v]);
    const first=events[0][0], end=events.at(-1)[0], stop=timeOf(stage.date);
    const yr=domain(Math.min(0,...events.map(e=>e[1])),Math.max(0,...events.map(e=>e[1])),4);
    const x=v=>64+548*(v-first)/(end-first), y=v=>215-169*(v-yr.from)/(yr.to-yr.from);
    const event=model.annotation, eventTime=event?timeOf(event.date):Infinity, metric=model.finalMetric;
    const at=t=>{let v=events[0][1];for(const e of events){if(e[0]>t)break;v=e[1];}return v;};
    const read=v=>format(v,4)+(model.unit||'');
    let art=yr.ticks.map(n=>line(64,y(n),612,y(n))+axisText(53,y(n)+5,read(n),'end')).join('');
    const longSpan=end-first>=365*86400000;
    for(let i=0;i<=3;i++){
      const t=first+(end-first)*i/3, label=shortDate(t).slice(0,longSpan?7:10);
      art+=axisText(x(t),248,label,i===0?'start':i===3?'end':'middle');
    }
    art+='<path data-tm-area fill="var(--tm-pale)"/><path data-tm-trace class="tm-trace"/>';
    if(event){
      const ex=x(eventTime),ey=y(at(eventTime)), right=ex>340;
      const eyText=ey<132?ey+52:ey-42;
      art+='<g data-tm-annotation>'+line(ex,ey,ex,eyText,'tm-guide')+circle(ex,ey,'tm-anchor',6)+
        axisText(ex+(right?-6:6),eyText+5,event.label,right?'end':'start','tm-bold')+
        axisText(ex+(right?-6:6),eyText+28,shortDate(eventTime)+' · '+read(at(eventTime)),right?'end':'start')+'</g>';
    }
    art+='<circle r="7" class="tm-point" data-tm-end/>';
    const main='<div class="tm-chart-title">'+escape(model.seriesLabel)+'</div>'+svg(art,stage.label);
    let side=label(stage.date.replaceAll('-','.')+' · '+stage.label)+big(format(at(stop),4),model.unit);
    if(index===model.stages.length-1 && metric)side+=row(metric.label,metric.value+' '+metric.unit);
    side+=caption(stage.summary);
    return {main,side,target:[stop],bind(host){
      const area=host.querySelector('[data-tm-area]'),trace=host.querySelector('[data-tm-trace]'),endPoint=host.querySelector('[data-tm-end]'),ann=host.querySelector('[data-tm-annotation]');
      return ([t])=>{
        const px=between(t,first,end);
        let d='M '+x(first)+' '+y(events[0][1]);
        for(const [date,v] of events.slice(1)){if(date>px)break;d+=' H '+x(date)+' V '+y(v);}
        d+=' H '+x(px);
        area.setAttribute('d',d+' V 215 H 64 Z');trace.setAttribute('d',d);
        endPoint.setAttribute('cx',x(px));endPoint.setAttribute('cy',y(at(px)));
        if(ann) ann.style.display=px>=eventTime?'':'none';
      };
    }};
  }
  const figures={comparison,parameter,timeline};
  function render(host,model,stageIndex,value=null,options={}) {
    if(!host || !model || !Object.hasOwn(figures,model.type) || !model.stages?.length)return;
    const summary=!!options.summary;
    const index=summary?model.stages.length-1:between(stageIndex,0,model.stages.length-1);
    const old=sessions.get(host);
    if(old && old.model===model && old.index===index && old.value===value && old.summary===summary && old.element===host.firstElementChild){
      if(options.instant && old.frame){cancelAnimationFrame(old.frame);old.frame=0;old.current=old.target;old.paint(old.target);}
      return;
    }
    if(old?.frame) cancelAnimationFrame(old.frame);
    const figure=model.type==='comparison'?comparison(model,index,summary):
      model.type==='parameter'?parameter(model,index,value,summary):timeline(model,index);
    host.innerHTML='<div class="tm-layout"><div class="tm-main">'+figure.main+'</div><aside class="tm-side">'+figure.side+'</aside></div>'+
      (figure.foot?'<div class="tm-foot">'+escape(figure.foot)+'</div>':'');
    const paint=figure.bind(host), target=figure.target;
    const animate=old && old.model===model && !summary && !old.summary && !options.instant &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches && host.isConnected;
    const start=animate?old.current:target;
    const session={model,index,value,summary,current:start,target,paint,frame:0,element:host.firstElementChild};
    sessions.set(host,session);
    paint(start);
    if(!animate || target.every((v,i)=>v===start[i]))return;
    const began=performance.now(),duration=value!=null?190:model.type==='timeline'?680:460;
    function tick(now){
      const t=host.isConnected?between((now-began)/duration,0,1):1, f=t*t*(3-2*t);
      session.current=t===1?target:target.map((v,i)=>start[i]+(v-start[i])*f);
      paint(session.current);
      session.frame=t===1?0:requestAnimationFrame(tick);
    }
    session.frame=requestAnimationFrame(tick);
  }
  window.TeachingMotion={render};
})();
