/* Controls for the normalized 0–100 timeline shared by the two windows. */
const CinemaControls = (() => {
  'use strict';
  const labels = new Map([
    ['curve-ribbon', '镜头距离'],
    ['wire-shape', '旋转角度'],
    ['growth-series', '增长率'],
    ['split-reveal', '对照分界'],
    ['kinetic-type', '运动进度']
  ]);
  const has = model => labels.has(model?.type);
  const between = (n, a, b) => Number.isFinite(n) && n >= a && n <= b;
  const positionOK = n => Number.isInteger(n) && between(n, 0, 100);

  function validImpulse(model, impulse) {
    if (model.type !== 'kinetic-type' || !impulse || typeof impulse !== 'object') return false;
    const count = [...model.text.replace(/\s/gu, '')].length;
    return Number.isInteger(impulse.index) && between(impulse.index, -1, count - 1) &&
      Number.isInteger(impulse.at) && between(impulse.at, 0, 90) &&
      between(impulse.x, 0, 1) && between(impulse.y, 0, 1) &&
      between(impulse.vx, -2, 2) && between(impulse.vy, -2, 2);
  }

  function apply(model, state, action) {
    if (action.type === 'cinema-position' && positionOK(action.position)) {
      return {...state, position:action.position};
    }
    if (action.type === 'cinema-throw' && validImpulse(model, action.impulse)) {
      const {index, at, x, y, vx, vy} = action.impulse;
      return {...state, impulse:{index, at, x, y, vx, vy}, position:at + 10};
    }
    return null;
  }

  function display(model, position) {
    if (model.type === 'wire-shape') return Math.round(position * 3.6) + '°';
    if (model.type === 'growth-series') {
      const rate = model.rateMin + (model.rateMax - model.rateMin) * position / 100;
      return Number(rate.toFixed(2)) + '%';
    }
    return position + '%';
  }

  function draw(box, slide, state, send, speaker = false) {
    if (speaker && box.dataset.slide !== slide.id) {
      box.replaceChildren();
      box.dataset.slide = slide.id;
    }
    box.hidden = false;
    let label = box.querySelector('.cinema-adjust');
    if (!label) {
      label = document.createElement('label');
      label.className = 'cinema-adjust';
      const title = document.createElement('span');
      title.textContent = labels.get(slide.scene.type);
      const range = document.createElement('input');
      range.type = 'range';
      range.min = 0;
      range.max = 100;
      range.step = 1;
      range.setAttribute('aria-label', title.textContent);
      const output = document.createElement('output');
      label.append(title, range, output);
      if (speaker) {
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.textContent = '恢复本步预设';
        reset.onclick = () => send({type:'reset'});
        box.append(label, reset);
      } else {
        box.querySelector('[data-step-action]').before(label);
      }
    }
    const range = label.querySelector('input');
    const value = display(slide.scene, state.position);
    range.value = state.position;
    range.setAttribute('aria-valuetext', value);
    label.querySelector('output').textContent = value;
    range.oninput = () => send({type:'cinema-position', position:range.valueAsNumber});
  }
  return {has, positionOK, validImpulse, apply, draw};
})();
