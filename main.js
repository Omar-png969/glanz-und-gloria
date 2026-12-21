if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
/* =========================================================
   GLANZ & GLORIA — Interaktionen
   ========================================================= */
gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Smooth Scroll (Lenis) ---------- */
ScrollTrigger.config({ ignoreMobileResize: true });
const lenis = new Lenis({ syncTouch: false, duration: 1.15, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: !reduce });
lenis.on('scroll', ScrollTrigger.update);
const siteHeader = document.querySelector(".site-header");
const setHeaderState = () => siteHeader && siteHeader.classList.toggle("is-scrolled", window.scrollY > 40);
lenis.on("scroll", setHeaderState); window.addEventListener("scroll", setHeaderState, { passive: true }); setHeaderState();
gsap.ticker.add(t => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
window.lenis = lenis;

document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (id.length < 2) { e.preventDefault(); lenis.scrollTo(0); return; }
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    closeMenu();
    lenis.scrollTo(el, { offset: 0, duration: 1.6 });
  });
});

/* ---------- Menu ---------- */
const menu = document.querySelector('.menu');
const menuBtn = document.querySelector('.menu-btn');
function openMenu() { document.body.classList.add('menu-open'); menu.setAttribute('aria-hidden', 'false'); lenis.stop(); }
function closeMenu() {
  document.body.classList.remove('menu-open'); menu.setAttribute('aria-hidden', 'true'); lenis.start();
  setTimeout(() => { menu.classList.remove('sub-active'); menu.querySelectorAll('.menu-sub').forEach(s => s.classList.remove('is-active')); }, 600);
}
menuBtn.addEventListener('click', () => document.body.classList.contains('menu-open') ? closeMenu() : openMenu());
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); closeQuiz(); } });
menu.querySelectorAll('.has-sub').forEach(b => b.addEventListener('click', () => {
  menu.classList.add('sub-active');
  document.getElementById(b.dataset.sub).classList.add('is-active');
}));
menu.querySelectorAll('.menu-back').forEach(b => b.addEventListener('click', () => {
  menu.classList.remove('sub-active');
  b.closest('.menu-sub').classList.remove('is-active');
}));

/* ---------- Hero: Wörter splitten + Slider ---------- */
document.querySelectorAll('.hero-title').forEach(t => {
  t.innerHTML = t.innerHTML.split(/<br\s*\/?>/i).map(line =>
    line.trim().split(/\s+/).map(w => `<span class="w"><span>${w}</span></span>`).join(' ')
  ).join('<br>');
  t.querySelectorAll('.w > span').forEach((s, i) => s.style.transitionDelay = (i * 0.06) + 's');
});

const slides = [...document.querySelectorAll('.hero-slide')];
const titles = [...document.querySelectorAll('.hero-title')];
const tabs = [...document.querySelectorAll('.hero-tab')];
const DUR = 7000;
let cur = 0, timer;
document.documentElement.style.setProperty('--dur', DUR / 1000 + 's');

// Einstiegs-Animation: erster Titel startet verdeckt
titles[0].classList.remove('is-active');
requestAnimationFrame(() => setTimeout(() => titles[0].classList.add('is-active'), 250));

function goTo(i) {
  if (i === cur) return;
  const prev = cur; cur = i;
  slides[prev].classList.remove('is-active'); slides[cur].classList.add('is-active');
  if (titles.length > 1) {
    titles[prev].classList.remove('is-active'); titles[prev].classList.add('is-leaving');
    setTimeout(() => titles[prev].classList.remove('is-leaving'), 900);
    setTimeout(() => titles[cur].classList.add('is-active'), 550);
  }
  tabs.forEach((t, k) => {
    t.classList.remove('is-active', 'is-done');
    void t.offsetWidth;
    if (k < cur) t.classList.add('is-done');
  });
  tabs[cur].classList.add('is-active');
  restart();
}
function restart() { clearTimeout(timer); timer = setTimeout(() => goTo((cur + 1) % slides.length), DUR); }
tabs.forEach((t, k) => t.addEventListener('click', () => goTo(k)));
restart();

// Hero-Parallax beim Rausscrollen
gsap.to('.hero-media', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
gsap.to('.hero-content, .hero-bento', { yPercent: -25, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '30% top', end: 'bottom top', scrub: true } });

/* ---------- Horizontale Galerie (gepinnt) ----------
   Wird vor den übrigen Triggern angelegt, damit deren Startpunkte
   den Pin-Abstand korrekt einrechnen. Unter 900px: natives Wischen. */
