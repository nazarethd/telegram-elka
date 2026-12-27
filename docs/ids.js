// Карта объектов: каждый материал пишет в альфа-канал свой номер. По ней post.js находит границы
// объектов и делает ступеньки только там. Номер 2 («свободный») — мелочь, которую ступеньки бы съели.
let n = 1;
export function tagIds(root) {
  root.traverse((m) => {
    if (!m.isMesh) return;
    for (const mat of [m.material].flat()) {
      if (mat.isShaderMaterial || mat.userData.tagged) continue;
      mat.userData.tagged = true;
      const id = mat.userData.id, value = id === "free" ? -1 : id ?? (n++ * 0.6180339) % 1, old = mat.onBeforeCompile, variant = old.toString() + (mat.userData.variant ?? "");
      mat.onBeforeCompile = function (s, r) {
        old.call(this, s, r);
        s.uniforms.uMid = { value };
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uMid; flat varying float vId;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvId = uMid < 0. ? 2. : fract(uMid + dot(modelMatrix[3].xyz, vec3(.371, .533, .291))) * .9 + .05;");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nflat varying float vId;")
          .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a = vId;");
      };
      mat.customProgramCacheKey = () => variant;
      mat.needsUpdate = true;
    }
  });
}
