(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const colors = ['#527187','#b6653d','#0c7869','#6b68a1','#917520','#ad547d','#3978a4'];
  const names = {fcfs:'先到先办', sjf:'短作业优先'};
  const models = new WeakMap(), views = new WeakMap();
  const byArrival = (a,b) => a.arrival-b.arrival || a.index-b.index;

  function simulate(jobs, policy) {
    const incoming = jobs.slice().sort(byArrival), queue = [], result = [];
    let time = 0, next = 0;
    while (next < incoming.length || queue.length) {
      if (!queue.length) time = Math.max(time, incoming[next].arrival);
      while (next < incoming.length && incoming[next].arrival <= time) queue.push(incoming[next++]);
      if (policy === 'sjf') queue.sort((a,b) => a.duration-b.duration || byArrival(a,b));
      const job = queue.shift(), start = time;
      time += job.duration;
      result.push({...job, start, finish:time, wait:start-job.arrival});
    }
    return result;
  }

  function schedules(model) {
    if (models.has(model)) return models.get(model);
    const jobs = model.jobs.map((j,index) => ({...j,index}));
    const left = simulate(jobs,'fcfs'), right = simulate(jobs,'sjf');
    const first = left.find((j,i) => j.id !== right[i].id);
    const result = {jobs,left,right,end:left.at(-1).finish,divergence:first?first.start:null};
    models.set(model,result);
    return result;
  }
  function info(model,variant='sjf') {
    const {end,divergence} = schedules(model);
    return {end, divergence:variant==='fcfs'?null:divergence};
  }
  function stagePosition(model,stage,variant='sjf') {
    const spec = model.stages[stage]?.position ?? 0;
    const {end,divergence} = info(model,variant);
    if(spec==='end') return end;
    if(spec==='divergence') return divergence ?? 0;
    return Math.max(0,Math.min(end,spec));
  }

  function el(tag,cls,parent,txt) {
    const node = document.createElement(tag);
    if(cls) node.className=cls;
    if(txt!=null) node.textContent=txt;
    if(parent) parent.append(node);
    return node;
  }
  function shape(tag,attrs,parent,txt) {
    const node=document.createElementNS(ns,tag);
    Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,String(v)));
    if(txt!=null) node.textContent=txt;
    parent.append(node);
    return node;
  }
  function short(text,limit) {
    const chars=Array.from(String(text));
    return chars.length>limit ? chars.slice(0,limit-1).join('')+'…' : chars.join('');
  }
  function jobLabel(j) {return j.label || j.id;}
  function clockX(v,end) {return 8+487*v/end;}
  function emit(host,detail) {
    host.dispatchEvent(new CustomEvent('scene-action',{bubbles:true,detail}));
  }
  function buildLane(parent,model,jobs,side) {
    const panel=el('section','sr-lane',parent);
    const head=el('div','sr-lane-head',panel);
    const title=el('strong','sr-rule',head);
    const done=el('span','sr-small',head);
    const svg=shape('svg',{viewBox:'0 0 508 145',class:'sr-art','aria-hidden':'true'},panel);
    const waiting=shape('text',{x:8,y:16,class:'sr-vlabel'},svg);
    shape('text',{x:353,y:16,class:'sr-vlabel'},svg,model.serverLabel||'处理台');
    shape('line',{x1:8,y1:63,x2:320,y2:63,class:'sr-ruleline'},svg);
    shape('rect',{x:348,y:22,width:146,height:42,rx:3,class:'sr-station'},svg);
    let tokens=jobs.map(j=>{
      const g=shape('g',{class:'sr-token'},svg);
      shape('title',{},g,jobLabel(j));
      shape('rect',{width:51,height:27,rx:4,fill:colors[j.index%colors.length]},g);
      shape('text',{x:25.5,y:18,'text-anchor':'middle',class:'sr-chiptext'},g,short(jobLabel(j),4));
      return g;
    });
    const extra=shape('text',{x:295,y:48,class:'sr-vlabel'},svg);
    const remaining=shape('text',{x:414,y:48,class:'sr-remaining'},svg);
    shape('rect',{x:8,y:92,width:487,height:27,rx:3,class:'sr-track-bg'},svg);
    const segments=shape('g',{},svg);
    const cursor=shape('line',{x1:8,y1:84,x2:8,y2:124,class:'sr-cursor'},svg);
    shape('text',{x:8,y:141,class:'sr-vlabel'},svg,'0');
    const limit=shape('text',{x:495,y:141,'text-anchor':'end',class:'sr-vlabel'},svg);
    const stats=el('div','sr-stats',panel);
    const statText=el('span','sr-stat-text',stats);
    const support=el('span','sr-small',stats);
    return {panel,title,done,waiting,extra,remaining,tokens,segments,cursor,limit,statText,support,side};
  }

  function build(host,model) {
    const data=schedules(model);
    host.replaceChildren();
    const root=el('section','sr-replay',host);
    const top=el('div','sr-heading',root);
    const inputs=el('div','sr-inputs',top);
    const unit=model.unit || '分钟';
    el('span','sr-input-label',inputs,'到达 / 用时（'+unit+'）');
    data.jobs.slice(0,6).forEach(j=>{
      const tag=el('span','sr-input-job',inputs);
      const id=el('b','',tag,short(jobLabel(j),4));
      id.style.color=colors[j.index%colors.length];
      el('span','',tag,j.arrival+' / '+j.duration);
      tag.title=jobLabel(j)+'：'+j.arrival+' '+unit+'到达，耗时 '+j.duration+' '+unit;
    });
    if(data.jobs.length>6)el('span','sr-small',inputs,'共 '+data.jobs.length+' 项');
    const timer=el('span','sr-clock',top);
    const panels=el('div','sr-pair',root);
    const lanes=['left','right'].map(side=>buildLane(panels,model,data.jobs,side));
    const finding=el('div','sr-finding',root);
    const controls=el('div','sr-controls',root);
    controls.setAttribute('role','group');controls.setAttribute('aria-label','双场景回放');
    controls.addEventListener('click',e=>e.stopPropagation());
    controls.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
    const v={model,root,timer,lanes,finding,controls,end:data.end,t:0,variant:'sjf',playing:false};
    const button=(label,tip,fn)=>{
      const b=el('button','',controls,label);
      b.type='button';b.title=tip;b.setAttribute('aria-label',tip);b.onclick=fn;return b;
    };
    v.play=button('播放','播放回放',()=>emit(host,{type:v.playing?'pause':'play'}));
    v.back=button('−1','回退一个时间单位',()=>emit(host,{type:'seek',position:Math.max(0,v.t-1)}));
    v.forward=button('+1','前进一个时间单位',()=>emit(host,{type:'seek',position:Math.min(v.end,v.t+1)}));
    v.slider=el('input','sr-slider',controls);
    Object.assign(v.slider,{type:'range',min:'0',max:String(v.end),step:'1'});
    v.slider.setAttribute('aria-label','共同回放时刻');
    v.slider.oninput=()=>emit(host,{type:'seek',position:Number(v.slider.value)});
    v.jump=button('首次分歧','跳到首次分歧',()=>emit(host,{type:'seek',position:info(model,v.variant).divergence}));
    const selectLabel=el('label','sr-picker',controls,'右侧规则');
    v.select=el('select','',selectLabel);
    for(const [key,label] of Object.entries(names)) {
      const option=el('option','',v.select,label);
      option.value=key;
    }
    v.select.onchange=()=>emit(host,{type:'variant',variant:v.select.value});
    views.set(host,v);
    return v;
  }

  function resetSchedule(lane,schedule,end,unit) {
    lane.schedule=schedule;
    lane.segments.replaceChildren();
    lane.bars=schedule.map(j=>{
      const group=shape('g',{},lane.segments);
      const x=clockX(j.start,end);
      const full=clockX(j.finish,end)-x;
      shape('title',{},group,jobLabel(j)+' · '+j.start+'–'+j.finish+' '+unit);
      const bar=shape('rect',{x,y:92,width:0,height:27,rx:2,fill:colors[j.index%colors.length]},group);
      const name=shape('text',{x:x+full/2,y:110,'text-anchor':'middle',class:'sr-chiptext'},group,short(jobLabel(j),Math.max(2,Math.min(5,Math.floor(full/15)))));
      return {group,bar,name,x,full};
    });
  }
  function drawLane(lane,schedule,policy,t,end,unit) {
    if(lane.schedule!==schedule)resetSchedule(lane,schedule,end,unit);
    const active=schedule.find(j=>j.start<=t && t<j.finish);
    const completed=schedule.filter(j=>j.finish<=t).length;
    const queue=schedule.filter(j=>j.arrival<=t && j.start>t);
    if(policy==='sjf')queue.sort((a,b)=>a.duration-b.duration || byArrival(a,b));
    else queue.sort(byArrival);
    const waitingIndex=new Map(queue.map((j,i)=>[j.index,i]));
    lane.title.textContent=names[policy];
    lane.done.textContent='完成 '+completed+' / '+schedule.length;
    lane.waiting.textContent='等候区 · '+queue.length;
    lane.extra.textContent=queue.length>5?'+'+(queue.length-5):'';
    lane.remaining.textContent=active?'余 '+(active.finish-t)+' '+unit:'空闲';
    lane.tokens.forEach((token,i)=>{
      const q=waitingIndex.get(i), serving=active?.index===i;
      const visible=serving || (q!==undefined && q<5);
      token.style.opacity=visible?'1':'0';
      token.style.transform='translate('+(serving?355:q===undefined?8:8+q*57)+'px,30px)';
    });
    schedule.forEach((j,i)=>{
      const r=lane.bars[i];
      const width=Math.max(0,Math.min(r.full,clockX(t,end)-r.x));
      r.bar.setAttribute('width',width);
      r.name.style.visibility=width>=r.full-.1 && width>=21?'visible':'hidden';
    });
    const x=clockX(t,end);
    lane.cursor.setAttribute('x1',x);lane.cursor.setAttribute('x2',x);
    lane.limit.textContent=end+' '+unit;
    lane.statText.textContent=active?'当前处理 '+jobLabel(active):completed===schedule.length?'全部完成':'等待到达';
    const totalWait=schedule.reduce((a,j)=>a+Math.max(0,Math.min(t,j.start)-j.arrival),0);
    lane.support.textContent=t===end?'平均等待 '+Number((totalWait/schedule.length).toFixed(1))+' '+unit:'累计等待 '+totalWait+' '+unit;
    lane.panel.setAttribute('aria-label',names[policy]+'，'+lane.statText.textContent+'，等候 '+queue.length+' 项，'+lane.support.textContent);
  }
  function finding(model,data,t,variant) {
    if(variant==='fcfs')return '两侧采用相同规则，共用同一批到达记录，处理顺序一致。';
    if(data.divergence===null)return '在这批到达记录中，两种规则给出了相同的处理顺序。';
    const item=model.itemLabel || '任务',unit=model.unit||'分钟';
    if(t<data.divergence)return '观察两侧的等候区：处理台空出时，两种规则会先选哪一'+(item==='订单'?'笔':'项')+item+'？';
    if(t===data.end){
      const byId=new Map(data.left.map(j=>[j.id,j.wait]));
      const delayed=data.right.reduce((a,j)=>j.wait-byId.get(j.id)>a.wait-byId.get(a.id)?j:a);
      if(delayed.wait>byId.get(delayed.id))
        return jobLabel(delayed)+' 的等待从 '+byId.get(delayed.id)+' 增至 '+delayed.wait+' '+unit+'。平均值的改善伴随部分任务等待时间延长。';
    }
    const a=data.left.find(j=>j.start===data.divergence), b=data.right.find(j=>j.start===data.divergence);
    return '首次分歧在第 '+data.divergence+' '+unit+'：左侧选择 '+jobLabel(a)+'，右侧选择 '+jobLabel(b)+'。';
  }

  function render(host,model,state={},opts={}) {
    const data=schedules(model);
    let v=views.get(host);
    if(!v || v.model!==model || v.root.parentNode!==host)v=build(host,model);
    const variant=opts.summary?'sjf':state.variant==='fcfs'?'fcfs':'sjf';
    const defaultTime=opts.summary?data.end:stagePosition(model,state.stage||0,variant);
    const t=Math.max(0,Math.min(data.end,Math.round(state.position ?? defaultTime)));
    const unit=model.unit||'分钟';
    const instant=opts.instant || opts.summary || Math.abs(v.t-t)>1;
    v.root.classList.toggle('sr-instant',Boolean(instant));
    v.root.classList.toggle('sr-diverged',variant==='sjf' && data.divergence===t);
    v.root.classList.toggle('sr-static',!!opts.summary || opts.interactive===false);
    v.root.dataset.position=t;v.root.dataset.variant=variant;
    v.t=t;v.variant=variant;v.playing=!opts.summary && !!state.playing;
    v.timer.textContent='共同时间  '+t+' / '+data.end+' '+unit;
    drawLane(v.lanes[0],data.left,'fcfs',t,data.end,unit);
    drawLane(v.lanes[1],variant==='fcfs'?data.left:data.right,variant,t,data.end,unit);
    v.finding.textContent=finding(model,data,t,variant);
    v.controls.hidden=!!opts.summary || opts.interactive===false;
    v.play.textContent=v.playing?'暂停':t===data.end?'重播':'播放';
    v.play.setAttribute('aria-label',v.playing?'暂停回放':t===data.end?'重新播放':'播放回放');
    v.back.disabled=t===0;v.forward.disabled=t===data.end;
    const d=info(model,variant).divergence;
    v.jump.disabled=d===null || d===t;
    v.slider.value=String(t);v.select.value=variant;
  }
  window.TeachingScenes={...window.TeachingScenes,replay:{render,info,stagePosition}};
})();