const hGallery = document.querySelector('.hgallery');
if (hGallery) {
  const track = hGallery.querySelector('.hgallery-track');
  const dist = () => Math.max(0, track.scrollWidth - innerWidth);
  gsap.matchMedia().add('(min-width: 900px)', () => {
    gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: hGallery, start: 'top top', end: () => '+=' + dist(),
        pin: true, scrub: 0.8, anticipatePin: 1, invalidateOnRefresh: true
      }
    });
  });
}

/* ---------- Zeilen-Reveal für Caps-Headlines ---------- */
document.querySelectorAll('.reveal-lines').forEach(h => {
  h.querySelectorAll('.l').forEach(l => { l.innerHTML = `<span>${l.innerHTML}</span>`; });
  gsap.from(h.querySelectorAll('.l > span'), {
    yPercent: 105, duration: 1.2, ease: 'expo.out', stagger: 0.09,
    scrollTrigger: { trigger: h, start: 'top 85%' }
  });
});
document.querySelectorAll('.fade-up').forEach(el => {
  gsap.to(el, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
});

/* ---------- Parallax für alles mit data-speed ---------- */
document.querySelectorAll('[data-speed]').forEach(el => {
  const s = parseFloat(el.dataset.speed);
  const sec = el.closest('section');
  gsap.fromTo(el, { y: () => -s * innerHeight * 0.6 }, {
    y: () => s * innerHeight * 0.6, ease: 'none',
    scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
  });
});

// Geschichte: Text und Bilder gestaffelt einblenden
gsap.from('.history-text > *', {
  y: 30, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .07,
  scrollTrigger: { trigger: '.history', start: 'top 70%' }
});
gsap.from('.history-photos figure', {
  y: 40, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .1,
  scrollTrigger: { trigger: '.history-photos', start: 'top 85%' }
});

/* ---------- Process ---------- */
gsap.fromTo('.process-bg', { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.process', start: 'top bottom', end: 'bottom top', scrub: true } });
gsap.to('.process-circle', { rotate: 120, ease: 'none', scrollTrigger: { trigger: '.process', start: 'top bottom', end: 'bottom top', scrub: true } });
gsap.from('.arch', {
  opacity: 0, y: 60, clipPath: 'inset(0 0 100% 0)', duration: 1.3, ease: 'expo.out', stagger: .12,
  scrollTrigger: { trigger: '.arches', start: 'top 80%' }
});

/* ---------- Team marquee (Scroll-gesteuert + Grundbewegung) ---------- */
document.querySelectorAll('.marquee').forEach(m => {
  const track = m.querySelector('.marquee-track');
  track.innerHTML += track.innerHTML; // verdoppeln für Endlosschleife
  const dir = parseFloat(m.dataset.dir);
  let x = dir > 0 ? -0.5 : 0, vel = 0;
  lenis.on('scroll', e => { vel = e.velocity; });
  gsap.ticker.add(() => {
    const w = track.scrollWidth / 2;
    x += dir * (0.00018 + Math.abs(vel) * 0.00012);
    if (x <= -1) x += 1; if (x > 0) x -= 1;
    track.style.transform = `translate3d(${x * w}px,0,0)`;
    vel *= 0.92;
  });
});

/* ---------- Services: Einträge reinfahren ---------- */
gsap.utils.toArray('.service').forEach(s => {
  gsap.from(s.querySelectorAll('h3, .btn, .img-zoom, .service-media p'), {
    y: 50, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .08,
    scrollTrigger: { trigger: s, start: 'top 80%' }
  });
  gsap.fromTo(s.querySelector('.img-zoom img'), { scale: 1.2 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: s, start: 'top bottom', end: 'bottom top', scrub: true } });
});

const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- Sustainability ---------- */
document.querySelectorAll('.ornament .draw > *').forEach(p => {
  const len = p.getTotalLength ? p.getTotalLength() : 600;
  gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, {
    strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.ornament', start: 'top 90%', end: 'bottom 50%', scrub: true }
  });
});

/* ---------- CTA Bild-Zoom ---------- */
gsap.fromTo('.cta-bg', { scale: 1.3 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'bottom top', scrub: true } });

/* ---------- Header: Logo-Farbe je nach Untergrund ---------- */
// (Logo bleibt farbig, Buttons bleiben dunkel-transparent wie im Vorbild)

