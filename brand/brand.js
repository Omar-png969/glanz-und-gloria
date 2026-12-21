/* =========================================================
   Glanz & Gloria – Logo als Inline-SVG (damit die Schrift
   "Outfit" der Seite greift). Nutzung im HTML:
     <span data-logo="lockup" data-variant="color"></span>
     <span data-logo="mark"   data-variant="negativ"></span>
   Varianten: color | negativ | white | black
   Optional: data-tagline="no" blendet "REINIGUNGSSERVICE" aus.
   ========================================================= */
{
  const P = {
    crescent: 'M108.78 83.16A54 54 0 1 1 54.92 6.24A49.5 49.5 0 1 0 108.78 83.16Z',
    swoosh: 'M74.02 21.47A41 41 0 0 1 67.11 100.38A43.95 43.95 0 0 0 74.02 21.47Z',
    drop: 'M61.00 33.00C67.93 48.20 77.50 62.77 77.50 73.00A16.5 16.5 0 0 1 44.50 73.00C44.50 62.77 54.07 48.20 61.00 33.00ZM66.50 66.50Q67.54 71.96 73.00 73.00Q67.54 74.04 66.50 79.50Q65.46 74.04 60.00 73.00Q65.46 71.96 66.50 66.50Z',
    sparks: 'M35.00 48.00Q36.12 53.88 42.00 55.00Q36.12 56.12 35.00 62.00Q33.88 56.12 28.00 55.00Q33.88 53.88 35.00 48.00ZM42.00 35.70Q42.61 38.89 45.80 39.50Q42.61 40.11 42.00 43.30Q41.39 40.11 38.20 39.50Q41.39 38.89 42.00 35.70Z'
  };
  const V = {
    color:   { c: '#24313F', b: '#00A3E0', t: '#00A3E0', a: '#24313F', g: '#4A5866' },
    negativ: { c: '#FFFFFF', b: '#00A3E0', t: '#00A3E0', a: '#FFFFFF', g: '#C9D6E3' },
    white:   { c: '#FFFFFF', b: '#FFFFFF', t: '#FFFFFF', a: '#FFFFFF', g: '#FFFFFF' },
    black:   { c: '#000000', b: '#000000', t: '#000000', a: '#000000', g: '#000000' }
  };
  const shapes = k => `<path fill="${k.c}" d="${P.crescent}"/><path fill="${k.b}" d="${P.swoosh}"/><path fill="${k.b}" fill-rule="evenodd" d="${P.drop}"/><path fill="${k.c}" d="${P.sparks}"/>`;
  const font = `font-family="Outfit, 'Avenir Next', 'Segoe UI', sans-serif"`;

  /* Geometrie (Einheiten der viewBox 0 0 458 120):
     Bildmarke ≈ x 2–109, y 6–108 · Name: Grundlinie y=62, Versalhöhe ≈ 26,6 (Schriftgröße 38)
     Claim-Zeile: Grundlinie y=86, Größe 11,5 · Abstand Marke→Schrift: x 109 → 131 */
  function lockup(variant = 'color', tagline = true) {
    const k = V[variant] || V.color;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 458 120" role="img" aria-label="Glanz &amp; Gloria">${shapes(k)}<text x="131" y="${tagline ? 62 : 73}" ${font} font-weight="600" font-size="38" letter-spacing="1" fill="${k.t}">GLANZ <tspan fill="${k.a}" font-weight="500">&amp;</tspan> GLORIA</text>${tagline ? `<text x="132.5" y="86" ${font} font-weight="500" font-size="11.5" letter-spacing="6.2" fill="${k.g}">REINIGUNGSSERVICE</text>` : ''}</svg>`;
  }
  function mark(variant = 'color') {
    const k = V[variant] || V.color;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2.5 0 120 120" role="img" aria-label="Glanz &amp; Gloria">${shapes(k)}</svg>`;
  }
  window.GG = { lockup, mark, paths: P, variants: V };

  const fill = root => (root || document).querySelectorAll('[data-logo]:not([data-done])').forEach(el => {
    const v = el.dataset.variant || 'color';
    el.innerHTML = el.dataset.logo === 'mark' ? mark(v) : lockup(v, el.dataset.tagline !== 'no');
    el.dataset.done = '1';
  });
  window.GG.fill = fill;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fill());
  else fill();
}
