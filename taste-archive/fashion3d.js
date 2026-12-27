/* 2D-to-3D Volumetric Garment Engine (Zero-dependency WebGL)
   Takes real 2D front + back transparent garment cutouts and builds a true
   3D sculpted garment mesh (front shell + back shell + stitched side volume)
   with luminance-derived fabric micro-bump normals, 3-point gallery lighting,
   and an integrated 3D walnut/metal hanger. */
(function () {
  "use strict";

  const MESH_CACHE = new Map();
  const IMG_CACHE = new Map();

  // Per-garment 3D physical parameters (thickness, fabric bump, line-clip points, cloth weight)
  const FORM_SPEC = {
    "top": {
      thickness: 0.105,
      bump: 1.1,
      sheen: 0.26,
      drapeAmp: 0.010,
      billow: 0.88,
      clipX: 0.38,
      garmentTop: 0.865,
      garmentBot: -0.92,
    },
    "outer": {
      thickness: 0.140,
      bump: 1.2,
      sheen: 0.30,
      drapeAmp: 0.008,
      billow: 0.62,
      clipX: 0.44,
      garmentTop: 0.865,
      garmentBot: -0.92,
    },
    "bottom": {
      thickness: 0.095,
      bump: 1.15,
      sheen: 0.24,
      drapeAmp: 0.007,
      billow: 0.52,
      clipX: 0.62,
      garmentTop: 0.87,
      garmentBot: -0.94,
    },
    "bag": {
      thickness: 0.145,
      bump: 0.95,
      sheen: 0.34,
      drapeAmp: 0.004,
      billow: 0.28,
      clipX: 0.18,
      garmentTop: 0.86,
      garmentBot: -0.92,
    },
    "cap": {
      thickness: 0.165,
      bump: 1.05,
      sheen: 0.22,
      drapeAmp: 0.002,
      billow: 0.12,
      clipX: 0.16,
      garmentTop: 0.84,
      garmentBot: -0.88,
    },
    "shoes": {
      thickness: 0.155,
      bump: 0.95,
      sheen: 0.36,
      drapeAmp: 0.002,
      billow: 0.10,
      clipX: 0.26,
      garmentTop: 0.84,
      garmentBot: -0.88,
    },
    "knit-cream": {
      thickness: 0.125,
      bump: 1.55,
      sheen: 0.24,
      drapeAmp: 0.011,
      billow: 0.85,
      clipX: 0.38,
      garmentTop: 0.865,
      garmentBot: -0.92,
    },
    "knit-charcoal": {
      thickness: 0.105,
      bump: 1.0,
      sheen: 0.30,
      drapeAmp: 0.010,
      billow: 1.0,
      clipX: 0.36,
      garmentTop: 0.865,
      garmentBot: -0.92,
    },
    "jeans": {
      thickness: 0.095,
      bump: 1.15,
      sheen: 0.24,
      drapeAmp: 0.007,
      billow: 0.52,
      clipX: 0.68,
      garmentTop: 0.87,
      garmentBot: -0.94,
    },
  };

  function getSpec(form) {
    return FORM_SPEC[form] || FORM_SPEC["top"];
  }

  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (IMG_CACHE.has(url)) return IMG_CACHE.get(url);
    const p = new Promise((resolve) => {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    IMG_CACHE.set(url, p);
    return p;
  }

  /* ---- Minimal 4x4 Matrix Math ---- */
  function mat4Identity() {
    return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  }
  function mat4Mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }
  function mat4Translate(x, y, z) {
    const m = mat4Identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }
  function mat4RotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
  }
  function mat4RotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
  }
  function mat4RotZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]);
  }

  /* ---- 2D Alpha Mask -> Smooth 3D Inflated Garment Mesh ---- */
  function buildGarmentGeometry(frontImg, backImg, spec) {
    const iw = frontImg.naturalWidth || frontImg.width || 512;
    const ih = frontImg.naturalHeight || frontImg.height || 512;
    const imgAspect = iw / ih;

    // Grid resolution tuned for smooth silhouette + fast 60fps
    const cols = Math.max(36, Math.min(56, Math.round(48 * Math.sqrt(imgAspect))));
    const rows = Math.max(44, Math.min(72, Math.round(48 / Math.sqrt(imgAspect))));
    const gw = cols + 1;
    const gh = rows + 1;

    // Sample alpha mask from front (and union with mirrored back if present)
    const off = document.createElement("canvas");
    off.width = gw;
    off.height = gh;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, gw, gh);
    ctx.drawImage(frontImg, 0, 0, gw, gh);
    const fData = ctx.getImageData(0, 0, gw, gh).data;

    let bData = null;
    if (backImg) {
      ctx.clearRect(0, 0, gw, gh);
      ctx.save();
      ctx.translate(gw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(backImg, 0, 0, gw, gh);
      ctx.restore();
      bData = ctx.getImageData(0, 0, gw, gh).data;
    }

    const mask = new Uint8Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) {
      const fa = fData[i * 4 + 3];
      const ba = bData ? bData[i * 4 + 3] : 0;
      mask[i] = Math.max(fa, ba) > 28 ? 1 : 0;
    }

    // Two-pass Euclidean-like distance transform inside the garment silhouette
    const dist = new Float32Array(gw * gh);
    const INF = 1e6;
    for (let i = 0; i < gw * gh; i++) dist[i] = mask[i] ? INF : 0;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const idx = y * gw + x;
        if (!mask[idx]) continue;
        let d = dist[idx];
        if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
        if (y > 0) d = Math.min(d, dist[idx - gw] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[idx - gw - 1] + 1.414);
        if (x + 1 < gw && y > 0) d = Math.min(d, dist[idx - gw + 1] + 1.414);
        dist[idx] = d;
      }
    }
    for (let y = gh - 1; y >= 0; y--) {
      for (let x = gw - 1; x >= 0; x--) {
        const idx = y * gw + x;
        if (!mask[idx]) continue;
        let d = dist[idx];
        if (x + 1 < gw) d = Math.min(d, dist[idx + 1] + 1);
        if (y + 1 < gh) d = Math.min(d, dist[idx + gw] + 1);
        if (x + 1 < gw && y + 1 < gh) d = Math.min(d, dist[idx + gw + 1] + 1.414);
        if (x > 0 && y + 1 < gh) d = Math.min(d, dist[idx + gw - 1] + 1.414);
        dist[idx] = d;
      }
    }

    // Smooth the distance field for organic pillow/drape curvature
    let maxD = 1;
    for (let i = 0; i < dist.length; i++) if (dist[i] < INF && dist[i] > maxD) maxD = dist[i];
    let zField = new Float32Array(gw * gh);
    for (let i = 0; i < dist.length; i++) {
      if (!mask[i]) continue;
      const nd = Math.min(1, dist[i] / (maxD * 0.72));
      // Rounded dome profile: rises steeply at edges like real folded fabric, plateaus softly across torso/legs
      zField[i] = Math.pow(nd, 0.52);
    }
    // 3x3 smoothing passes inside mask
    for (let pass = 0; pass < 3; pass++) {
      const next = new Float32Array(zField);
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const idx = y * gw + x;
          if (!mask[idx]) continue;
          const avg =
            (zField[idx] * 4 +
              zField[idx - 1] + zField[idx + 1] +
              zField[idx - gw] + zField[idx + gw]) / 8;
          next[idx] = avg;
        }
      }
      zField = next;
    }

    // World dimensions: garment fits vertically in [garmentBot, garmentTop]
    const gH = spec.garmentTop - spec.garmentBot;
    const gW = gH * imgAspect;
    const halfW = gW * 0.5;
    const zScale = spec.thickness * Math.min(1.0, Math.max(0.65, imgAspect));

    // Compute 3D positions for front (+Z) and back (-Z)
    const posFront = new Float32Array(gw * gh * 3);
    const posBack = new Float32Array(gw * gh * 3);
    for (let y = 0; y < gh; y++) {
      const v = y / rows; // 0 top, 1 bottom
      const wy = spec.garmentTop - v * gH;
      for (let x = 0; x < gw; x++) {
        const u = x / cols;
        const wx = (u - 0.5) * gW;
        const idx = y * gw + x;
        const zBase = mask[idx] ? (zField[idx] * zScale) : 0;
        // Subtle natural gravity drape waves (stronger toward hem)
        const drape = mask[idx]
          ? Math.sin(u * Math.PI * 6.5 + v * 1.4) * spec.drapeAmp * (0.25 + v * 0.75) * zField[idx]
          : 0;
        const zf = zBase + drape;
        const zb = -(zBase - drape * 0.6);
        posFront[idx * 3] = wx;
        posFront[idx * 3 + 1] = wy;
        posFront[idx * 3 + 2] = zf;
        posBack[idx * 3] = wx;
        posBack[idx * 3 + 1] = wy;
        posBack[idx * 3 + 2] = zb;
      }
    }

    // Helper to compute smooth normals on a heightfield grid
    function computeNormals(posArr, flipZ) {
      const norm = new Float32Array(gw * gh * 3);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const idx = y * gw + x;
          const xl = Math.max(0, x - 1), xr = Math.min(gw - 1, x + 1);
          const yt = Math.max(0, y - 1), yb = Math.min(gh - 1, y + 1);
          const iL = (y * gw + xl) * 3, iR = (y * gw + xr) * 3;
          const iT = (yt * gw + x) * 3, iB = (yb * gw + x) * 3;
          const dxX = posArr[iR] - posArr[iL];
          const dxY = posArr[iR + 1] - posArr[iL + 1];
          const dxZ = posArr[iR + 2] - posArr[iL + 2];
          const dyX = posArr[iT] - posArr[iB];
          const dyY = posArr[iT + 1] - posArr[iB + 1];
          const dyZ = posArr[iT + 2] - posArr[iB + 2];
          let nx = dxY * dyZ - dxZ * dyY;
          let ny = dxZ * dyX - dxX * dyZ;
          let nz = dxX * dyY - dxY * dyX;
          if (flipZ) { nx = -nx; ny = -ny; nz = -nz; }
          const len = Math.hypot(nx, ny, nz) || 1;
          norm[idx * 3] = nx / len;
          norm[idx * 3 + 1] = ny / len;
          norm[idx * 3 + 2] = nz / len;
        }
      }
      return norm;
    }

    const normFront = computeNormals(posFront, false);
    const normBack = computeNormals(posBack, true);

    // Pack interleaved vertex arrays: [px, py, pz, nx, ny, nz, u, v, side]
    // side: 0 = front texture, 1 = back texture
    const verts = [];
    const indices = [];

    // Active cell check: include quad if any corner is inside mask (so smooth alpha edge renders cleanly)
    const activeCell = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i00 = y * gw + x;
        if (mask[i00] || mask[i00 + 1] || mask[i00 + gw] || mask[i00 + gw + 1]) {
          activeCell[y * cols + x] = 1;
        }
      }
    }

    // 1. Front shell vertices
    const frontMap = new Int32Array(gw * gh).fill(-1);
    function getFrontVert(x, y) {
      const idx = y * gw + x;
      if (frontMap[idx] >= 0) return frontMap[idx];
      const vi = verts.length / 9;
      frontMap[idx] = vi;
      verts.push(
        posFront[idx * 3], posFront[idx * 3 + 1], posFront[idx * 3 + 2],
        normFront[idx * 3], normFront[idx * 3 + 1], normFront[idx * 3 + 2],
        x / cols, y / rows, 0
      );
      return vi;
    }

    // 2. Back shell vertices (horizontally mirrored U so back view matches real back photo)
    const backMap = new Int32Array(gw * gh).fill(-1);
    function getBackVert(x, y) {
      const idx = y * gw + x;
      if (backMap[idx] >= 0) return backMap[idx];
      const vi = verts.length / 9;
      backMap[idx] = vi;
      verts.push(
        posBack[idx * 3], posBack[idx * 3 + 1], posBack[idx * 3 + 2],
        normBack[idx * 3], normBack[idx * 3 + 1], normBack[idx * 3 + 2],
        1 - x / cols, y / rows, 1
      );
      return vi;
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!activeCell[y * cols + x]) continue;
        // Front CCW
        const f00 = getFrontVert(x, y);
        const f10 = getFrontVert(x + 1, y);
        const f01 = getFrontVert(x, y + 1);
        const f11 = getFrontVert(x + 1, y + 1);
        indices.push(f00, f01, f10, f10, f01, f11);

        // Back CCW (reversed winding for -Z normal)
        const b00 = getBackVert(x, y);
        const b10 = getBackVert(x + 1, y);
        const b01 = getBackVert(x, y + 1);
        const b11 = getBackVert(x + 1, y + 1);
        indices.push(b00, b10, b01, b10, b11, b01);
      }
    }

    return {
      verts: new Float32Array(verts),
      indices: new Uint32Array(indices),
      imgAspect,
      halfW,
    };
  }

  /* ---- Procedural 3D Hanger Geometry (Walnut wood + Brushed metal hook/clips) ---- */
  function buildHangerGeometry(spec, garmentHalfW) {
    // Interleaved: [px, py, pz, nx, ny, nz, matId] (0 = walnut wood, 1 = brushed metal)
    const verts = [];
    const indices = [];

    function addTube(points, radius, segs, matId) {
      const ringStart = verts.length / 7;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const prev = points[Math.max(0, i - 1)];
        const next = points[Math.min(points.length - 1, i + 1)];
        let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // Normal/binormal perpendicular to tangent
        let ux = 0, uy = 0, uz = 1;
        if (Math.abs(tz) > 0.9) { ux = 1; uy = 0; uz = 0; }
        let bx = ty * uz - tz * uy, by = tz * ux - tx * uz, bz = tx * uy - ty * ux;
        const bl = Math.hypot(bx, by, bz) || 1;
        bx /= bl; by /= bl; bz /= bl;
        const nx0 = by * tz - bz * ty, ny0 = bz * tx - bx * tz, nz0 = bx * ty - by * tx;
        const rHere = Array.isArray(radius) ? radius[i] : radius;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = bx * ca + nx0 * sa;
          const ny = by * ca + ny0 * sa;
          const nz = bz * ca + nz0 * sa;
          verts.push(p[0] + nx * rHere, p[1] + ny * rHere, p[2] + nz * rHere, nx, ny, nz, matId);
        }
      }
      const stride = segs + 1;
      for (let i = 0; i < points.length - 1; i++) {
        for (let s = 0; s < segs; s++) {
          const a = ringStart + i * stride + s;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    function addBox(cx, cy, cz, sx, sy, sz, matId) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const faces = [
        [[0,0,1],  [[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]]],
        [[0,0,-1], [[hx,-hy,-hz],[-hx,-hy,-hz],[-hx,hy,-hz],[hx,hy,-hz]]],
        [[1,0,0],  [[hx,-hy,hz],[hx,-hy,-hz],[hx,hy,-hz],[hx,hy,hz]]],
        [[-1,0,0], [[-hx,-hy,-hz],[-hx,-hy,hz],[-hx,hy,hz],[-hx,hy,-hz]]],
        [[0,1,0],  [[-hx,hy,hz],[hx,hy,hz],[hx,hy,-hz],[-hx,hy,-hz]]],
        [[0,-1,0], [[-hx,-hy,-hz],[hx,-hy,-hz],[hx,-hy,hz],[-hx,-hy,hz]]],
      ];
      for (const [n, pts] of faces) {
        const base = verts.length / 7;
        for (const p of pts) {
          verts.push(cx + p[0], cy + p[1], cz + p[2], n[0], n[1], n[2], matId);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }

    // Minimalist twin gallery line-clips + slim vertical suspension wires gripping the garment onto the line
    const cx = garmentHalfW * (spec.clipX || 0.42);
    const topY = spec.garmentTop;
    const railY = 0.99;
    for (const sx of [-cx, cx]) {
      // Hair-thin suspension wire from the overhead line down to the clip
      addTube([[sx, railY, 0], [sx, topY + 0.032, 0]], 0.0042, 6, 1);
      // Small ring/eyelet where the wire meets the tension line
      addBox(sx, railY - 0.004, 0, 0.016, 0.018, 0.016, 1);
      // Minimalist matte-metal pinch clip gripping front & back of shoulder/waistband
      addBox(sx, topY + 0.022, 0, 0.026, 0.032, 0.024, 1);
      addBox(sx, topY - 0.012, 0.014, 0.022, 0.048, 0.010, 1);
      addBox(sx, topY - 0.012, -0.014, 0.022, 0.048, 0.010, 1);
    }

    return {
      verts: new Float32Array(verts),
      indices: new Uint16Array(indices),
    };
  }

  /* ---- Shaders ---- */
  const GARMENT_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    attribute float aSide;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    uniform vec4 uCloth; // x=time, y=bendX (swipe/pendulum lag), z=twistY (spin hem lag), w=billow stiffness
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying float vSide;
    void main() {
      // Top edge (vUv.y = 0) stays pinned to the line clips; lower body & hem drape/sway under gravity
      float pin = clamp(aUv.y, 0.0, 1.0);
      float w = pin * pin;
      vec3 pos = aPos;

      // 1. Horizontal cloth lag trailing behind rack swipe & gentle breeze
      pos.x += uCloth.y * w * 0.14;

      // 2. Gentle ambient air billow (front-to-back soft wave along hanging cloth)
      float breeze = sin(uCloth.x * 1.35 + aPos.x * 4.2 + pin * 2.2) * 0.024 * uCloth.w * w
                   + cos(uCloth.x * 0.85 - aPos.x * 2.6) * 0.012 * uCloth.w * w;
      pos.z += breeze;

      // 3. Rotational hem inertia: shoulders lead when spinning 360°, lower hem follows smoothly
      float twist = uCloth.z * w * 0.22 * uCloth.w;
      float ct = cos(twist), st = sin(twist);
      vec2 rotXZ = vec2(pos.x * ct + pos.z * st, -pos.x * st + pos.z * ct);
      pos.x = rotXZ.x;
      pos.z = rotXZ.y;

      vec4 wp = uModel * vec4(pos, 1.0);
      vWorldPos = wp.xyz;
      vNorm = normalize(mat3(uModel) * aNorm);
      vUv = aUv;
      vSide = aSide;
      gl_Position = uMVP * vec4(pos, 1.0);
    }
  `;

  const GARMENT_FS = `
    precision highp float;
    uniform sampler2D uFrontTex;
    uniform sampler2D uBackTex;
    uniform vec2 uTexel;
    uniform float uBump;
    uniform float uSheen;
    uniform float uShade;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying float vSide;

    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

    void main() {
      bool isBack = vSide > 0.5 && vSide < 1.5;
      bool isRim = vSide >= 1.5;
      vec4 tex = isBack ? texture2D(uBackTex, vUv) : texture2D(uFrontTex, vUv);
      if (!isRim && tex.a < 0.08) discard;

      // Micro-bump from 2D fabric luminance gradient (cable knit braids, wool weave, denim twill)
      vec3 N = normalize(vNorm);
      if (!isRim) {
        vec4 tL = isBack ? texture2D(uBackTex, vUv - vec2(uTexel.x, 0.0)) : texture2D(uFrontTex, vUv - vec2(uTexel.x, 0.0));
        vec4 tR = isBack ? texture2D(uBackTex, vUv + vec2(uTexel.x, 0.0)) : texture2D(uFrontTex, vUv + vec2(uTexel.x, 0.0));
        vec4 tU = isBack ? texture2D(uBackTex, vUv - vec2(0.0, uTexel.y)) : texture2D(uFrontTex, vUv - vec2(0.0, uTexel.y));
        vec4 tD = isBack ? texture2D(uBackTex, vUv + vec2(0.0, uTexel.y)) : texture2D(uFrontTex, vUv + vec2(0.0, uTexel.y));
        float gx = (luma(tR.rgb) - luma(tL.rgb)) * uBump;
        float gy = (luma(tU.rgb) - luma(tD.rgb)) * uBump;
        N = normalize(N + vec3(-gx, gy, 0.0));
      }

      vec3 V = normalize(vec3(0.0, 0.0, 3.2) - vWorldPos);
      // 3-point dark gallery studio lighting
      vec3 Lkey = normalize(vec3(-0.48, 0.68, 0.72));
      vec3 Lfill = normalize(vec3(0.62, 0.12, 0.55));
      vec3 Lrim = normalize(vec3(0.15, 0.55, -0.82));

      // Soft wrap diffuse (cloth scatters light softly)
      float diffKey = clamp((dot(N, Lkey) + 0.35) / 1.35, 0.0, 1.0);
      float diffFill = clamp((dot(N, Lfill) + 0.25) / 1.25, 0.0, 1.0);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
      float rim = fresnel * (0.45 + 0.55 * max(dot(N, Lrim), 0.0));

      vec3 baseCol = tex.rgb;
      if (isRim) {
        // Side-seam edge uses darkened fabric tone so 90° profile looks sewn & solid
        baseCol = max(baseCol, vec3(0.06)) * 0.78;
      }

      vec3 light = vec3(0.46, 0.45, 0.44)
                 + vec3(0.64, 0.61, 0.56) * diffKey
                 + vec3(0.18, 0.19, 0.22) * diffFill;
      vec3 col = baseCol * light + vec3(0.95, 0.91, 0.84) * rim * uSheen;

      // Apply Cover Flow distance dimming (uShade: 0 at center -> 0.68 at sides)
      col *= (1.0 - uShade * 0.72);

      float alpha = isRim ? (tex.a > 0.05 ? 0.94 : 0.0) : tex.a;
      if (alpha < 0.05) discard;
      gl_FragColor = vec4(col * alpha, alpha);
    }
  `;

  const HANGER_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute float aMat;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    varying float vMat;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNorm = normalize(mat3(uModel) * aNorm);
      vMat = aMat;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const HANGER_FS = `
    precision mediump float;
    uniform float uShade;
    varying vec3 vNorm;
    varying vec3 vWorldPos;
    varying float vMat;
    void main() {
      vec3 N = normalize(vNorm);
      vec3 V = normalize(vec3(0.0, 0.0, 3.2) - vWorldPos);
      vec3 L = normalize(vec3(-0.45, 0.75, 0.68));
      vec3 H = normalize(L + V);
      float diff = max(dot(N, L), 0.0);
      float spec = pow(max(dot(N, H), 0.0), vMat > 0.5 ? 36.0 : 14.0);
      // 0 = dark walnut wood, 1 = brushed champagne metal
      vec3 base = vMat > 0.5 ? vec3(0.56, 0.52, 0.46) : vec3(0.28, 0.18, 0.11);
      vec3 col = base * (0.38 + 0.68 * diff) + vec3(0.95, 0.90, 0.80) * spec * (vMat > 0.5 ? 0.65 : 0.22);
      col *= (1.0 - uShade * 0.72);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn("Shader error:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn("Program link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  function createTexture(gl, img) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return tex;
  }

  /* ---- Individual 3D Garment Viewport Instance ---- */
  function createViewer(canvas, item) {
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    if (!gl) return null;

    const extUint = gl.getExtension("OES_element_index_uint");
    const gProg = createProgram(gl, GARMENT_VS, GARMENT_FS);
    const hProg = createProgram(gl, HANGER_VS, HANGER_FS);
    if (!gProg || !hProg) return null;

    const spec = getSpec(item.form);
    const state = {
      gl,
      canvas,
      spec,
      ready: false,
      destroyed: false,
      rotY: 0,
      rotX: 0,
      rotZ: 0,
      shade: 0,
      gProg,
      hProg,
      gVbo: null,
      gIbo: null,
      gCount: 0,
      gIdxType: extUint ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      hVbo: null,
      hIbo: null,
      hCount: 0,
      frontTex: null,
      backTex: null,
      texel: [1 / 512, 1 / 512],
    };

    const gLoc = {
      aPos: gl.getAttribLocation(gProg, "aPos"),
      aNorm: gl.getAttribLocation(gProg, "aNorm"),
      aUv: gl.getAttribLocation(gProg, "aUv"),
      aSide: gl.getAttribLocation(gProg, "aSide"),
      uMVP: gl.getUniformLocation(gProg, "uMVP"),
      uModel: gl.getUniformLocation(gProg, "uModel"),
      uFrontTex: gl.getUniformLocation(gProg, "uFrontTex"),
      uBackTex: gl.getUniformLocation(gProg, "uBackTex"),
      uTexel: gl.getUniformLocation(gProg, "uTexel"),
      uBump: gl.getUniformLocation(gProg, "uBump"),
      uSheen: gl.getUniformLocation(gProg, "uSheen"),
      uShade: gl.getUniformLocation(gProg, "uShade"),
      uCloth: gl.getUniformLocation(gProg, "uCloth"),
    };
    const hLoc = {
      aPos: gl.getAttribLocation(hProg, "aPos"),
      aNorm: gl.getAttribLocation(hProg, "aNorm"),
      aMat: gl.getAttribLocation(hProg, "aMat"),
      uMVP: gl.getUniformLocation(hProg, "uMVP"),
      uModel: gl.getUniformLocation(hProg, "uModel"),
      uShade: gl.getUniformLocation(hProg, "uShade"),
    };

    function resizeIfNeeded() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(64, Math.round((canvas.clientWidth || 240) * dpr));
      const ch = Math.max(64, Math.round((canvas.clientHeight || 300) * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      return cw / ch;
    }

    function render(rotYDeg, rotXDeg, rotZDeg, shade, cloth) {
      if (state.destroyed || !state.ready) return;
      state.rotY = rotYDeg;
      state.rotX = rotXDeg;
      state.rotZ = rotZDeg;
      state.shade = shade;

      const aspect = resizeIfNeeded();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Perspective camera framed so y in [-1, 1] fits cleanly inside canvas
      const fov = 32 * Math.PI / 180;
      const dist = 3.75;
      const proj = mat4Perspective(fov, aspect, 0.2, 20);
      const view = mat4Translate(0, -0.02, -dist);

      // Pendulum pivot around the overhead line (y = 0.99), then 3D Y/X rotation
      const ry = (rotYDeg || 0) * Math.PI / 180;
      const rx = (rotXDeg || 0) * Math.PI / 180;
      const rz = (rotZDeg || 0) * Math.PI / 180;
      let model = mat4Translate(0, 0.99, 0);
      model = mat4Mul(model, mat4RotZ(rz));
      model = mat4Mul(model, mat4Translate(0, -0.99, 0));
      model = mat4Mul(model, mat4RotX(rx));
      model = mat4Mul(model, mat4RotY(ry));

      const mvp = mat4Mul(proj, mat4Mul(view, model));

      // 1. Draw minimalist twin line-clips & suspension wires
      gl.disable(gl.CULL_FACE);
      gl.useProgram(hProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.hVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.hIbo);
      gl.enableVertexAttribArray(hLoc.aPos);
      gl.vertexAttribPointer(hLoc.aPos, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(hLoc.aNorm);
      gl.vertexAttribPointer(hLoc.aNorm, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(hLoc.aMat);
      gl.vertexAttribPointer(hLoc.aMat, 1, gl.FLOAT, false, 28, 24);
      gl.uniformMatrix4fv(hLoc.uMVP, false, mvp);
      gl.uniformMatrix4fv(hLoc.uModel, false, model);
      gl.uniform1f(hLoc.uShade, shade || 0);
      gl.drawElements(gl.TRIANGLES, state.hCount, gl.UNSIGNED_SHORT, 0);

      // 2. Draw 3D Garment with hanging-on-a-line cloth dynamics
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(gProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.gVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.gIbo);
      gl.enableVertexAttribArray(gLoc.aPos);
      gl.vertexAttribPointer(gLoc.aPos, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(gLoc.aNorm);
      gl.vertexAttribPointer(gLoc.aNorm, 3, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(gLoc.aUv);
      gl.vertexAttribPointer(gLoc.aUv, 2, gl.FLOAT, false, 36, 24);
      gl.enableVertexAttribArray(gLoc.aSide);
      gl.vertexAttribPointer(gLoc.aSide, 1, gl.FLOAT, false, 36, 32);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state.frontTex);
      gl.uniform1i(gLoc.uFrontTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, state.backTex);
      gl.uniform1i(gLoc.uBackTex, 1);

      gl.uniformMatrix4fv(gLoc.uMVP, false, mvp);
      gl.uniformMatrix4fv(gLoc.uModel, false, model);
      gl.uniform2f(gLoc.uTexel, state.texel[0], state.texel[1]);
      gl.uniform1f(gLoc.uBump, spec.bump);
      gl.uniform1f(gLoc.uSheen, spec.sheen);
      gl.uniform1f(gLoc.uShade, shade || 0);
      const c = cloth || {};
      gl.uniform4f(gLoc.uCloth, c.time || 0, c.bendX || 0, c.twistY || 0, c.billow !== undefined ? c.billow : spec.billow);
      gl.drawElements(gl.TRIANGLES, state.gCount, state.gIdxType, 0);
    }

    function destroy() {
      state.destroyed = true;
      if (state.gVbo) gl.deleteBuffer(state.gVbo);
      if (state.gIbo) gl.deleteBuffer(state.gIbo);
      if (state.hVbo) gl.deleteBuffer(state.hVbo);
      if (state.hIbo) gl.deleteBuffer(state.hIbo);
      if (state.frontTex) gl.deleteTexture(state.frontTex);
      if (state.backTex && state.backTex !== state.frontTex) gl.deleteTexture(state.backTex);
    }

    // Load 2D front + back cutouts and build 3D mesh
    const frontUrl = item.frontImageUrl || item.imageUrl;
    const backUrl = item.backImageUrl || frontUrl;
    Promise.all([loadImage(frontUrl), loadImage(backUrl)]).then(([fImg, bImg]) => {
      if (state.destroyed || !fImg) return;
      const cacheKey = `${item.form || "def"}|${frontUrl}|${backUrl}`;
      let geom = MESH_CACHE.get(cacheKey);
      if (!geom) {
        const gMesh = buildGarmentGeometry(fImg, bImg, spec);
        const hMesh = buildHangerGeometry(spec, gMesh.halfW);
        geom = { gMesh, hMesh };
        MESH_CACHE.set(cacheKey, geom);
      }

      state.frontTex = createTexture(gl, fImg);
      state.backTex = bImg && bImg !== fImg ? createTexture(gl, bImg) : state.frontTex;
      state.texel = [1 / (fImg.naturalWidth || 512), 1 / (fImg.naturalHeight || 512)];

      state.gVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, state.gVbo);
      gl.bufferData(gl.ARRAY_BUFFER, geom.gMesh.verts, gl.STATIC_DRAW);

      state.gIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.gIbo);
      const idxData = extUint ? geom.gMesh.indices : new Uint16Array(geom.gMesh.indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxData, gl.STATIC_DRAW);
      state.gCount = idxData.length;

      state.hVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, state.hVbo);
      gl.bufferData(gl.ARRAY_BUFFER, geom.hMesh.verts, gl.STATIC_DRAW);

      state.hIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.hIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.hMesh.indices, gl.STATIC_DRAW);
      state.hCount = geom.hMesh.indices.length;

      state.ready = true;
      canvas.classList.add("ready");
      render(state.rotY, state.rotX, state.rotZ, state.shade);
    });

    return { render, destroy, get ready() { return state.ready; } };
  }

  window.Fashion3D = { createViewer };
})();