/* ---------- Reinigungs-Check (Quiz) ---------- */
const QUESTIONS = [
  { q: 'Was sollen wir reinigen?', a: [['Büro / Gewerbe', 'buero'], ['Praxis / Kanzlei', 'praxis'], ['Wohnung / Haus', 'wohnung'], ['Fenster & Glas', 'fenster']] },
  { q: 'Wie groß ist die Fläche?', a: [['Bis 100 m²', 's'], ['100 – 500 m²', 'm'], ['Über 500 m²', 'l']] },
  { q: 'Wie oft brauchst du uns?', a: [['Einmalig', 'once'], ['Wöchentlich', 'weekly'], ['Täglich', 'daily']] }
];
const RESULTS = {
  buero: ['Glanz & Gloria Business', 'Unterhaltsreinigung nach festem Plan: Arbeitsplätze, Küchen, Sanitär und Meetingräume, mit festem Ansprechpartner.'],
  praxis: ['Glanz & Gloria Hygiene', 'Reinigung nach Hygieneplan mit dokumentierter Desinfektion, ideal für Praxen, Studios und Kanzleien.'],
  wohnung: ['Glanz & Gloria Home', 'Gründliche Wohnungs- oder Grundreinigung, auch bei Umzug und Übergabe, mit Abnahmegarantie.'],
  fenster: ['Glanz & Gloria Glas', 'Streifenfreie Fenster-, Rahmen- und Fassadenreinigung mit Osmose-Technik.']
};
const modal = document.querySelector('.quiz-modal');
const stage = modal.querySelector('.quiz-stage');
const bar = modal.querySelector('.quiz-progress i');
let answers = [];
function renderQ(i) {
  bar.style.width = (i / QUESTIONS.length * 100) + '%';
  if (i >= QUESTIONS.length) {
    const [name, text] = RESULTS[answers[0]];
    const freq = { once: 'einmalig', weekly: 'wöchentlich', daily: 'täglich' }[answers[2]];
    stage.innerHTML = `<div class="quiz-result quiz-anim"><h3>Dein Paket:<br>${name}</h3><p>${text} Empfohlener Rhythmus: <strong>${freq}</strong>.</p>
      <a href="#angebot" class="btn btn-cream"><span class="btn-bg"></span><span class="btn-text">Angebot anfordern</span><span class="btn-arrow"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></span></a></div>`;
    stage.querySelector('a').addEventListener('click', e => { e.preventDefault(); closeQuiz(); lenis.scrollTo('#angebot', { duration: 1.6 }); });
    return;
  }
  const Q = QUESTIONS[i];
  stage.innerHTML = `<div class="quiz-anim"><h3>${Q.q}</h3><div class="quiz-opts">${Q.a.map(([t, v]) => `<button data-v="${v}">${t}<span>→</span></button>`).join('')}</div></div>`;
  stage.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { answers[i] = b.dataset.v; renderQ(i + 1); }));
}
function openQuiz(e) { if (e && e.preventDefault) e.preventDefault(); if (document.body.classList.contains('menu-open')) closeMenu(); answers = []; renderQ(0); modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); lenis.stop(); }
function closeQuiz() { if (!modal.classList.contains('open')) return; modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); lenis.start(); }
document.querySelectorAll('[data-quiz-open]').forEach(b => b.addEventListener('click', openQuiz));
modal.querySelector('.quiz-close').addEventListener('click', closeQuiz);
modal.addEventListener('click', e => { if (e.target === modal) closeQuiz(); });

/* ---------- Zähler (Galerie-Karten, Einsatzgebiet) ----------
   IntersectionObserver statt ScrollTrigger, weil die Karten in der
   Galerie horizontal verschoben werden. */
const fmt = new Intl.NumberFormat('de-DE');
const countIO = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    const el = en.target; countIO.unobserve(el);
    const to = parseFloat(el.dataset.to) || 0;
    if (reduce) { el.textContent = fmt.format(to); return; }
    const o = { v: 0 };
    gsap.to(o, { v: to, duration: to > 100 ? 2.2 : 1.6, ease: 'power3.out', onUpdate: () => { el.textContent = fmt.format(Math.round(o.v)); } });
  });
}, { threshold: 0.6 });
document.querySelectorAll('.count[data-to]').forEach(el => countIO.observe(el));

/* ---------- Einsatzgebiet: funkelnde Punkte im Kreis ---------- */
const dotsG = document.querySelector('.coverage-map .dots');
if (dotsG) {
  const NS = 'http://www.w3.org/2000/svg';
  const CX = 400, CY = 520, R = 400;
  // sichtbarer Bereich (viewBox 800×800, preserveAspectRatio xMidYMin slice)
  const box = dotsG.ownerSVGElement.getBoundingClientRect();
  const scale = Math.max(box.width / 800, box.height / 800) || 1;
  const visH = Math.min(800, box.height / scale), visW = Math.min(800, box.width / scale);
  const x0 = 400 - visW / 2 + 20, x1 = 400 + visW / 2 - 20;
  let n = 0, guard = 0;
  while (n < 42 && guard++ < 3000) {
    const x = rand(x0, x1), y = rand(130, visH - 16);
    if (Math.hypot(x - CX, y - CY) > R - 20) continue;
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1));
    c.setAttribute('r', rand(1.6, 3.4).toFixed(1));
    c.style.setProperty('--t', rand(2.4, 4.8).toFixed(2) + 's');
    c.style.setProperty('--d', (-rand(0, 5)).toFixed(2) + 's');
    dotsG.appendChild(c); n++;
  }
}

