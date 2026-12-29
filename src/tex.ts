// Tekstury rysowane w kodzie (canvas): bez plików graficznych, lekkie dla przeglądarki TV.
import * as THREE from 'three';

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let glow: THREE.Texture | null = null;
/** Miękka, okrągła poświata (cząsteczki, słońce, blask monet). Wspólna dla całej gry. */
export function glowTexture() {
  return (glow ??= canvas(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }));
}

let cloud: THREE.Texture | null = null;
/** Kłębiasta chmura: jasna od góry, z chłodnym cieniem u dołu. Wspólna dla całej gry. */
export function cloudTexture() {
  return (cloud ??= canvas(256, 128, g => {
    let s = 9;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const puff = (x: number, y: number, q: number, c: string, a: number) => {
      const gr = g.createRadialGradient(x, y, q * 0.1, x, y, q);
      gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(0.55, `rgba(${c},${a * 0.6})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2);
    };
    const at = Array.from({ length: 46 }, () => { const x = 34 + r() * 188, k = 1 - Math.abs(x - 128) / 118; return [x, 88 - r() * 58 * k, 13 + r() * 20 * k + 6]; });
    for (const [x, y, q] of at) puff(x, y + 5, q, '176,182,214', 0.55);
    for (const [x, y, q] of at) puff(x - q * 0.12, y - q * 0.2, q * 0.8, '255,255,255', 0.5);
  }));
}

/** Piłka: białe tło z ciemnymi łatami (wygląda jak futbolówka przy obrocie). */
export function ballTexture() {
  return canvas(256, 128, g => {
    g.fillStyle = '#f7f7f2';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#1d1d24';
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const x = i * 44 + (j % 2) * 22 + 10, y = j * 44 + 20;
        g.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
          g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 11, y + Math.sin(a) * 11);
        }
        g.fill();
      }
    }
  });
}
