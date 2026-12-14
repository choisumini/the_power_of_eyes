// 스크롤 스토리 전용: 다른 섹션의 스크롤 동작은 변경하지 않습니다.
(() => {
  const story = document.querySelector('.scroll-story');
  if (!story) return;
  const screen = story.querySelector('.sticky-screen');
  const panels = story.querySelector('.story-panels');
  if (!screen || !panels) return;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  let ticking = false;

  function update() {
    const rect = story.getBoundingClientRect();
    // sticky-screen이 고정된 동안 실제로 이동할 수 있는 거리
    const distance = Math.max(1, story.offsetHeight - screen.offsetHeight);
    const progress = clamp(-rect.top / distance, 0, 1);
    panels.style.transform = `translate3d(0, ${-progress * 100}%, 0)`;
    story.dataset.progress = progress.toFixed(3); // 개발자 도구 확인용
    ticking = false;
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
})();

// 상세 화면 그룹: 그룹마다 독립적인 진행률과 설정을 사용합니다.
document.querySelectorAll('.detail-story').forEach(initDetailStory);
function initDetailStory(story) {
  const screen = story.querySelector('.sticky-screen');
  const panels = story.querySelector('.story-panels');
  if (!screen || !panels) return;
  const clamp = n => Math.max(0, Math.min(1, n));
  const start = clamp(Number(story.dataset.start ?? 0));
  const end = Math.max(start + 0.001, clamp(Number(story.dataset.end ?? 1)));
  let ticking = false;
  function update() {
    const distance = Math.max(1, story.offsetHeight - screen.offsetHeight);
    const progress = clamp(-story.getBoundingClientRect().top / distance);
    const movement = clamp((progress - start) / (end - start));
    panels.style.transform = `translate3d(0, ${-movement * 100}%, 0)`;
    story.dataset.progress = progress.toFixed(3);
    ticking = false;
  }
  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
}

// 상세 화면의 이미지를 미리 디코딩하고, 준비되면 한 번에 전환합니다.
(() => {
  const link = document.querySelector('.category-nav a[href="#protection"]');
  const target = document.getElementById('protection');
  const intro = document.querySelector('.scroll-story:not(.detail-story)');
  if (!link || !target || !intro) return;
  const ready = Promise.all(Array.from(target.querySelectorAll('img'), img => {
    img.loading = 'eager';
    return img.decode().then(() => true, () => false);
  }));
  let opening = false;
  link.addEventListener('click', async event => {
    event.preventDefault();
    if (opening) return;
    opening = true;
    link.setAttribute('aria-busy', 'true');
    try {
      if (!(await ready).every(Boolean)) {
        alert('이미지를 불러오지 못했습니다. 이미지 파일을 확인한 후 새로고침해 주세요.');
        return;
      }
      // 소개 영역을 스크롤 문서에서 제외하여 03 화면이 최상단이 됩니다.
      intro.hidden = true;
      resetCrop(target);
      target.hidden = false;
      target.querySelector('.story-panels').style.transform = 'translate3d(0, 0, 0)';
      target.dataset.progress = '0.000';
      window.scrollTo({ top: 0, behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
    } finally {
      opening = false;
      link.removeAttribute('aria-busy');
    }
  });
  // INTRO: 상세 그룹을 닫고 소개 첫 화면으로 복귀합니다.
  document.querySelectorAll('.detail-story .nazar-intro').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.detail-story').forEach(group => {
        group.hidden = true;
        resetCrop(group);
        group.querySelector('.story-panels').style.transform = 'translate3d(0, 0, 0)';
        group.dataset.progress = '0.000';
      });
      intro.hidden = false;
      intro.querySelector('.story-panels').style.transform = 'translate3d(0, 0, 0)';
      intro.dataset.progress = '0.000';
      window.scrollTo({ top: 0, behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
    });
  });
})();

// Four-click cycle: original → crop → orbit → crop → original.
const orbitControllers = new WeakMap();
function resetCrop(group) {
  group.querySelectorAll('.crop-gallery').forEach(gallery => orbitControllers.get(gallery)?.reset());
}

