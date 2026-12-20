/* رسم الفستان مع السكرول — مؤمل الحطاب
   كل سحب للشاشة يرسم جزءاً صغيراً: خطوط القلم ← الظلال ← الألوان المائية ← لمسات الذهب.
   الرسم يتبع السكرول لكن بسرعة محدودة، فيبقى بطيئاً ودقيقاً ويكمل بعد ما تتوقف الإصبع. */
(function () {
  var root = document.querySelector('[data-dress-draw]');
  if (!root) return;
  var base = root.getAttribute('data-dress-draw') || '';
  var stage = root.querySelector('.dd-stage');
  var glc = root.querySelector('.dd-gl');
  var penc = root.querySelector('.dd-pen');
  var bar = root.querySelector('.dd-bar i');
  var steps = root.querySelectorAll('.dd-steps li');
  var IMG_W = 756, IMG_H = 1265;

  // سرعة الرسم القصوى (جزء من الرسم الكامل في الثانية) — قللها ليصير أبطأ
  var MAX_SPEED = 0.11;
  var EASE = 2.6;

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function load(src) {
    return new Promise(function (ok, no) {
      var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = base + src;
    });
  }

  Promise.all([load('color.jpg'), load('sketch.jpg'), load('time.png'),
    fetch(base + 'lines.json').then(function (r) { return r.json(); })])
    .then(start).catch(function (e) {
      console.error(e); root.classList.add('dd-fallback');
    });

  function start(a) {
    var imgColor = a[0], imgSketch = a[1], imgTime = a[2], lines = a[3];
    var gl = glc.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) { root.classList.add('dd-fallback'); return; }
    root.classList.add('dd-ready');

    /* ---------- مسارات القلم ---------- */
    var strokes = [], total = 0;
    lines.main.concat(lines.detail).forEach(function (f) {
      var p = [], cum = [0], L = 0;
      for (var i = 0; i < f.length; i += 2) p.push(f[i], f[i + 1]);
      for (var j = 2; j < p.length; j += 2) { L += Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]); cum.push(L); }
      strokes.push({ p: p, cum: cum, len: L, start: total });
      total += L;
    });

    // قناع القلم بنصف الدقة — يكشف طبقة الرسم بالقلم الحقيقية تحت المسار
    var MS = 0.5;
    var mask = document.createElement('canvas');
    mask.width = Math.round(IMG_W * MS); mask.height = Math.round(IMG_H * MS);
    var mctx = mask.getContext('2d');
    mctx.setTransform(MS, 0, 0, MS, 0, 0);
    mctx.lineCap = 'round'; mctx.lineJoin = 'round';
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 7;
    function clearMask() { mctx.save(); mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.fillStyle = '#000'; mctx.fillRect(0, 0, mask.width, mask.height); mctx.restore(); }
    clearMask();

    function findStroke(L) { // بحث ثنائي
      var lo = 0, hi = strokes.length - 1;
      while (lo < hi) { var m = (lo + hi + 1) >> 1; if (strokes[m].start <= L) lo = m; else hi = m - 1; }
      return lo;
    }
    function pointAt(s, l) {
      var c = s.cum, k = 1;
      while (k < c.length - 1 && c[k] < l) k++;
      var t = c[k] === c[k - 1] ? 0 : (l - c[k - 1]) / (c[k] - c[k - 1]);
      t = Math.max(0, Math.min(1, t));
      var p = s.p;
      return [p[2 * k - 2] + (p[2 * k] - p[2 * k - 2]) * t, p[2 * k - 1] + (p[2 * k + 1] - p[2 * k - 1]) * t, k];
    }
    function drawRange(a, b) {
      if (b <= a) return;
      var i = findStroke(a);
      for (; i < strokes.length && strokes[i].start < b; i++) {
        var s = strokes[i];
        var la = Math.max(0, a - s.start), lb = Math.min(s.len, b - s.start);
        if (lb <= la) continue;
        var pa = pointAt(s, la), pb = pointAt(s, lb);
        mctx.beginPath(); mctx.moveTo(pa[0], pa[1]);
        for (var k = pa[2]; k < pb[2]; k++) mctx.lineTo(s.p[2 * k], s.p[2 * k + 1]);
        mctx.lineTo(pb[0], pb[1]);
        mctx.stroke();
      }
    }
    function penPos(L) {
      if (L <= 0 || L >= total) return null;
      var s = strokes[findStroke(L)];
      var p = pointAt(s, Math.min(s.len, L - s.start));
      return p;
    }

    /* ---------- WebGL ---------- */
    var vs = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
    var fs = [
      'precision mediump float;varying vec2 v;',
      'uniform sampler2D uC,uS,uT,uP;',
      'uniform float uFill,uWash,uPaint,uGold,uLine,uClock;uniform vec3 uPaper;',
      'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
      'float rv(float t,float p,float w){return clamp((p*(1.+w)-t)/w,0.,1.);}',
      'void main(){',
      ' vec3 col=texture2D(uC,v).rgb;',
      ' float sk=1.-texture2D(uS,v).r;',
      ' float t=texture2D(uT,v).r+(h(v*997.)-.5)/200.;',
      ' float pen=smoothstep(.05,.6,texture2D(uP,v).r);',
      ' float g=n(v*vec2(300.,500.))*.6+n(v*vec2(60.,100.))*.4;',
      // طبقة القلم: خطوط القلم + تظليل خفيف يملأ تدريجياً
      ' float la=max(pen,rv(t,uFill,.14));',
      ' float ink=sk*la*uLine;',
      // الألوان المائية: غسلة فاتحة ثم اللون الكامل بحافة مبللة أغمق
      ' float tw=t+(n(v*vec2(28.,46.))-.5)*.05;',
      ' float wa=rv(tw,uWash,.12);',
      ' float pa=rv(tw,uPaint,.07);',
      ' float edge=pa*(1.-pa)*4.;',
      ' vec3 washC=mix(vec3(1.),col,.36);',
      ' vec3 lay=mix(vec3(1.),washC,wa);',
      ' lay=mix(lay,mix(col,col*col,.35*edge),pa);',
      ' float dens=1.-dot(lay,vec3(.333));',
      ' lay*=1.-dens*(g-.5)*.18;',
      ' vec3 c=uPaper*lay;',
      ' c=mix(c,c*vec3(.22,.16,.17),clamp(ink*.95,0.,1.));',
      // لمسات الذهب
      ' float gd=smoothstep(.08,.2,col.g-col.b)*smoothstep(.3,.45,col.r-col.b)*smoothstep(.58,.75,col.g/max(col.r,.01));',
      ' float sx=(v.y+v.x*.35-mod(uClock*.22,1.9)+.3)*9.;float sweep=exp(-sx*sx);',
      ' float tw2=.55+.45*sin(uClock*2.4+v.y*60.+v.x*35.);',
      ' c+=vec3(1.,.82,.45)*gd*uGold*pa*(.12*tw2+.55*sweep);',
      ' gl_FragColor=vec4(c,1.);',
      '}'].join('\n');

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s);
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog); gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var al = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    var U = {};
    ['uC', 'uS', 'uT', 'uP', 'uFill', 'uWash', 'uPaint', 'uGold', 'uLine', 'uClock', 'uPaper'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });

    function tex(unit, src) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      return t;
    }
    tex(0, imgColor); tex(1, imgSketch); tex(2, imgTime);
    var penTex = tex(3, mask);
    gl.uniform1i(U.uC, 0); gl.uniform1i(U.uS, 1); gl.uniform1i(U.uT, 2); gl.uniform1i(U.uP, 3);
    var paper = getComputedStyle(root).getPropertyValue('--dd-paper').trim() || '#fbf5ec';
    var pc = paper.replace('#', ''); if (pc.length === 3) pc = pc.replace(/./g, '$&$&');
    gl.uniform3f(U.uPaper, parseInt(pc.substr(0, 2), 16) / 255, parseInt(pc.substr(2, 2), 16) / 255, parseInt(pc.substr(4, 2), 16) / 255);

    var pctx = penc.getContext('2d');
    var cssW = 0, cssH = 0, dpr = 1;
    function resize() {
      var r = stage.getBoundingClientRect();
      cssW = r.width; cssH = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      glc.width = penc.width = Math.round(cssW * dpr);
      glc.height = penc.height = Math.round(cssH * dpr);
      gl.viewport(0, 0, glc.width, glc.height);
      dirty = true;
    }

    /* ---------- السكرول ---------- */
    var target = 0, shown = 0, drawn = 0, dirty = true, maskDirty = false;
    function readScroll() {
      var r = root.getBoundingClientRect();
      var span = r.height - window.innerHeight;
      target = span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 1;
    }
    var cl = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    var stepAt = [0, 0.14, 0.38, 0.86];

    var last = performance.now(), clock = 0;
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
      var d = target - shown;
      if (reduce) { if (shown !== target) { shown = target; dirty = true; } }
      else if (Math.abs(d) > 1e-4) {
        var s = d * Math.min(1, EASE * dt);
        var cap = MAX_SPEED * dt;
        shown += Math.max(-cap, Math.min(cap, s));
        dirty = true;
      }
      var P = shown;
      var penP = cl(P / 0.42);
      var L = penP * total;
      if (L < drawn - 0.5) { clearMask(); drawRange(0, L); maskDirty = true; }
      else if (L > drawn + 0.5) { drawRange(drawn, L); maskDirty = true; }
      if (maskDirty) { drawn = L; }

      var gold = cl((P - 0.88) / 0.12);
      if (dirty || maskDirty || gold > 0) {
        if (maskDirty) {
          gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, penTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mask);
          maskDirty = false;
        }
        gl.uniform1f(U.uFill, cl((P - 0.12) / 0.38));
        gl.uniform1f(U.uWash, cl((P - 0.34) / 0.32));
        gl.uniform1f(U.uPaint, cl((P - 0.5) / 0.42));
        gl.uniform1f(U.uGold, gold);
        gl.uniform1f(U.uLine, 1 - 0.5 * cl((P - 0.6) / 0.35));
        gl.uniform1f(U.uClock, clock);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // رأس القلم
        pctx.clearRect(0, 0, penc.width, penc.height);
        var pp = penPos(L);
        if (pp && penP < 1) {
          var x = pp[0] / IMG_W * penc.width, y = pp[1] / IMG_H * penc.height;
          var r = 2.2 * dpr;
          var gr = pctx.createRadialGradient(x, y, 0, x, y, r * 7);
          gr.addColorStop(0, 'rgba(233,207,166,.75)'); gr.addColorStop(1, 'rgba(233,207,166,0)');
          pctx.fillStyle = gr; pctx.beginPath(); pctx.arc(x, y, r * 7, 0, 7); pctx.fill();
          pctx.fillStyle = '#3b2527'; pctx.beginPath(); pctx.arc(x, y, r, 0, 7); pctx.fill();
        }
        bar.style.transform = 'scaleX(' + P.toFixed(4) + ')';
        for (var i = 0; i < steps.length; i++) {
          var on = P >= stepAt[i] && (i === steps.length - 1 || P < stepAt[i + 1]);
          steps[i].classList.toggle('on', on);
          steps[i].classList.toggle('done', P >= (stepAt[i + 1] || 2));
        }
        root.classList.toggle('dd-finished', P > 0.995);
        dirty = false;
      }
      requestAnimationFrame(frame);
    }

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', function () { resize(); readScroll(); });
    resize(); readScroll();
    if (reduce) shown = target;
    requestAnimationFrame(frame);
  }
})();
