import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { S } from "./settings.js";

// Порядок: сцена → размытие дали → ступеньки на границах объектов → снегопад → bloom → блик и цвет.
const vertexShader = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
const v = (value) => ({ value });

export function createPost(renderer, scene, camera, snow) {
  const flakes = new THREE.Scene(); flakes.add(snow);
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rt = new THREE.WebGLRenderTarget(1, 1, { ...opt, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const soft = new THREE.WebGLRenderTarget(1, 1, { ...opt, depthBuffer: false }), cut = new THREE.WebGLRenderTarget(1, 1, { ...opt, depthBuffer: false });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1, 1, 1);
  const res = new THREE.Vector2(1, 1);
  let bloomH = 1;

  const lens = quad({ tColor: v(rt.texture), tDepth: v(rt.depthTexture), uRes: v(res), uNear: v(0), uFar: v(1), uFocus: v(30), uBlur: v(new THREE.Vector3()) },
    `varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform vec3 uBlur; uniform float uNear, uFar, uFocus;
      float coc(vec2 u){ float z = texture2D(tDepth, u).r; if (z > .99999) return 0.; float d = uNear * uFar / (uFar - z * (uFar - uNear)); return smoothstep(uFocus + uBlur.y, uFocus + uBlur.y + uBlur.z, d); }
      // битые пиксели (NaN) отсекаем здесь: иначе bloom размажет их в чёрную вспышку на весь кадр
      float ok(float x){ return isnan(x) || isinf(x) ? 0. : clamp(x, 0., 24.); }
      vec3 get(vec2 u){ vec3 c = texture2D(tColor, u).rgb; return vec3(ok(c.r), ok(c.g), ok(c.b)); }
      void main(){ vec4 t = texelFetch(tColor, ivec2(gl_FragCoord.xy), 0); vec3 c = vec3(ok(t.r), ok(t.g), ok(t.b)); float k = coc(vUv);
        if (k * uBlur.x > .02) { float R = k * uBlur.x * uRes.y * .0055, w = 1.; vec3 s = c; for (int i = 1; i < 26; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 25.) * R; vec2 u = vUv + vec2(cos(a), sin(a)) * r / uRes; float q = coc(u); vec3 g = get(u); float ww = smoothstep(.0, .2, q); s += g * ww; w += ww; } c = s / w; }
        gl_FragColor = vec4(c, k * uBlur.x > .12 ? 2. : t.a); }`);

  // Клетка целиком достаётся объекту, который занимает в ней больше места. Внутри объекта цвет остаётся в полном разрешении.
  const edges = quad({ tColor: v(soft.texture), uRes: v(res), uPx: v(3), uInner: v(0), uOn: v(1) },
    `uniform sampler2D tColor; uniform vec2 uRes; uniform float uPx, uInner, uOn;
      vec4 at(vec2 p){ return texelFetch(tColor, ivec2(clamp(p, vec2(0.), uRes - 1.)), 0); }
      void main(){ vec2 p = floor(gl_FragCoord.xy); vec4 me = at(p); vec3 c = me.rgb;
        if (uOn > .5 && uPx > 1.) { vec2 o = floor(gl_FragCoord.xy / uPx) * uPx; vec4 t[5]; vec2 q[5];
          q[0] = vec2(.5); q[1] = vec2(.2, .2); q[2] = vec2(.8, .2); q[3] = vec2(.2, .8); q[4] = vec2(.8, .8);
          for (int i = 0; i < 5; i++) { q[i] = floor(o + q[i] * uPx); t[i] = at(q[i]); }
          if (me.a < 1.02) { int best = -1, votes = 0;
            for (int i = 0; i < 5; i++) { if (t[i].a > 1.02) continue; int n = 0; for (int j = 0; j < 5; j++) if (abs(t[i].a - t[j].a) < .0016) n++; if (n > votes) { votes = n; best = i; } }
            if (best >= 0 && abs(me.a - t[best].a) > .0016) { float near = 1e9; for (int i = 0; i < 5; i++) if (abs(t[i].a - t[best].a) < .0016) { float d = distance(q[i], p); if (d < near) { near = d; c = t[i].rgb; } } } }
          c = mix(c, t[0].rgb, uInner); }
        gl_FragColor = vec4(c, 1.); }`);

  const final = quad({ tColor: v(cut.texture), uRes: v(res), uPx: v(1), uSun: v(new THREE.Vector3()), uSunR: v(0.05), uFlare: v(new THREE.Vector4()), uGrade: v(new THREE.Vector4()), uWarm: v(1), uDither: v(new THREE.Vector2()) },
    `uniform sampler2D tColor; uniform vec2 uRes, uDither; uniform float uPx, uSunR, uWarm; uniform vec3 uSun; uniform vec4 uFlare, uGrade;
      vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = 1. - .76, n = 1. - d * d / (p + d - .76); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.)); }
      float bayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.y * 4 + i.x]) + .5) / 16. - .5; }
      float ghost(vec2 q, vec2 c, float r, float soft){ return smoothstep(r, r * soft, length(q - c)); }
      float hexa(vec2 q, vec2 c, float r){ q = abs(q - c); return smoothstep(r, r * .86, max(q.x * .866 + q.y * .5, q.y)); }
      vec3 flare(vec2 uv, float asp){ vec2 q = (uv - .5) * vec2(asp, 1.), s = (uSun.xy - .5) * vec2(asp, 1.), d = q - s; float r = length(d), a = atan(d.y, d.x), o = .12 + .88 * smoothstep(uSunR * .85, uSunR * 1.3, r); vec3 c = vec3(0.);
        c += vec3(1., .62, .28) * .050 / (r * 6. + .22) * smoothstep(.75, .0, r) * o;
        c += (vec3(1., .70, .38) * exp(-abs(d.y) * 150.) * exp(-abs(d.x) * 4.2) * .24 + vec3(.55, .65, 1.) * exp(-abs(d.y) * 420.) * exp(-abs(d.x) * 2.8) * .18) * o * uFlare.y;
        c += vec3(1., .75, .45) * pow(clamp(.5 + .5 * sin(a * 6. + .4), 0., 1.), 26.) * exp(-r * 8.) * .26 * o * uFlare.x;
        float g = r - .27; c += vec3(smoothstep(.026, 0., abs(g - .010)), smoothstep(.026, 0., abs(g)), smoothstep(.026, 0., abs(g + .010))) * .045 * (.5 + .5 * sin(a * 3. + 1.)) * uFlare.z;
        c += (vec3(1., .45, .20) * hexa(q, -s * .32, .036) * .075 + vec3(.35, 1., .55) * hexa(q, -s * .58, .020) * .10 + vec3(.40, .55, 1.) * hexa(q, -s * .92, .070) * .045 + vec3(1., .35, .75) * ghost(q, -s * 1.28, .115, .3) * .035 + vec3(1., .80, .40) * ghost(q, s * .45, .016, .2) * .14) * uFlare.w;
        return c * uSun.z; }
      void main(){ vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;
        vec3 c = texelFetch(tColor, ivec2(gl_FragCoord.xy), 0).rgb + flare(uv, asp);
        c = pow(max(neutral(c * uGrade.x), 0.), vec3(1. / 2.2));
        float l = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(l), c, uGrade.z), 0.);
        c = mix(c, c * c * (3. - 2. * c), uGrade.y);
        c *= mix(vec3(1.), mix(vec3(.96, .97, 1.05), vec3(1.05, 1., .93), smoothstep(.15, .8, l)), uWarm);
        vec2 w = (uv - .5) * vec2(min(asp, 1.35), 1.); c *= 1. - uGrade.w * smoothstep(.38, .95, length(w));
        c = floor(clamp(c, 0., 1.) * uDither.y + .5 + bayer(floor(gl_FragCoord.xy / uPx)) * uDither.x) / uDither.y;
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.); }`);

  const ndc = new THREE.Vector3(), L = lens.material.uniforms, E = edges.material.uniforms, F = final.material.uniforms;
  return {
    // Ждём шейдеры, но не дольше 4 секунд: браузеры с защитой от слежки (Brave) могут не сообщать об их готовности
    async compile() {
      renderer.setRenderTarget(rt); renderer.compile(scene, camera); renderer.setRenderTarget(null);
      for (const until = performance.now() + 4000; performance.now() < until; await new Promise((ok) => setTimeout(ok, 50))) {
        const states = renderer.info.programs.map((p) => p.isReady());
        if (states.some((s) => typeof s !== "boolean") || states.every(Boolean)) return;
      }
    },
    // для снимка bloom считается в том же размере, что и на экране, иначе на большой картинке он становится у́же
    resize(shot) {
      renderer.getDrawingBufferSize(res);
      if (!shot) bloomH = res.y;
      for (const t of [rt, soft, cut]) t.setSize(res.x, res.y);
      bloom.setSize(Math.ceil((bloomH * res.x) / res.y / 2), Math.ceil(bloomH / 2));
      return res;
    },
    render(sun, sunRadius, power) {
      const css = res.y / innerHeight, px = Math.max(1, Math.round(S.edges.size * css));
      E.uPx.value = px; E.uInner.value = S.edges.inner; E.uOn.value = S.edges.on ? 1 : 0;
      F.uPx.value = Math.max(1, Math.round(px / 2)); F.uDither.value.set(S.edges.dither, S.edges.colors - 1);
      Object.assign(bloom, { strength: S.bloom.strength, radius: S.bloom.radius, threshold: S.bloom.threshold });
      F.uFlare.value.set(S.flare.rays, S.flare.streak, S.flare.ring, S.flare.ghosts);
      F.uGrade.value.set(S.color.exposure, S.color.contrast, S.color.saturation, S.color.vignette); F.uWarm.value = S.color.warmth;
      L.uNear.value = camera.near; L.uFar.value = camera.far; L.uFocus.value = camera.position.length(); L.uBlur.value.set(S.blur.amount, S.blur.start, S.blur.length);
      camera.updateMatrixWorld(); ndc.copy(sun).project(camera);
      F.uSun.value.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5, ndc.z < 1 ? (1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(ndc.x), Math.abs(ndc.y)), 0.95, 1.25)) * power * S.flare.power : 0);
      F.uSunR.value = sunRadius / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(sun));

      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(soft); lens.render(renderer);
      renderer.setRenderTarget(cut); edges.render(renderer);
      snow.material.uniforms.tDepth.value = rt.depthTexture; snow.material.uniforms.uRes.value = res;
      renderer.autoClear = false; renderer.render(flakes, camera); renderer.autoClear = true;
      if (S.bloom.strength > 0) bloom.render(renderer, null, cut, 0, false);
      renderer.setRenderTarget(null); final.render(renderer);
    },
  };
}
