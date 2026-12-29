// Efekty: iskry, pył i konfetti z jednej puli cząsteczek (jedno wywołanie rysowania) oraz wstrząs kamery.
import * as THREE from 'three';

const N = 900;

export interface BurstOpts {
  n?: number; speed?: number; up?: number; gravity?: number; life?: number; spread?: number; colors?: number[];
  soft?: boolean;   // pył, śnieg, dym: kłębek, który rośnie i blednie, zamiast świecącej iskry
  size?: number;
}

export class Fx {
  points: THREE.Points;
  size = { value: 0.42 };
  private pos = new Float32Array(N * 3);
  private col = new Float32Array(N * 4);     // kolor i krycie (0 = samo światło, dodawane do tła)
  private vel = new Float32Array(N * 3);
  private life = new Float32Array(N);
  private max = new Float32Array(N);
  private grav = new Float32Array(N);
  private base = new Float32Array(N * 3);
  private look = new Float32Array(N * 3);    // wielkość, 1 = miękki kłębek, obrót
  private scale = new Float32Array(N);
  private next = 0;
  shakeAmt = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    this.pos.fill(-1000);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('look', new THREE.BufferAttribute(this.look, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { size: this.size }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float size; attribute vec4 tint; attribute vec3 look; varying vec4 vC; varying vec2 vL;
        void main() { vC = tint; vL = look.yz; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv;
          gl_PointSize = position.y < -900.0 ? 0.0 : min( 220.0, size * look.x * 640.0 / max( 0.3, - mv.z ) ); }`,
      fragmentShader: `varying vec4 vC; varying vec2 vL;
        void main() { vec2 p = ( gl_PointCoord - 0.5 ) * 2.0; float d = length( p ); if ( d > 1.0 ) discard; float a;
          if ( vL.x > 0.5 ) { a = ( 1.0 - d ) * ( 1.0 - d ) * 0.9; }
          else { float s = sin( vL.y ), c = cos( vL.y ); p = vec2( p.x * c - p.y * s, p.x * s + p.y * c ); p = abs( p );
            a = pow( 1.0 - d, 2.5 ) * 0.8 + max( 0.0, 1.0 - d ) * 0.05 / ( 0.03 + p.x * p.y * 9.0 ) * 0.55; }
          gl_FragColor = vec4( vC.rgb, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * a, vC.a * a );
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
  }

  burst(at: THREE.Vector3, o: BurstOpts = {}) {
    const n = o.n ?? 24, sp = o.speed ?? 4, up = o.up ?? 3, colors = o.colors ?? [0xffd23f], spread = o.spread ?? 0.2, soft = o.soft ? 1 : 0;
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % N;
      const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 1, s = sp * (0.4 + Math.random() * 0.6);
      this.pos.set([at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread], i * 3);
      this.vel.set([Math.cos(a) * s * Math.sqrt(1 - e * e), e * s * 0.5 + up * (0.5 + Math.random() * 0.5), Math.sin(a) * s * Math.sqrt(1 - e * e)], i * 3);
      c.setHex(colors[k % colors.length]);
      if (!soft) c.multiplyScalar(1.7);   // iskry jaśniejsze niż ekran: łapie je poświata
      this.base.set([c.r, c.g, c.b], i * 3);
      this.scale[i] = (o.size ?? 1) * (0.55 + Math.random() * 0.8);
      this.look.set([this.scale[i], soft, Math.random() * 6.28], i * 3);
      this.max[i] = this.life[i] = (o.life ?? 0.9) * (0.6 + Math.random() * 0.4);
      this.grav[i] = o.gravity ?? 9;
    }
  }

  shake(a: number) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  /** Przesunięcie kamery od wstrząsu na tę klatkę. */
  update(dt: number): THREE.Vector3 {
    let any = false;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const k = i * 3, q = i * 4, soft = this.look[k + 1];
      if (this.life[i] <= 0) { this.pos[k + 1] = -1000; continue; }
      this.vel[k + 1] -= this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      const u = this.life[i] / this.max[i], f = soft ? u * 0.75 : Math.min(1, u * 1.6);   // gasną pod koniec życia
      this.col[q] = this.base[k] * f; this.col[q + 1] = this.base[k + 1] * f; this.col[q + 2] = this.base[k + 2] * f; this.col[q + 3] = soft * f;
      this.look[k] = this.scale[i] * (soft ? 1 + (1 - u) * 2.2 : 0.45 + 0.55 * u);
    }
    if (any) for (const n of ['position', 'tint', 'look']) this.points.geometry.attributes[n].needsUpdate = true;
    const s = this.shakeAmt;
    this.shakeAmt = Math.max(0, s - dt * 2.5);
    return new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0);
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.points);
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

export const GOLD = [0xffd23f, 0xffe98a, 0xffb02e];
export const RAINBOW = [0xff5a5a, 0xffb02e, 0xffe14a, 0x6be36b, 0x5ac8ff, 0xb48cff];