document.querySelectorAll('.crop-gallery').forEach(gallery => {
  const trigger = gallery.querySelector('.crop-trigger');
  if (!trigger) return;
  const read = (el, key) => Number(el.style.getPropertyValue('--' + key));
  const cx = read(trigger,'x') + read(trigger,'w') / 2;
  const cy = read(trigger,'y') + read(trigger,'h') / 2;
  const items = [...gallery.querySelectorAll('.nazar-photo:not(.crop-trigger)')].map(el => ({
    el, x: read(el,'x') + read(el,'w') / 2, y: read(el,'y') + read(el,'h') / 2,
    dx:0, dy:0, scale:1
  })).sort((a,b) => Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx));
  const radiusX = 475;
  const radiusY = Math.min(cy-247,960-cy)-105;
  const period = 26000;
  const duration = 1100;
  let state = 0, frame = 0, start = 0;
  let from = [];
  function paint(item, dx, dy, scale) {
    Object.assign(item,{dx,dy,scale});
    item.el.style.zIndex = item.y + dy > cy ? "3" : "1";
    item.el.style.transform = `translate(calc(${dx} * var(--u)), calc(${dy} * var(--u))) scale(${scale})`;
  }
  function animate(now) {
    const elapsed = now-start;
    const t = Math.min(1,elapsed/duration);
    const ease = t*t*(3-2*t);
    items.forEach((item,i) => {
      const angle = -Math.PI*0.875 + i*2*Math.PI/items.length + Math.max(0,elapsed-duration)*2*Math.PI/period;
      const orbit = state===2;
      const dx = orbit ? cx+radiusX*Math.cos(angle)-item.x : 0;
      const dy = orbit ? cy+radiusY*Math.sin(angle)-item.y : 0;
      // Enlarge only near the foreground center (6 o'clock).
      const focusDistance = Math.abs(Math.atan2(Math.sin(angle-Math.PI/2),Math.cos(angle-Math.PI/2)));
      const focusWidth = Math.PI/items.length;
      const focus = Math.max(0,1-focusDistance/focusWidth);
      const focusEase = focus*focus*(3-2*focus);
      // The third crop in each gallery is slightly smaller only in orbit.
      const cropSrc = item.el.querySelector('.crop-overlay')?.getAttribute('src') || '';
      const sizeFactor = /(?:^|\/)[1-6]-3c\.(?:png|jpe?g)$/i.test(cropSrc) ? 0.92 : 1;
      const scale = orbit ? (0.70 + 0.30*focusEase)*sizeFactor : 1;
      const f = from[i];
      paint(item,f.dx+(dx-f.dx)*ease,f.dy+(dy-f.dy)*ease,f.scale+(scale-f.scale)*ease);
    });
    if (state===2 || t<1) frame=requestAnimationFrame(animate);
    else { frame=0; items.forEach(item=>{item.el.style.removeProperty('transform');item.el.style.removeProperty('z-index');}); gallery.classList.remove('orbit-layer'); }
  }
  function move() {
    cancelAnimationFrame(frame);
    from=items.map(({dx,dy,scale})=>({dx,dy,scale}));
    start=performance.now();
    gallery.classList.add('orbit-layer');
    frame=requestAnimationFrame(animate);
  }
  function toggleCrop() {
    state=(state+1)%4;
    gallery.classList.toggle('is-cropped',state!==0);
    trigger.setAttribute('aria-pressed',String(state!==0));
    if(state===2 || state===3) move();
  }
  orbitControllers.set(gallery,{reset(){
    cancelAnimationFrame(frame); frame=0; state=0;
    gallery.classList.remove('is-cropped','orbit-layer');
    trigger.setAttribute('aria-pressed','false');
    items.forEach(item=>{Object.assign(item,{dx:0,dy:0,scale:1});item.el.style.removeProperty('transform');item.el.style.removeProperty('z-index');});
  }});
  trigger.addEventListener('click',toggleCrop);
  trigger.addEventListener('keydown',event=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)toggleCrop();}
  });
});

// NEXT: 같은 상세 그룹 구조를 재사용하여 다음 그룹으로 전환합니다.
document.querySelectorAll('[data-next]').forEach(button => {
  const target = document.getElementById(button.dataset.next);
  const current = button.closest('.scroll-story');
  if (!target || !current || target === current) return;
  const ready = Promise.all(Array.from(target.querySelectorAll('img'), img => img.decode().then(() => true, () => false)));
  button.addEventListener('click', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (!(await ready).every(Boolean)) {
        alert('이미지를 불러오지 못했습니다. 이미지 파일을 확인해 주세요.');
        return;
      }
      if (current.hidden) return;
      current.hidden = true;
      resetCrop(current);
      resetCrop(target);
      target.hidden = false;
      target.querySelector('.story-panels').style.transform = 'translate3d(0, 0, 0)';
      target.dataset.progress = '0.000';
      window.scrollTo({ top: 0, behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
    } finally { button.disabled = false; }
  });
});
