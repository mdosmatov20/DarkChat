'use strict';
/**
 * Visual effects. Everything here is cosmetic and degrades gracefully:
 * prefers-reduced-motion turns the animated parts off.
 *   Fx.burst(emoji)   floating emoji burst at the last pointer position
 *   Fx.confetti()     celebration confetti
 *   Fx.flyOut(el)     paper-plane takeoff on a send button
 * Also wires: ripple on buttons, cursor spotlight on cards, parallax orbs,
 * and the particle-network canvas behind the sign-in screen.
 */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pt = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };

  /* ---------- pointer tracking: spotlight, parallax, ripple origin ---------- */
  const SPOT = '.room-item, .pick, .stat, .auth-card, .ai-item, .ai-chip, .result';
  let raf = 0;
  addEventListener('pointermove', (e) => {
    pt.x = e.clientX; pt.y = e.clientY;
    pt.nx = e.clientX / innerWidth - 0.5;
    pt.ny = e.clientY / innerHeight - 0.5;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const root = document.documentElement;
      root.style.setProperty('--px', pt.nx.toFixed(3));
      root.style.setProperty('--py', pt.ny.toFixed(3));
      const el = e.target instanceof Element ? e.target.closest(SPOT) : null;
      if (el) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }
    });
  }, { passive: true });

  addEventListener('pointerdown', (e) => {
    pt.x = e.clientX; pt.y = e.clientY;
    if (reduce.matches || !(e.target instanceof Element)) return;
    const el = e.target.closest('.primary, .send, .icon, .ghost, .btn, .tab, .atab, .pill, .lang-btn, .ai-chip, .ai-send, .fab');
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX - r.left - size / 2) + 'px';
    s.style.top = (e.clientY - r.top - size / 2) + 'px';
    el.classList.add('rip');
    el.append(s);
    s.addEventListener('animationend', () => s.remove(), { once: true });
    setTimeout(() => s.remove(), 900);
  }, { passive: true });

  /* ---------- emoji burst & confetti ---------- */
  function layer() {
    let l = document.getElementById('fxlayer');
    if (!l) { l = document.createElement('div'); l.id = 'fxlayer'; l.className = 'fxlayer'; l.setAttribute('aria-hidden', 'true'); document.body.append(l); }
    return l;
  }
  function burst(emoji, n = 9) {
    if (reduce.matches) return;
    const l = layer();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'burst';
      s.textContent = emoji;
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.6;
      const d = 50 + Math.random() * 70;
      s.style.left = pt.x + 'px';
      s.style.top = pt.y + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d - 40 + 'px');
      s.style.setProperty('--rot', (Math.random() * 120 - 60) + 'deg');
      s.style.setProperty('--sz', (14 + Math.random() * 14) + 'px');
      l.append(s);
      s.addEventListener('animationend', () => s.remove(), { once: true });
      setTimeout(() => s.remove(), 1400);
    }
  }
  function confetti() {
    if (reduce.matches) return;
    const l = layer();
    const colors = ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#ff5d6c', '#a78bfa'];
    for (let i = 0; i < 46; i++) {
      const s = document.createElement('i');
      s.className = 'confetti';
      s.style.left = (innerWidth * (0.15 + Math.random() * 0.7)) + 'px';
      s.style.top = '-12px';
      s.style.background = colors[i % colors.length];
      s.style.setProperty('--dx', (Math.random() * 240 - 120) + 'px');
      s.style.setProperty('--dy', (innerHeight * (0.55 + Math.random() * 0.5)) + 'px');
      s.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg');
      s.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
      s.style.animationDelay = (Math.random() * 0.25) + 's';
      l.append(s);
      s.addEventListener('animationend', () => s.remove(), { once: true });
      setTimeout(() => s.remove(), 3200);
    }
  }
  function flyOut(el) {
    if (!el || reduce.matches) return;
    el.classList.remove('fly');
    void el.offsetWidth;
    el.classList.add('fly');
    setTimeout(() => el.classList.remove('fly'), 650);
  }

  /* ---------- particle network behind the auth screens ---------- */
  function startNetwork(canvas, isActive) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0, h = 0, dpr = 1, nodes = [], running = false, colors = {};
    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      const light = document.documentElement.dataset.theme === 'light';
      colors = { a: cs.getPropertyValue('--accent').trim() || '#7c5cff', b: cs.getPropertyValue('--accent2').trim() || '#22d3ee', k: light ? 0.55 : 1 };
    };
    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.max(24, Math.min(70, Math.round((w * h) / 22000)));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: 1 + Math.random() * 1.8, c: Math.random() < 0.5 ? 'a' : 'b',
      }));
    }
    function frame() {
      running = false;
      if (document.hidden || !isActive()) return;
      ctx.clearRect(0, 0, w, h);
      const mx = pt.x, my = pt.y;
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < -10) n.x = w + 10; else if (n.x > w + 10) n.x = -10;
        if (n.y < -10) n.y = h + 10; else if (n.y > h + 10) n.y = -10;
        const dx = mx - n.x, dy = my - n.y, d2 = dx * dx + dy * dy;
        if (d2 < 22000) { n.x -= dx * 0.0016; n.y -= dy * 0.0016; }
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < 15000) {
            ctx.globalAlpha = (1 - d2 / 15000) * 0.35 * colors.k;
            ctx.strokeStyle = colors[a.c];
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      for (const n of nodes) {
        ctx.globalAlpha = 0.85 * colors.k;
        ctx.fillStyle = colors[n.c];
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduce.matches) schedule();
    }
    function schedule() { if (!running) { running = true; requestAnimationFrame(frame); } }
    new ResizeObserver(() => { resize(); schedule(); }).observe(canvas);
    new MutationObserver(() => { readColors(); schedule(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('visibilitychange', schedule);
    // restart when the auth screen is shown again (after sign-out)
    new MutationObserver(schedule).observe(canvas.parentElement, { attributes: true, attributeFilter: ['hidden'] });
    readColors(); resize(); schedule();
  }

  function boot() {
    for (const c of document.querySelectorAll('canvas.fxbg')) {
      const host = c.parentElement;
      startNetwork(c, () => !host.hidden);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.Fx = { burst, confetti, flyOut };
})();
