/* Author preview only. Each stop uses the same state and renderers as the projected deck. */
(() => {
  'use strict';
  let sample, index = 0, playing = false, timer;
  let stops = [];

  document.body.classList.add('playback', 'sampler-view');
  fit();
  function notify() {
    if (sample) parent.postMessage({type:'motion-sample-state', id:sample.id, index,
      total:sample.actions.length, playing}, '*');
  }
  function pause() {
    clearTimeout(timer);
    playing = false;
    notify();
  }
  function remember() {
    const s = activeSlide();
    return {id:s.id, step:stepState.get(s.id), value:parameters.get(s.id) ?? null,
      scene:s.scene ? {...sceneStates.get(s.id), playing:false} : null};
  }
  function returnTo(stop, animate=false) {
    const s = slides[byId.get(stop.id)];
    if (s !== activeSlide()) {
      setStage(s, stop.step, stop.value, true, stop.scene);
      go(byId.get(stop.id), false, false, animate);
    } else {
      setStage(s, stop.step, stop.value, !animate, stop.scene);
    }
  }
  function reset(entry) {
    clearTimeout(timer);
    clearTimeout(playTimer);
    window.TeachingContinuity?.cancel();
    const former = activeSlide();
    for (const a of elements.get(former.id).getAnimations({subtree:true})) a.cancel();
    sample = entry;
    index = 0;
    playing = false;
    const s = slides[byId.get(entry.start)];
    const initial = firstStep(s);
    returnTo({id:s.id, step:initial, value:null, scene:s.scene ? preset(s,initial) : null});
    stops = [remember()];
  }
  function apply(action, instant=false) {
    const s = activeSlide();
    if ('entrance' in action) {
      window.TeachingEntrances.chapter(elements.get(s.id), {animate:!instant});
    } else if ('stage' in action) {
      setStage(s, action.stage, null, instant);
    } else if ('page' in action) {
      const to = slides[byId.get(action.page)], step = firstStep(to);
      returnTo({id:to.id, step, value:null, scene:to.scene ? preset(to,step) : null}, !instant);
    } else if ('parameter' in action) {
      setParameter(action.parameter);
    } else if ('interact' in action) {
      handleSceneAction(action.interact);
    }
    stops[++index] = remember();
  }
  function show(entry) {
    reset(entry);
    for (let i=0; i<(entry.poster || 0); i++) apply(entry.actions[i],true);
    notify();
  }
  function next() {
    pause();
    if (sample && index < sample.actions.length) apply(sample.actions[index]);
    notify();
  }
  function prev() {
    pause();
    if (index > 0) returnTo(stops[--index], true);
    notify();
  }
  function replay(entry) {
    reset(entry);
    playing = true;
    function advancePreview() {
      if (!playing) return;
      if (index >= sample.actions.length) { pause(); return; }
      apply(sample.actions[index]);
      notify();
      timer = setTimeout(advancePreview, index < sample.actions.length ? 1350 : 650);
    }
    notify();
    if (entry.actions[0].entrance) advancePreview();
    else timer = setTimeout(advancePreview, 400);
  }
  document.addEventListener('pointerdown', () => { if (playing) pause(); }, true);
  document.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    const forward=['ArrowDown','ArrowRight','PageDown'].includes(e.key);
    if (!forward && !['ArrowUp','ArrowLeft','PageUp'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (forward) next(); else prev();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });
  window.MotionSampler = {show, replay, next, prev, pause};
  parent.postMessage({type:'motion-sample-ready'}, '*');
})();
