'use strict';

// Portfolio navigation. Every page remains readable without JavaScript.
const slides = [...document.querySelectorAll('.slide')];
const nav = document.querySelector('#site-nav');
const menu = document.querySelector('.menu-toggle');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const dialog = document.querySelector('#project-dialog');
const pageNames = slides.map(slide => slide.dataset.pageName);
document.querySelector('#page-total').textContent = String(slides.length).padStart(2, '0');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let current = -1;
const deck = document.querySelector('.deck');
let pendingNavigation = null;
let scrollFrame = 0;
let settledTimer;
let touchStart = null;

function indexFromHash() {
  const requested = location.hash.slice(1);
  const hash = ({ about: 'introduction', experience: 'education' })[requested] || requested;
  const index = slides.findIndex(slide => slide.id === hash);
  return index < 0 ? 0 : index;
}

function closeMenu() {
  nav.classList.remove('is-open');
  menu.setAttribute('aria-expanded', 'false');
  menu.lastElementChild.textContent = '＋';
}

function activate(index, historyMode = 'replace') {
  if (index < 0 || index >= slides.length) return;
  const old = current;
  current = index;
  if (old !== index) {
    slides.forEach((slide, i) => {
      const active = i === index;
      slide.classList.toggle('is-active', active);
      // Adjacent sections can be partly visible while scrolling; their
      // content and links must remain available to users.
    });
    nav.querySelectorAll('[data-page]').forEach(link => {
      if (Number(link.dataset.page) === index) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    document.querySelector('#page-number').textContent = String(index + 1).padStart(2, '0');
    document.querySelector('#page-name').textContent = pageNames[index];
    document.querySelector('#live-status').textContent = `${pageNames[index]}, section ${index + 1} of ${slides.length}`;
  }
  const hash = `#${slides[index].id}`;
  if (location.hash !== hash && historyMode === 'push') history.pushState(null, '', hash);
  if (location.hash !== hash && historyMode === 'replace') history.replaceState(null, '', hash);
}

function sectionTop(index) {
  // Positions relative to the deck, including a partly scrolled oversized slide.
  return slides[index].offsetTop;
}

function visibleIndex() {
  const middle = deck.scrollTop + deck.clientHeight * .5;
  for (let i = 0; i < slides.length; i++) {
    if (middle < sectionTop(i) + slides[i].offsetHeight) return i;
  }
  return slides.length - 1;
}

function navigate(index, { historyMode = 'push', initial = false } = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= slides.length) return;
  closeMenu();
  // Navigation uses the browser's own scroll engine; wheel and vertical touch
  // gestures are never cancelled or held by an artificial page-transition lock.
  pendingNavigation = index;
  activate(index, historyMode);
  const top = sectionTop(index);
  deck.scrollTo({ top, behavior: initial || reducedMotion.matches ? 'instant' : 'smooth' });
  if (initial || Math.abs(deck.scrollTop - top) < 2) pendingNavigation = null;
}

function syncFromScroll() {
  scrollFrame = 0;
  if (pendingNavigation !== null) {
    if (Math.abs(deck.scrollTop - sectionTop(pendingNavigation)) < 3) pendingNavigation = null;
    else return;
  }
  activate(visibleIndex(), 'replace');
}

function settleScroll() {
  clearTimeout(settledTimer);
  pendingNavigation = null;
  syncFromScroll();
}

document.body.classList.add('js-deck');
navigate(indexFromHash(), { historyMode: 'replace', initial: true });

// Native wheel/touch scrolling moves the deck without auto-snapping back.
// Only the active navigation indicator is synchronized.
deck.addEventListener('scroll', () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(syncFromScroll);
  clearTimeout(settledTimer);
  settledTimer = setTimeout(settleScroll, 160);
}, { passive: true });
deck.addEventListener('scrollend', settleScroll, { passive: true });

function releaseProgrammaticNavigation() {
  pendingNavigation = null;
}
deck.addEventListener('wheel', releaseProgrammaticNavigation, { passive: true });
deck.addEventListener('touchstart', releaseProgrammaticNavigation, { passive: true });
deck.addEventListener('pointerdown', releaseProgrammaticNavigation, { passive: true });