/* ---------- Branchen: Bild folgt dem Cursor ---------- */
if (matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('.ind-list a').forEach(a => {
    const img = a.querySelector('.ind-img');
    if (!img) return;
    const xTo = gsap.quickTo(img, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(img, 'y', { duration: 0.6, ease: 'power3.out' });
    a.addEventListener('mouseenter', e => {
      const r = a.getBoundingClientRect();
      gsap.set(img, { x: e.clientX - r.left, y: e.clientY - r.top });
    });
    a.addEventListener('mousemove', e => {
      const r = a.getBoundingClientRect();
      xTo(e.clientX - r.left); yTo(e.clientY - r.top);
    });
  });
}

/* ---------- Angebots-Formular ----------
   HINWEIS: Aktuell wird NICHTS versendet (Demo). Für den Livebetrieb muss
   ein Backend oder Formular-Dienst angebunden werden (z. B. eigener
   Endpoint per fetch(), Formspree, Netlify Forms o. Ä.), inkl. Datenschutz-
   hinweis und Double-Opt-in, falls erforderlich. */
const offerForm = document.querySelector('.offer-card');
if (offerForm) {
  const note = offerForm.querySelector('.offer-note');
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
  const fieldOf = el => el.closest('.field') || el.closest('.consent');
  offerForm.addEventListener('input', e => { const f = fieldOf(e.target); f && f.classList.remove('is-invalid'); });
  offerForm.addEventListener('change', e => { const f = fieldOf(e.target); f && f.classList.remove('is-invalid'); });
  offerForm.addEventListener('submit', e => {
    e.preventDefault();
    let firstBad = null, msg = '';
    offerForm.querySelectorAll('[required]').forEach(el => {
      const bad = el.type === 'checkbox' ? !el.checked
        : el.type === 'email' ? !emailOk(el.value)
        : !el.value.trim();
      fieldOf(el)?.classList.toggle('is-invalid', bad);
      if (bad && !firstBad) firstBad = el;
    });
    if (firstBad) {
      const em = offerForm.querySelector('[type="email"]');
      msg = firstBad === em && em.value.trim() ? 'Bitte prüf deine E-Mail-Adresse.'
        : firstBad.type === 'checkbox' ? 'Bitte bestätige noch die Einwilligung.'
        : 'Bitte füll alle Pflichtfelder (*) aus.';
      note.className = 'offer-note is-error';
      note.textContent = msg;
      firstBad.focus({ preventScroll: true });
      return;
    }
    const name = offerForm.elements.vorname.value.trim();
    note.className = 'offer-note is-success';
    note.textContent = `Danke, ${name}! Deine Anfrage ist bei uns angekommen. Wir melden uns innerhalb von 24 Stunden bei dir. (Demo: Das Formular ist noch nicht mit einem Versanddienst verbunden.)`;
    offerForm.reset();
  });
}

window.addEventListener('load', () => ScrollTrigger.refresh());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());

/* Höhe der Footer-Box messen, damit der Abschluss-Text immer darüber Platz hat */
(() => {
  const f = document.querySelector('.finale .footer');
  if (!f) return;
  const set = () => document.documentElement.style.setProperty('--fh', (f.offsetHeight + 24) + 'px');
  set(); new ResizeObserver(set).observe(f); window.addEventListener('resize', set);
})();

/* Sanfte Übergänge: weiche Farbkante zwischen Abschnitten + Inhalte gleiten ruhig herein */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const skip = s => s.matches('.hero, .clean3d, .cta');
  const solid = el => { const c = getComputedStyle(el).backgroundColor; return c && c !== 'transparent' && !/rgba\(.*, 0\)$/.test(c) ? c : null; };
  const secs = [...document.querySelectorAll('main section')];
  secs.forEach((s, i) => {
    const prev = secs[i - 1];
    if (!prev || skip(s)) return;
    const a = solid(prev), b = solid(s);
    if (a && b && a !== b && getComputedStyle(s).position !== 'static') {
      const seam = document.createElement('div');
      seam.className = 'seam';
      seam.style.background = `linear-gradient(${a}, ${b})`;
      s.prepend(seam);
    }
    if (reduce) return;
    const kids = [...s.children].filter(k => !k.classList.contains('seam'));
    gsap.fromTo(kids, { autoAlpha: 0, y: 36 }, {
      autoAlpha: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: .08,
      scrollTrigger: { trigger: s, start: 'top 82%', once: true }
    });
  });
})();
