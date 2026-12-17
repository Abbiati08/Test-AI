import './style.css';
import { createScene, FINISHES } from './scene.js';

const body = document.body;
const loader = document.getElementById('loader');
const loaderWord = loader.querySelector('.loader__word');
const loadCount = document.getElementById('loadCount');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Split del testo in parole ---------- */

function splitWords(root) {
  let index = 0;
  const walk = (node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) {
        const words = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        for (const part of words) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(' '));
            continue;
          }
          const outer = document.createElement('span');
          outer.className = 'w';
          const inner = document.createElement('span');
          inner.className = 'wi';
          inner.textContent = part;
          inner.style.setProperty('--i', index++);
          outer.appendChild(inner);
          frag.appendChild(outer);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    }
  };
  walk(root);
}

document.querySelectorAll('[data-split]').forEach(splitWords);

/* ---------- Scena 3D ---------- */

let scene = null;
try {
  scene = createScene(document.getElementById('gl'));
} catch (err) {
  console.error('WebGL non disponibile:', err);
  body.classList.add('no-webgl');
}

/* ---------- Preloader ---------- */

function runLoader() {
  loaderWord.classList.add('in');
  const duration = reduceMotion ? 300 : 1600;
  const start = performance.now();

  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    loadCount.textContent = String(Math.round(eased * 100));
    if (t < 1) {
      requestAnimationFrame(tick);
    } else {
      setTimeout(finishLoader, 260);
    }
  };
  requestAnimationFrame(tick);
}

function finishLoader() {
  loader.classList.add('done');
  body.classList.remove('loading');
  initPage();
  setTimeout(() => loader.remove(), 1300);
}

/* ---------- Animazioni e interazioni ---------- */

function initPage() {
  // Rivelazioni allo scroll
  const revealTargets = document.querySelectorAll('.reveal, [data-split]:not(.loader__word)');
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    },
    { threshold: 0.18, rootMargin: '0px 0px -6% 0px' }
  );
  revealTargets.forEach((el) => io.observe(el));

  // Contatori numerici
  const counters = document.querySelectorAll('[data-count]');
  const counterIO = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        animateCount(entry.target);
        counterIO.unobserve(entry.target);
      }
    },
    { threshold: 0.6 }
  );
  counters.forEach((el) => counterIO.observe(el));

  // Scroll: scena, barra e header
  const progressFill = document.getElementById('progressFill');
  const progressNum = document.getElementById('progressNum');
  const header = document.getElementById('siteHeader');
  const sections = Array.from(document.querySelectorAll('[data-section]'));
  let lastY = window.scrollY;
  let ticking = false;

  const onScroll = () => {
    const y = window.scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, y / max));

    if (scene) scene.setScroll(p);
    progressFill.style.transform = `scaleY(${p})`;

    const mid = y + window.innerHeight * 0.5;
    let current = 0;
    sections.forEach((s, i) => {
      if (s.offsetTop <= mid) current = i;
    });
    progressNum.textContent = String(current + 1).padStart(2, '0');

    header.classList.toggle('scrolled', y > 40);
    if (y > lastY + 6 && y > window.innerHeight * 0.7) {
      header.classList.add('hidden');
    } else if (y < lastY - 6 || y < 80) {
      header.classList.remove('hidden');
    }
    lastY = y;
    ticking = false;
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    },
    { passive: true }
  );
  onScroll();

  // Selezione modello
  const modelButtons = Array.from(document.querySelectorAll('.model'));
  modelButtons.forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.classList.contains('is-active') ? 'true' : 'false');
    btn.addEventListener('click', () => {
      modelButtons.forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', 'true');
      const idx = Number(btn.dataset.model);
      if (scene) scene.setFinish(idx);
      document.documentElement.style.setProperty('--accent-soft', FINISHES[idx]?.rim || '#ffb066');
    });
  });

  // Parallasse del mouse
  if (scene && !reduceMotion) {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') return;
        scene.setPointer(
          (e.clientX / window.innerWidth) * 2 - 1,
          (e.clientY / window.innerHeight) * 2 - 1
        );
      },
      { passive: true }
    );
  }

  initCursor();
  initMagnetic();
}

function animateCount(el) {
  const target = Number(el.dataset.count);
  const duration = reduceMotion ? 1 : 1500;
  const start = performance.now();
  const fmt = new Intl.NumberFormat('it-IT');

  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt.format(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- Cursore personalizzato ---------- */

function initCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const cursor = document.querySelector('.cursor');
  const dot = cursor.querySelector('.cursor__dot');
  const ring = cursor.querySelector('.cursor__ring');
  const label = ring.querySelector('span');

  let mx = window.innerWidth / 2;
  let my = window.innerHeight / 2;
  let dx = mx;
  let dy = my;
  let rx = mx;
  let ry = my;

  window.addEventListener(
    'pointermove',
    (e) => {
      mx = e.clientX;
      my = e.clientY;
    },
    { passive: true }
  );

  const loop = () => {
    dx += (mx - dx) * 0.85;
    dy += (my - dy) * 0.85;
    rx += (mx - rx) * 0.16;
    ry += (my - ry) * 0.16;
    dot.style.setProperty('--tx', `${dx}px`);
    dot.style.setProperty('--ty', `${dy}px`);
    ring.style.setProperty('--tx', `${rx}px`);
    ring.style.setProperty('--ty', `${ry}px`);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const hoverables = document.querySelectorAll('a, button, [data-cursor]');
  hoverables.forEach((el) => {
    el.addEventListener('pointerenter', () => {
      cursor.classList.add('is-hover');
      label.textContent = el.dataset.cursor || '';
    });
    el.addEventListener('pointerleave', () => {
      cursor.classList.remove('is-hover');
      label.textContent = '';
    });
  });
}

/* ---------- Bottoni magnetici ---------- */

function initMagnetic() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (reduceMotion) return;

  document.querySelectorAll('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * 0.28;
      const y = (e.clientY - (r.top + r.height / 2)) * 0.38;
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  });
}

/* ---------- Avvio ---------- */

runLoader();