document.addEventListener('click', event => {
  const control = event.target.closest('[data-page]');
  if (!control || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(Number(control.dataset.page));
});
previous.addEventListener('click', () => navigate(current - 1));
next.addEventListener('click', () => navigate(current + 1));
window.addEventListener('popstate', () => navigate(indexFromHash(), { historyMode: 'none' }));
window.addEventListener('hashchange', () => navigate(indexFromHash(), { historyMode: 'none' }));
menu.addEventListener('click', () => {
  const expanded = menu.getAttribute('aria-expanded') === 'true';
  nav.classList.toggle('is-open', !expanded);
  menu.setAttribute('aria-expanded', String(!expanded));
  menu.lastElementChild.textContent = expanded ? '＋' : '−';
});
document.addEventListener('click', event => {
  if (!nav.contains(event.target) && !menu.contains(event.target)) closeMenu();
});

// Read long sections normally before crossing their boundaries.
function canReadMore(direction) {
  const start = sectionTop(current);
  const end = Math.max(start, start + slides[current].offsetHeight - deck.clientHeight);
  return direction > 0 ? deck.scrollTop < end - 3 : deck.scrollTop > start + 3;
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeMenu(); return; }
  if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      event.target.closest('input, textarea, select, [contenteditable]')) return;
  const vertical = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
  if (vertical && canReadMore(vertical)) {
    event.preventDefault();
    releaseProgrammaticNavigation();
    const amount = event.key.startsWith('Page') ? deck.clientHeight * .85 : 100;
    deck.scrollBy({ top: amount * vertical, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    return;
  }
  const keys = { ArrowRight: current + 1, ArrowDown: current + 1, PageDown: current + 1,
    ArrowLeft: current - 1, ArrowUp: current - 1, PageUp: current - 1, Home: 0, End: slides.length - 1 };
  if (keys[event.key] === undefined) return;
  event.preventDefault();
  if (!event.repeat) navigate(keys[event.key]);
});

// Horizontal touch swipes still switch slides. Vertical swipes use the native
// scroller throughout, including at the top and bottom of long sections.
deck.addEventListener('touchstart', event => {
  if (event.touches.length !== 1 || dialog.open || nav.classList.contains('is-open')) {
    touchStart = null;
    return;
  }
  const touch = event.touches[0];
  touchStart = { x: touch.clientX, y: touch.clientY, index: current };
}, { passive: true });
deck.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
deck.addEventListener('touchend', event => {
  if (!touchStart || touchStart.index !== current || !event.changedTouches.length) {
    touchStart = null;
    return;
  }
  const point = event.changedTouches[0];
  const dx = point.clientX - touchStart.x;
  const dy = point.clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) navigate(current + (dx < 0 ? 1 : -1));
}, { passive: true });

// Project descriptions for the portfolio detail dialogs.
const projects = {
  assistant: {
    title: 'ALRED — Personal AI Assistant',
    description: 'ALRED is an ongoing personal macOS assistant project. Its goal is a responsive voice experience that combines locally hosted language models, speech processing and a holographic interface.',
    features: [
      'Local AI: Llama 3.2 3B running through Ollama.',
      'Voice pipeline: Sarvam Saaras v4 speech recognition, Sherpa-ONNX and WeSpeaker CAM++ voice identification, and macOS speech synthesis.',
      'Mac integration: Swift Accessibility helper for interacting with macOS.',
      'Interface: React, TypeScript and a Three.js hologram with custom GPU shaders.',
      'Architecture: Tauri and Rust desktop shell, Python and FastAPI backend, and SQLite for local data.'
    ],
    tech: 'Tauri · Rust · React · TypeScript · Python · FastAPI'
  },
  dispenser: { title: 'Wheel-Driven Seed Dispenser', description: 'This project is a CAD design only. The planned ground wheel transfers rotation through a gear pair to a metering disc intended to release seeds as the dispenser moves. A working physical prototype is not claimed.', features: ['Ground wheel and spur gear transmission', 'Seed-metering disc and hopper arrangement', 'Supporting frame and discharge mechanism'], tech: 'CAD · Mechanical design' }
};
let dialogTrigger = null;
document.querySelectorAll('[data-project]').forEach(button => button.addEventListener('click', () => {
  const project = projects[button.dataset.project];
  if (!project) return;
  dialogTrigger = button;
  document.querySelector('#dialog-title').textContent = project.title;
  document.querySelector('#dialog-description').textContent = project.description;
  document.querySelector('#dialog-tech').textContent = project.tech;
  const list = document.querySelector('#dialog-features');
  list.replaceChildren(...project.features.map(feature => {
    const item = document.createElement('li'); item.textContent = feature; return item;
  }));
  dialog.showModal();
}));
dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => dialogTrigger?.focus({ preventScroll: true }));


// Campus images are bundled locally; source-page links remain available if an image fails.
document.querySelectorAll('.campus-image').forEach(img => {
  const fallback = () => { img.hidden = true; };
  img.addEventListener('error', fallback, { once: true });
  if (img.complete && !img.naturalWidth) fallback();
});
