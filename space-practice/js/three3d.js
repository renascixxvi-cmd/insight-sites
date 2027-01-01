/* 공간 미감 연습실 — 3D 보기
   배치한 평면과 색 조합 탭의 색으로 3D 방을 만들어요.
   three.js는 3D를 처음 열 때만 불러와서 첫 화면을 가볍게 유지해요. */
window.SP = window.SP || {};
(function () {
  // 같은 폴더의 js/vendor를 먼저 쓰고, 없으면 공개 CDN에서 불러와요
  const SRC = [
    ['js/vendor/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'],
    ['js/vendor/OrbitControls.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js']
  ];
  const WH = 2.4, T = 0.12; // 벽 높이, 두께(m)
  let loading = null, R = null;

  function load() {
    if (window.THREE && THREE.OrbitControls) return Promise.resolve();
    if (loading) return loading;
    const add = src => new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error(src)); };
      document.head.appendChild(s);
    });
    const either = pair => add(pair[0]).catch(() => add(pair[1]));
    loading = (window.THREE ? Promise.resolve() : either(SRC[0])).then(() => THREE.OrbitControls ? null : either(SRC[1]));
    loading.catch(() => { loading = null; });
    return loading;
  }

  /* ---------- 장면 만들기 ---------- */
  function buildRoom(opt) {
    const sc = opt.sc, C = opt.colors, W = sc.W / 100, H = sc.H / 100;
    const g = new THREE.Group(), walls = [], mats = {};
    const X = cx => cx / 100 - W / 2, Z = cy => cy / 100 - H / 2;
    const mat = (c, o) => {
      const key = c + JSON.stringify(o || {});
      if (mats[key]) return mats[key];
      const m = mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.82, metalness: 0 }, o || {}));
      m.color.convertSRGBToLinear(); m.emissive.convertSRGBToLinear();
      return m;
    };
    const box = (parent, w, h, d, x, y, z, c, o) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, o));
      m.position.set(x, y, z); m.castShadow = !(o && o.transparent); m.receiveShadow = true;
      parent.add(m); return m;
    };
    const cyl = (parent, r1, r2, h, x, y, z, c, seg) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 20), mat(c));
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const ceil = C.ceiling === 'same' ? C.wall : C.ceiling;

    // 바닥: 공간 외곽선 모양 그대로
    const shp = new THREE.Shape();
    SP.shape.outline(sc).forEach((p, i) => shp[i ? 'lineTo' : 'moveTo'](X(p[0]), -Z(p[1])));
    const fl = new THREE.Mesh(new THREE.ShapeGeometry(shp), mat(C.floor, { side: THREE.DoubleSide }));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
    // 벽: 외곽선 조각마다 세워요 (문·창은 비워요)
    const wain = C.pattern === 'wainscot', groups = {};
    SP.shape.segments(sc).forEach(s => {
      // 같은 방향 벽은 묶어서, 카메라 쪽이면 함께 숨겨요
      const nk = Math.round(Math.atan2(s.n[1], s.n[0]) / (Math.PI / 8));
      let wg = groups[nk];
      if (!wg) { wg = groups[nk] = new THREE.Group(); wg.userData.n = [s.n[0], 0, s.n[1]]; walls.push(wg); g.add(wg); }
      const ax = X(s.a[0]) + s.n[0] * T / 2, az = Z(s.a[1]) + s.n[1] * T / 2, bx = X(s.b[0]) + s.n[0] * T / 2, bz = Z(s.b[1]) + s.n[1] * T / 2;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.005) return;
      const accent = s.side === 'l' && C.accentOn, color = accent ? C.accentWall : C.wall;
      const piece = (y0, y1, c, o) => {
        const m = box(wg, len + (o ? 0 : T * 0.6), y1 - y0, T, (ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, c, o);
        m.rotation.y = -Math.atan2(bz - az, bx - ax);
      };
      const solid = (y0, y1) => {
        if (wain && !accent) { if (y0 < 0.9) piece(y0, Math.min(y1, 0.9), C.accentWall); if (y1 > 0.9) piece(Math.max(y0, 0.9), y1, color); }
        else piece(y0, y1, color);
      };
      if (s.op === 'door') solid(2.1, WH);
      else if (s.op === 'win') { solid(0, 0.9); solid(2.1, WH); piece(0.9, 2.1, '#cfe3f2', { transparent: true, opacity: 0.28, roughness: 0.1 }); }
      else solid(0, WH);
    });

    // 가구
    const wood = C.wood, dark = shade(C.wood, -0.35), soft = C.sofa, acc = C.accent;
    const all = sc.fixed.map(f => Object.assign({ fixed: 1 }, f)).concat(opt.items);
    all.forEach((it, n) => {
      if (!SP.DEF[it.k]) return;
      const d = Object.assign({}, SP.DEF[it.k], it.w ? { w: it.w } : {}, it.d ? { d: it.d } : {});
      const w = d.w / 100, dp = d.d / 100, ig = new THREE.Group();
      ig.position.set(X(it.x), 0, Z(it.y)); ig.rotation.y = -it.rot * Math.PI / 180;
      g.add(ig);
      ig.userData.key = it.fixed ? 'f' + n : String(n - sc.fixed.length);
      ig.userData.at = [it.x, it.y];
      if (it.h) ig.scale.y = it.h / SP.defH(it.k);
      const chair = (x, z, face) => { // face: 의자가 바라보는 방향(라디안)
        const cg = new THREE.Group(); cg.position.set(x, 0, z); cg.rotation.y = face; ig.add(cg);
        box(cg, 0.42, 0.05, 0.42, 0, 0.45, 0, wood);
        box(cg, 0.42, 0.42, 0.04, 0, 0.68, -0.19, wood);
        [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(p => box(cg, 0.03, 0.45, 0.03, p[0], 0.225, p[1], dark));
      };
      const legs = (h, inset) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(p => box(ig, 0.04, h, 0.04, p[0] * (w / 2 - inset), h / 2, p[1] * (dp / 2 - inset), dark));
      switch (d.kind) {
        case 'bed':
          box(ig, w, 0.3, dp, 0, 0.15, 0, wood);
          box(ig, w - 0.04, 0.2, dp - 0.04, 0, 0.4, 0, '#f4f2ee');
          box(ig, w + 0.02, 0.07, dp * 0.62, 0, 0.53, dp * 0.19, soft);
          box(ig, w, 0.9, 0.06, 0, 0.45, -dp / 2 + 0.03, wood);
          (it.k === 'bedQ' ? [-w / 4, w / 4] : [0]).forEach(x => box(ig, it.k === 'bedQ' ? w / 2 - 0.1 : w - 0.2, 0.12, 0.32, x, 0.56, -dp / 2 + 0.28, shade(acc, 0.55)));
          break;
        case 'side':
          box(ig, w, 0.55, dp, 0, 0.275, 0, wood);
          break;
        case 'storage': {
          const h = it.k === 'ward' ? 2.0 : it.k === 'shelf' ? 1.8 : 0.9;
          box(ig, w, h, dp, 0, h / 2, 0, wood);
          box(ig, it.k === 'ward' ? 0.01 : w - 0.04, h - 0.1, 0.01, 0, h / 2, dp / 2 + 0.005, dark);
          if (it.k === 'shelf') [0.45, 0.9, 1.35].forEach((y, i) => box(ig, 0.22, 0.26, 0.2, -w / 4 + i * 0.12, y + 0.14, 0, i % 2 ? acc : '#e9e5dc'));
          break;
        }
        case 'desk':
          box(ig, w, 0.04, dp, 0, 0.73, 0, wood); legs(0.71, 0.04);
          chair(0, dp / 2 + 0.25, Math.PI);
          break;
        case 'sofa': case 'chair':
          box(ig, w, 0.42, dp, 0, 0.21, 0, soft);
          box(ig, w, 0.42, 0.2, 0, 0.63, -dp / 2 + 0.1, soft);
          box(ig, 0.16, 0.22, dp, -w / 2 + 0.08, 0.53, 0, soft);
          box(ig, 0.16, 0.22, dp, w / 2 - 0.08, 0.53, 0, soft);
          if (d.kind === 'sofa') { box(ig, 0.42, 0.34, 0.12, -w / 4, 0.6, -dp / 2 + 0.28, acc); box(ig, 0.4, 0.32, 0.12, w / 4, 0.6, -dp / 2 + 0.28, shade(acc, 0.45)); }
          break;
        case 'ctable':
          box(ig, w, 0.05, dp, 0, 0.4, 0, wood); legs(0.38, 0.05);
          cyl(ig, 0.06, 0.05, 0.16, 0.1, 0.5, 0, acc);
          break;
        case 'tv':
          box(ig, w, 0.45, dp, 0, 0.225, 0, wood);
          box(ig, w * 0.78, 0.7, 0.04, 0, 0.45 + 0.42, -0.02, '#151515', { roughness: 0.3 });
          break;
        case 'rug': {
          const r = box(ig, w, 0.012, dp, 0, 0.006, 0, C.rug); r.castShadow = false;
          break;
        }
        case 'plant':
          cyl(ig, w * 0.42, w * 0.32, 0.36, 0, 0.18, 0, '#6b5a4a');
          { const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat('#5f7a54')); s.position.set(0, 0.72, 0); s.scale.set(1, 1.3, 1); s.castShadow = true; ig.add(s); }
          break;
        case 'lamp':
          cyl(ig, 0.15, 0.15, 0.03, 0, 0.015, 0, '#2a2a2a');
          cyl(ig, 0.012, 0.012, 1.45, 0, 0.73, 0, '#2a2a2a', 8);
          { const l = cyl(ig, 0.13, 0.2, 0.28, 0, 1.5, 0, '#f3ecdf'); l.material = mat('#f3ecdf', { emissive: '#f3dca0', emissiveIntensity: 0.25 }); }
          break;
        case 'kitchen':
          if (it.k === 'fridge') box(ig, w, 1.8, dp, 0, 0.9, 0, '#e6e6e3', { roughness: 0.4 });
          else { box(ig, w, 0.88, dp, 0, 0.44, 0, it.k === 'kitchen' ? '#cfd3d6' : '#dcdcd8'); box(ig, w, 0.04, dp, 0, 0.9, 0, '#f2f2f0', { roughness: 0.4 }); }
          if (it.k === 'kitchen') box(ig, w, 1.5, 0.06, 0, 1.65, -dp / 2 + 0.03, '#cfd3d6');
          break;
        case 'table': {
          const top = it.k === 'bar' ? 1.05 : 0.74;
          if (d.chairs === 'round') {
            cyl(ig, w / 2, w / 2, 0.04, 0, top, 0, wood, 32); cyl(ig, 0.04, 0.04, top, 0, top / 2, 0, dark, 10);
            [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(p => chair(p[0] * (w / 2 + 0.22), p[1] * (w / 2 + 0.22), Math.atan2(-p[0], -p[1])));
          } else {
            box(ig, w, 0.04, dp, 0, top, 0, wood); legs(top - 0.02, 0.05);
            const per = d.chairs === 'both' ? d.seats / 2 : d.seats;
            for (let i = 0; i < per; i++) {
              const x = -w / 2 + (w / per) * (i + 0.5);
              if (it.k === 'bar') cyl(ig, 0.17, 0.15, 0.75, x, 0.375, dp / 2 + 0.25, dark, 16);
              else {
                chair(x, dp / 2 + 0.25, Math.PI);
                if (d.chairs === 'both') chair(x, -dp / 2 - 0.25, 0);
              }
            }
          }
          break;
        }
        case 'counter':
          if (it.k === 'show') { box(ig, w, 0.6, dp, 0, 0.3, 0, dark); box(ig, w, 0.4, dp, 0, 0.8, 0, '#dfeef5', { transparent: true, opacity: 0.35, roughness: 0.1 }); }
          else { box(ig, w, 1.0, dp, 0, 0.5, 0, dark); box(ig, w + 0.04, 0.05, dp + 0.04, 0, 1.03, 0, '#f2f2f0'); cyl(ig, 0.05, 0.05, 0.12, w / 4, 1.11, 0, acc); }
          break;
        case 'art':
          box(ig, w, 2.3, dp, 0, 1.15, 0, '#f7f5f0');
          [-1, 1].forEach(z => { box(ig, w * 0.6, 0.95, 0.02, 0, 1.45, z * (dp / 2 + 0.011), soft); box(ig, w * 0.25, 0.5, 0.02, -w * 0.08, 1.5, z * (dp / 2 + 0.022), acc); });
          break;
        case 'pedestal':
          box(ig, w, 1, dp, 0, 0.5, 0, '#f4f2ec');
          { const k = new THREE.Mesh(new THREE.TorusKnotGeometry(0.11, 0.04, 80, 12), mat(acc)); k.position.y = 1.2; k.castShadow = true; ig.add(k); }
          break;
        case 'bench':
          box(ig, w, 0.08, dp, 0, 0.41, 0, wood); legs(0.37, 0.08);
          break;
        default:
          box(ig, w, 0.5, dp, 0, 0.25, 0, wood);
      }
    });
    return { g, walls, W, H, ceil, poly: SP.shape.outline(sc).map(p => [X(p[0]), Z(p[1])]) };
  }

  function shade(h, k) {
    const n = parseInt(h.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
    const v = k >= 0 ? c.map(x => x + (255 - x) * k) : c.map(x => x * (1 + k));
    return '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  }

  /* ---------- 화면 ---------- */
  function disposeGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    const seen = new Set();
    g.traverse(o => { if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); } });
  }

  function create(container) {
    container.innerHTML = '';
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    const ui = document.createElement('div');
    ui.className = 'v3dui';
    ui.innerHTML = '<button type="button" data-v="tilt">비스듬히</button><button type="button" data-v="top">위에서</button><button type="button" data-v="walk">걷기</button><select aria-label="눈높이"><option value="1.55">선 눈 1.55m</option><option value="1.15">앉은 눈 1.15m</option><option value="1">어린이 1.0m</option></select><button type="button" data-n="1" aria-pressed="false">밤 조명</button>';
    const pad = document.createElement('div');
    pad.className = 'v3dpad'; pad.hidden = true;
    pad.innerHTML = '<span></span><button type="button" data-k="w">▲</button><span></span><button type="button" data-k="a">◀</button><button type="button" data-k="s">▼</button><button type="button" data-k="d">▶</button>';
    container.appendChild(pad);
    container.appendChild(ui);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 1;
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb9b2a4, 0.62);
    const lamp = new THREE.PointLight(0xffb86b, 0, 14);
    lamp.position.set(0, 2.2, 0);
    scene.add(hemi, lamp);
    const sun = new THREE.DirectionalLight(0xfff6e8, 0.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);
    const r = { container, renderer, scene, camera, controls, sun, room: null, raf: 0, key: '', opt: null, hemi, lamp, walk: null, night: false, eye: 1.55, keys: {}, pad };
    // 가구를 잡으면 바닥을 따라 옮기고, 빈 곳을 잡으면 시점을 돌려요
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    let grab = null;
    const aim = e => {
      const b = renderer.domElement.getBoundingClientRect();
      ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
      ray.setFromCamera(ptr, camera);
    };
    const pick = () => {
      if (!r.room) return null;
      const list = ray.intersectObjects(r.room.g.children, true);
      for (const h of list) {
        let o = h.object, shown = true;
        for (let p = o; p; p = p.parent) if (!p.visible) shown = false;
        if (!shown) continue;
        while (o && o.userData.key === undefined) o = o.parent;
        if (o) return o;
        if (h.object.geometry.parameters && h.object.geometry.parameters.height > 0.05) return null;
      }
      return null;
    };
    renderer.domElement.addEventListener('pointerdown', e => {
      if (r.walk) { r.look = [e.clientX, e.clientY]; renderer.domElement.setPointerCapture(e.pointerId); return; }
      if (!r.opt || !r.opt.drag || !e.isPrimary || e.button > 0) return;
      aim(e);
      let o = pick();
      if (!o) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (r.opt.example) { SP.layout.adoptExample(); r.opt.example = false; }
      if (!ray.ray.intersectPlane(floor, hit)) return;
      grab = { o, dx: o.position.x - hit.x, dz: o.position.z - hit.z, moved: false, d: r.opt.drag.start(o.userData.key), at: null };
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
    }, true);
    renderer.domElement.addEventListener('pointermove', e => {
      if (r.walk && r.look) {
        r.walk.yaw += (e.clientX - r.look[0]) * 0.005;
        r.walk.pitch = Math.max(-1, Math.min(1, r.walk.pitch + (e.clientY - r.look[1]) * 0.004));
        r.look = [e.clientX, e.clientY];
        return;
      }
      if (!grab) return;
      aim(e);
      if (!ray.ray.intersectPlane(floor, hit)) return;
      const W = r.room.W, H = r.room.H;
      const x = Math.max(-W / 2, Math.min(W / 2, hit.x + grab.dx)), z = Math.max(-H / 2, Math.min(H / 2, hit.z + grab.dz));
      grab.o.position.x = x; grab.o.position.z = z; grab.moved = true;
      grab.at = [(x + W / 2) * 100, (z + H / 2) * 100];
    });
    const drop = () => {
      r.look = null;
      if (!grab) return;
      const g = grab; grab = null; controls.enabled = true;
      if (g.at) r.opt.drag.move(g.d, g.at[0], g.at[1]);
      r.opt.drag.end(g.d, g.moved);
    };
    renderer.domElement.addEventListener('pointerup', drop);
    renderer.domElement.addEventListener('pointercancel', drop);
    ui.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n) { r.night = !r.night; b.setAttribute('aria-pressed', r.night); light(r); }
      else view(r, b.dataset.v);
    });
    ui.querySelector('select').onchange = e => { r.eye = +e.target.value; };
    const K = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
    r.down = e => { if (!r.walk || !K[e.code] || !container.offsetParent || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; r.keys[K[e.code]] = 1; e.preventDefault(); };
    r.up = e => { delete r.keys[K[e.code]]; };
    r.blur = () => { r.keys = {}; };
    addEventListener('keydown', r.down); addEventListener('keyup', r.up); addEventListener('blur', r.blur);
    pad.querySelectorAll('[data-k]').forEach(b => {
      b.onpointerdown = () => { r.keys[b.dataset.k] = 1; };
      b.onpointerup = b.onpointerleave = b.onpointercancel = () => { delete r.keys[b.dataset.k]; };
    });
    let last = 0;
    r.ro = new ResizeObserver(() => size(r));
    r.ro.observe(container);
    const tick = t => {
      r.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, ((t || 0) - last) / 1000 || 0); last = t || 0;
      if (!container.offsetParent) return; // 숨겨져 있으면 그리지 않아요
      if (r.walk && r.room) {
        const p = r.walk, k = r.keys, f = (k.w ? 1 : 0) - (k.s ? 1 : 0), s = (k.d ? 1 : 0) - (k.a ? 1 : 0), v = 1.6 * dt;
        const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), hw = r.room.W / 2 - 0.2, hh = r.room.H / 2 - 0.2;
        const nx = Math.max(-hw, Math.min(hw, p.x + (-sn * f + cs * s) * v)), nz = Math.max(-hh, Math.min(hh, p.z + (-cs * f - sn * s) * v));
        const P = r.room.poly, free = (x, z) => SP.shape.inside(P, x, z);
        if (free(nx, nz)) { p.x = nx; p.z = nz; } else if (free(nx, p.z)) p.x = nx; else if (free(p.x, nz)) p.z = nz;
        camera.position.set(p.x, r.eye, p.z);
        camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
        r.room.walls.forEach(w => { w.visible = true; });
        renderer.render(scene, camera);
        return;
      }
      controls.update();
      // 카메라 쪽 벽은 숨겨서 방 안이 보이게
      if (r.room) {
        const v = camera.position.clone().sub(controls.target);
        r.room.walls.forEach(w => { const n = w.userData.n; w.visible = n[0] * v.x + n[2] * v.z < 0.2 * Math.hypot(v.x, v.z); });
      }
      renderer.render(scene, camera);
    };
    tick();
    return r;
  }

  function size(r) {
    const w = r.container.clientWidth, h = r.container.clientHeight;
    if (!w || !h) return;
    r.renderer.setSize(w, h, false);
    r.renderer.domElement.style.width = '100%';
    r.renderer.domElement.style.height = '100%';
    r.camera.aspect = w / h; r.camera.updateProjectionMatrix();
  }

  function light(r) {
    r.hemi.intensity = r.night ? 0.2 : 0.62;
    r.sun.intensity = r.night ? 0 : 0.5;
    r.lamp.intensity = r.night ? 0.9 : 0;
    if (r.bg) r.scene.background = r.night ? new THREE.Color('#14161d').convertSRGBToLinear() : r.bg;
  }

  function view(r, kind) {
    const m = Math.max(r.room.W, r.room.H), c = r.controls;
    const walking = kind === 'walk';
    let sz = r.room.H / 2 - 0.4;
    while (sz > -r.room.H / 2 && !SP.shape.inside(r.room.poly, 0, sz)) sz -= 0.1;
    r.walk = walking ? { x: 0, z: sz, yaw: 0, pitch: -0.1 } : null;
    r.keys = {}; r.pad.hidden = !walking; c.enabled = !walking;
    r.camera.fov = walking ? 72 : 45; r.camera.updateProjectionMatrix();
    if (walking) return;
    c.target.set(0, kind === 'eye' ? 1.2 : 0.6, 0);
    if (kind === 'top') r.camera.position.set(0.001, m * 1.55 + 2, 0.35);
    else if (kind === 'eye') r.camera.position.set(0, 1.55, r.room.H / 2 - 0.3);
    else r.camera.position.set(m * 0.75 + 0.8, m * 0.85 + 1.4, m * 0.95 + 1.2);
    c.maxDistance = m * 4 + 6;
    c.update();
  }

  function apply(r, opt) {
    const first = !r.room, prevKey = r.key;
    r.opt = opt;
    if (r.room) { r.scene.remove(r.room.g); disposeGroup(r.room.g); }
    r.room = buildRoom(opt);
    r.scene.add(r.room.g);
    r.scene.background = new THREE.Color(/^(#|rgb)/.test(opt.bg || '') ? opt.bg.replace(/rgba\((\d+), (\d+), (\d+), [^)]+\)/, 'rgb($1, $2, $3)') : '#e8e8e4').convertSRGBToLinear();
    r.bg = r.scene.background; light(r);
    const m = Math.max(r.room.W, r.room.H);
    Object.assign(r.sun.shadow.camera, { left: -m, right: m, top: m, bottom: -m, near: 0.5, far: m * 4 + 20 });
    r.sun.shadow.camera.updateProjectionMatrix();
    r.sun.position.set(m * 0.6, m + 4, m * 0.4);
    r.key = opt.sc.id + ':' + opt.sc.W + 'x' + opt.sc.H;
    size(r);
    if (first || prevKey !== r.key) view(r, 'tilt');
  }

  function show(container, opt) {
    if (!R || R.container !== container || !container.querySelector('canvas')) container.innerHTML = '<p class="v3dmsg">3D 방을 준비하고 있어요…</p>';
    const fail = (msg, e) => {
      const p = document.createElement('p'); p.className = 'v3dmsg'; p.textContent = msg;
      if (e && e.message) { const s = document.createElement('small'); s.textContent = ' (' + e.message + ')'; p.appendChild(s); }
      container.innerHTML = ''; container.appendChild(p);
    };
    return load().then(() => {
      try {
        if (!R || R.container !== container || !container.querySelector('canvas')) { hide(); R = create(container); }
        apply(R, opt);
      } catch (e) {
        R = null;
        fail('이 브라우저에서 3D를 그리지 못했어요. 다른 브라우저나 기기에서 열어 보세요.', e);
      }
    }, e => fail('3D 도구를 불러오지 못했어요. 인터넷에 연결된 상태에서 다시 눌러 주세요.', e));
  }

  function hide() {
    if (!R) return;
    cancelAnimationFrame(R.raf);
    removeEventListener('keydown', R.down); removeEventListener('keyup', R.up); removeEventListener('blur', R.blur);
    R.ro.disconnect();
    if (R.room) disposeGroup(R.room.g);
    R.controls.dispose();
    R.renderer.dispose();
    R.container.innerHTML = '';
    R = null;
  }

  // 보드에 넣을 3D 그림 한 장
  function shot(opt) {
    return load().then(() => {
      const ren = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      ren.setSize(900, 700); ren.outputEncoding = THREE.sRGBEncoding;
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 900 / 700, 0.05, 200), room = buildRoom(opt);
      const sun = new THREE.DirectionalLight(0xfff6e8, 0.5), m = Math.max(room.W, room.H);
      sun.position.set(m, m + 4, m / 2);
      scene.add(room.g, sun, new THREE.HemisphereLight(0xffffff, 0xb9b2a4, 0.62));
      scene.background = new THREE.Color('#e8e8e4').convertSRGBToLinear();
      cam.position.set(m * 0.75 + 0.8, m * 0.85 + 1.4, m * 0.95 + 1.2); cam.lookAt(0, 0.4, 0);
      room.walls.forEach(w => { const n = w.userData.n; w.visible = n[0] * cam.position.x + n[2] * cam.position.z < 0.5; });
      ren.render(scene, cam);
      const url = ren.domElement.toDataURL('image/jpeg', 0.9);
      disposeGroup(room.g); ren.dispose(); ren.forceContextLoss();
      return url;
    }).catch(() => null);
  }

  SP.three = { show, hide, buildRoom, shot };
})();
