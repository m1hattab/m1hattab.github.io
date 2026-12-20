/* رسم الموديلات الأربعة مع السكرول — مؤمل الحطاب */
(function () {
/* أربع موديلات تنرسم وحدة بعد الثانية مع السكرول — مؤمل الحطاب
   لكل موديل: خطوط القلم تتكوّن خط بخط، وبعدها التلوين المائي على مرحلتين جزء بجزء،
   وبالنهاية الكاميرا تبعد وتبين المجموعة كاملة. السحب لفوق يرجّع بنفس الترتيب. */
(function () {
  'use strict';
  var root = document.querySelector('[data-dress-draw]');
  if (!root) return;
  var stage = root.querySelector('.dd-stage');
  var glc = root.querySelector('.dd-gl');
  var elFig = root.querySelector('.dd-fig b'), dots = root.querySelectorAll('.dd-fig span');
  var elNum = root.querySelector('.dd-num');
  var elName = root.querySelector('.dd-name');
  var segs = root.querySelectorAll('.dd-segs i');
  var BASE = 'draw/', META, NF = 4;

  var STEPS = [
    'خطوط التوزيع والنِّسب',
    'سكيتش أولي خفيف',
    'تثبيت الخطوط الخارجية',
    'الوجه والشعر والإيدين',
    'تفاصيل الفستان والطيّات',
    'تظليل الرصاص',
    'تنظيف خطوط التوزيع',
    'اللون الأول: طبقة خفيفة',
    'اللون الثاني: الألوان العميقة',
    'لمسات الذهب والبريق'
  ];
  var NS_ = STEPS.length;
  // حصة كل خطوة من رسم الموديل الواحد (مجموعها 1)
  var BUDGET = [0.03, 0.05, 0.05, 0.065, 0.06, 0.07, 0.03, 0.25, 0.32, 0.075];
  var FINAL = 0.04;                 // آخر جزء: الكاميرا تبعد وتبين الأربعة سوه
  var FB = (1 - FINAL) / NF;        // حصة كل موديل
  var DONE_AT = 0.996;
  var FOLLOW = 9, MAX_SPEED = 0.3;

  var cum = [0]; for (var d = 0; d < NS_; d++) cum.push(cum[d] + BUDGET[d]);
  function stepStart(f, s) { return f * FB + FB * cum[s - 1]; }
  function local(f, s, P) { return Math.max(0, Math.min(1, (P - stepStart(f, s)) / (FB * BUDGET[s - 1]))); }

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fallback() {
    root.classList.add('dd-fallback');
    stage.style.backgroundImage = 'url(' + BASE + 'final.jpg)';
  }
  function loadImg(src) {
    return new Promise(function (ok, no) {
      var i = new Image(); i.decoding = 'async';
      i.onload = function () { ok(i); }; i.onerror = no; i.src = BASE + src;
    });
  }
  function getJSON(u) { return fetch(BASE + u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
  var started = false;
  function boot() {
    if (started) return; started = true;
    Promise.all([loadImg('final.jpg'), loadImg('reveal.png'), loadImg('masks.png'), loadImg('sketch.jpg'), loadImg('labels.png'), getJSON('strokes.json'), getJSON('meta.json')])
      .then(function (A) { window.__DD_STROKES = A[5]; META = A[6]; NF = META.length; start(A); })
      .catch(function (e) { console.error(e); fallback(); });
  }
  // نحمّل الرسم بس من تقرب البنت من القسم، حتى الموقع يبقى سريع
  if ('IntersectionObserver' in window) {
    var lo = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { lo.disconnect(); boot(); } }, { rootMargin: '300% 0px' });
    lo.observe(root);
  } else boot();

  function start(A) {
    var data = window.__DD_STROKES, IW = data.w, IH = data.h;
    var gl = glc.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) { fallback(); return; }

    /* ================= الضربات ================= */
    var S = data.s, NS = S.length;
    var spines = new Array(NS), lens = new Float32Array(NS), kinds = new Uint8Array(NS), params = new Uint8Array(NS);
    var widths = new Float32Array(NS);
    var stageFirst = new Int32Array(64).fill(-1), stageCount = new Int32Array(64);
    function catmull(p, step) {
      var n = p.length / 2;
      if (n < 2) return p;
      var dense = [];
      for (var i = 0; i < n - 1; i++) {
        var i0 = Math.max(0, i - 1), i2 = i + 1, i3 = Math.min(n - 1, i + 2);
        var x0 = p[2 * i0], y0 = p[2 * i0 + 1], x1 = p[2 * i], y1 = p[2 * i + 1], x2 = p[2 * i2], y2 = p[2 * i2 + 1], x3 = p[2 * i3], y3 = p[2 * i3 + 1];
        var segL = Math.hypot(x2 - x1, y2 - y1), m = Math.max(1, Math.ceil(segL / step));
        for (var k = 0; k < m; k++) {
          var t = k / m, t2 = t * t, t3 = t2 * t;
          dense.push(0.5 * (2 * x1 + (-x0 + x2) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (-x0 + 3 * x1 - 3 * x2 + x3) * t3),
            0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (-y0 + 3 * y1 - 3 * y2 + y3) * t3));
        }
      }
      dense.push(p[2 * n - 2], p[2 * n - 1]);
      return dense;
    }


    var totalVerts = 0;
    for (var i = 0; i < NS; i++) {
      var r = S[i], st = r[0], code = r[1];
      kinds[i] = code >> 4; params[i] = code & 15; widths[i] = r[2] / 10;
      if (stageFirst[st] < 0) stageFirst[st] = i; stageCount[st]++;
      var pts = [], x = 0, y = 0;
      for (var j = 4; j < r.length; j += 2) { x += r[j]; y += r[j + 1]; pts.push(x / 2, y / 2); }
      var sp = kinds[i] === 3 ? pts : catmull(pts, kinds[i] === 0 ? 4 : 8);
      var L = 0;
      for (var q = 2; q < sp.length; q += 2) L += Math.hypot(sp[q] - sp[q - 2], sp[q + 1] - sp[q - 1]);
      spines[i] = new Float32Array(sp); lens[i] = kinds[i] === 3 ? widths[i] : Math.max(L, 0.5);
      totalVerts += sp.length + 2;
    }
    // رقم الخطوة بالبيانات = موديل×10 + خطوة
    function sIdx(f, s) { return f * 10 + s; }
    var guides = [];   // [بداية، نهاية) خطوط التوزيع لكل موديل: تنرسم لوحدها حتى تنمسح
    var figFirst = [];
    for (var f = 0; f < NF; f++) {
      var g0 = stageFirst[sIdx(f, 1)];
      guides.push(g0 < 0 ? [0, 0] : [g0, g0 + stageCount[sIdx(f, 1)]]);
      var ff = NS; for (var s0 = 1; s0 <= 6; s0++) if (stageFirst[sIdx(f, s0)] >= 0) { ff = Math.min(ff, stageFirst[sIdx(f, s0)]); }
      figFirst.push(ff);
    }
    var startP = new Float64Array(NS), endP = new Float64Array(NS);
    for (var f2 = 0; f2 < NF; f2++) for (var s1 = 1; s1 <= 6; s1++) {
      var k = sIdx(f2, s1);
      if (stageFirst[k] < 0) continue;
      var a0 = stageFirst[k], n0 = stageCount[k], wsum = 0, ww = new Float64Array(n0);
      for (var k2 = 0; k2 < n0; k2++) { ww[k2] = Math.sqrt(lens[a0 + k2]) + 2; wsum += ww[k2]; }
      var acc = stepStart(f2, s1), share = FB * BUDGET[s1 - 1];
      for (var k3 = 0; k3 < n0; k3++) { startP[a0 + k3] = acc; acc += share * ww[k3] / wsum; endP[a0 + k3] = acc; }
    }

    /* ================= الهندسة ================= */
    var FL = 7;
    var ab = new ArrayBuffer(totalVerts * FL * 4), buf = new Float32Array(ab), bytes = new Uint8Array(ab);
    var vStart = new Int32Array(NS + 1);
    var o = 0, vc = 0;
    function V(x, y, s, hw, t, L, kind, param, op, seed) {
      buf[o++] = x; buf[o++] = y; buf[o++] = s; buf[o++] = hw; buf[o++] = t; buf[o++] = L;
      var b4 = o * 4; bytes[b4] = kind; bytes[b4 + 1] = param; bytes[b4 + 2] = Math.min(255, Math.round(op * 255)); bytes[b4 + 3] = Math.round(seed * 5); o++; vc++;
    }
    for (var i2 = 0; i2 < NS; i2++) {
      vStart[i2] = vc;
      var sp2 = spines[i2], n = sp2.length / 2, kind = kinds[i2], W0 = widths[i2], op = S[i2][3] / 100;
      var seed = (i2 * 0.6180339) % 1 * 50, L2 = lens[i2], dd = 0;
      if (kind === 3) {
        var cx = (sp2[0] + sp2[2]) / 2, cy = (sp2[1] + sp2[3]) / 2, rr = W0 / 2 + 1.5;
        V(cx - rr, cy - rr, -rr, W0 / 2, 0, L2, kind, params[i2], op, seed);
        V(cx - rr, cy - rr, -rr, W0 / 2, 0, L2, kind, params[i2], op, seed);
        V(cx - rr, cy + rr, rr, W0 / 2, 0, L2, kind, params[i2], op, seed);
        V(cx + rr, cy - rr, -rr, W0 / 2, 1, L2, kind, params[i2], op, seed);
        V(cx + rr, cy + rr, rr, W0 / 2, 1, L2, kind, params[i2], op, seed);
        V(cx + rr, cy + rr, rr, W0 / 2, 1, L2, kind, params[i2], op, seed);
        continue;
      }
      for (var j2 = 0; j2 < n; j2++) {
        var xa = sp2[2 * Math.max(0, j2 - 1)], ya = sp2[2 * Math.max(0, j2 - 1) + 1];
        var xb = sp2[2 * Math.min(n - 1, j2 + 1)], yb = sp2[2 * Math.min(n - 1, j2 + 1) + 1];
        var tx = xb - xa, ty = yb - ya, tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if (j2 > 0) dd += Math.hypot(sp2[2 * j2] - sp2[2 * j2 - 2], sp2[2 * j2 + 1] - sp2[2 * j2 - 1]);
        var t = L2 > 0 ? dd / L2 : 0, hw;
        if (kind === 0) hw = W0 / 2 * (0.55 + 0.45 * Math.sin(Math.PI * t));
        else {
          var rise = Math.min(1, t / 0.22); rise = rise * rise * (3 - 2 * rise);
          var fall = 1 - 0.6 * Math.max(0, Math.min(1, (t - 0.6) / 0.4));
          hw = W0 / 2 * (0.25 + 0.75 * rise) * fall;
        }
        hw = Math.max(hw, 0.35);
        var ext = kind === 0 ? hw + 1.1 : hw * 1.15 + 1.6;
        var nx = -ty, ny = tx, px = sp2[2 * j2], py = sp2[2 * j2 + 1];
        if (j2 === 0) { px -= tx * (kind === 0 ? 0.8 : 1.5); py -= ty * (kind === 0 ? 0.8 : 1.5); }
        if (j2 === n - 1) { px += tx * (kind === 0 ? 0.8 : 1.5); py += ty * (kind === 0 ? 0.8 : 1.5); }
        if (j2 === 0) V(px + nx * ext, py + ny * ext, ext, hw, t, L2, kind, params[i2], op, seed);
        V(px + nx * ext, py + ny * ext, ext, hw, t, L2, kind, params[i2], op, seed);
        V(px - nx * ext, py - ny * ext, -ext, hw, t, L2, kind, params[i2], op, seed);
        if (j2 === n - 1) V(px - nx * ext, py - ny * ext, -ext, hw, t, L2, kind, params[i2], op, seed);
      }
    }
    vStart[NS] = vc;


    /* ================= WebGL ================= */
    var HP = 'precision highp float;';
    var fhp = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    var FP = (fhp && fhp.precision > 0) ? HP : 'precision mediump float;';

    var strokeVS = HP + [
      'attribute vec2 aPos,aSp,aTl;attribute vec4 aInfo;',
      'uniform vec2 uSize;uniform vec4 uView;',
      'varying vec2 vPos,vSp,vTl;varying vec4 vInfo;',
      'void main(){vPos=aPos;vSp=aSp;vTl=aTl;vInfo=vec4(aInfo.xy,aInfo.z/255.,aInfo.w/5.);',
      ' vec2 q=(aPos/uSize-uView.xy)/uView.zw;',
      ' gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);}'
    ].join('\n');
    var strokeFS = FP + [
      'uniform sampler2D uSketch,uNoise;uniform vec2 uSize,uEr;uniform float uFrac,uErase;',
      'varying vec2 vPos,vSp,vTl;varying vec4 vInfo;',
      'float N(vec2 p){return texture2D(uNoise,p).r;}',
      'float N2(vec2 p){return texture2D(uNoise,p).g;}',
      'void main(){',
      ' float param=vInfo.y,op=vInfo.z,seed=vInfo.w,t=vTl.x,len=vTl.y;',
      ' if(t>uFrac)discard;',
      ' vec2 uv=vPos/uSize;',
      ' float d=abs(vSp.x)/vSp.y;',
      ' vec2 sv=vec2(seed*.37,seed*.71);',
      ' float core=1.-smoothstep(.3,1.,d);',
      ' float gr=N(vPos/2.3+sv)*.6+N2(vPos/11.)*.4;',
      ' float a=1.3*op*core*(.5+.75*gr);',
      ' float sk=1.-texture2D(uSketch,uv).r;',
      ' if(param>1.5){a=.45*op*(1.-smoothstep(.5,1.,d))*pow(clamp(sk*1.3-.05,0.,1.),1.2)*(.7+.5*gr);}',
      ' vec3 c=vec3(.25,.21,.23);',
      ' if(uErase>-.5){float e=uErase*1.2-.1;a*=smoothstep(e-.04,e,(uv.y-uEr.x)/(uEr.y-uEr.x)+(N(vPos/37.)-.5)*.07);}',
      ' a=clamp(a,0.,1.)*clamp(((uFrac-t)*len+1.)/3.,0.,1.);',
      ' gl_FragColor=vec4(c*a,a);',
      '}'
    ].join('\n');
    var quadVS = HP + 'attribute vec2 aQ;varying vec2 vUv;void main(){vUv=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}';
    var screenFS = FP + [
      'uniform sampler2D uFbo,uNoise,uMask,uFinal,uRev,uLab;uniform vec3 uPaper;uniform vec2 uSize;uniform vec4 uView,uP1,uP2,uSp;uniform float uClock;',
      'varying vec2 vUv;',
      'float N(vec2 p){return texture2D(uNoise,p).r;}',
      'float N2(vec2 p){return texture2D(uNoise,p).g;}',
      'float rev(float t,float p,vec2 px,float k){',
      ' float nz=(N(px/7.+k)-.5)*.018+(N2(px/2.1+k)-.5)*.008;',
      ' float W=.009;float f=-.03+p*(1.06+W);',
      ' return 1.-smoothstep(f-W,f,t+nz);}',
      'void main(){',
      ' vec2 sv=vec2(vUv.x,1.-vUv.y);vec2 iuv=uView.xy+sv*uView.zw;vec2 px=iuv*uSize;',
      ' float g=N(px/1.6)*.45+N(px/6.)*.35+N2(px/40.)*.2;',
      ' float e=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));float ef=smoothstep(0.,.05,e);',
      ' vec3 paper=uPaper*(1.-.06*(g-.42)*ef);',
      ' vec4 f=texture2D(uFbo,vec2(iuv.x,1.-iuv.y));',
      ' vec3 c=paper*(1.-f.a)+f.rgb*(1.-.05*(g-.5));',
      ' vec3 rv=texture2D(uRev,iuv).rgb;float reg=rv.b;',
      ' float lb=floor(texture2D(uLab,iuv).r*255./60.+.5);',
      ' vec4 oh=vec4(step(abs(lb-1.),.1),step(abs(lb-2.),.1),step(abs(lb-3.),.1),step(abs(lb-4.),.1));',
      ' float p1=dot(uP1,oh),p2=dot(uP2,oh),spk=dot(uSp,oh);',
      ' if(reg>.003&&p1>0.){',
      '  vec3 fin=texture2D(uFinal,iuv).rgb;',
      '  float r1=rev(rv.r,p1,px,.0),r2=rev(rv.g,p2,px,.37);',
      '  float e1=r1*(1.-r1)*4.,e2=r2*(1.-r2)*4.;',
      '  float fl=dot(fin,vec3(.3,.59,.11));vec3 light=vec3(1.)-(vec3(1.)-fin)*(mix(.38,.8,smoothstep(.62,.9,fl))+.08*N(px/23.));',
      '  vec3 col=mix(vec3(1.),light,r1)*(1.-.07*e1);',
      '  col=mix(col,fin,r2)*(1.-.09*e2*(1.-fin.g));',
      '  c=mix(c,paper,reg*min(1.,r1*.5+r2*.45));',
      '  c*=mix(vec3(1.),col,reg);',
      ' }',
      ' if(spk>0.){',
      '  float gm=texture2D(uMask,iuv).g;',
      '  float gd=gm*smoothstep(.06,.18,c.g-c.b)*smoothstep(.55,.7,c.r);',
      '  float tw=N(px/2.5+vec2(uClock*1.3,-uClock*.9));tw=pow(tw,7.)*6.;',
      '  float sx=(px.y/uSize.y+px.x/uSize.x*.35)-mod(uClock*.2,1.8)+.2;float sw=exp(-sx*sx*70.);',
      '  c+=vec3(1.,.86,.55)*gd*spk*(.35*tw+.45*sw);',
      ' }',
      ' gl_FragColor=vec4(c,1.);',
      '}'
    ].join('\n');
    var copyFS = FP + 'uniform sampler2D uT;varying vec2 vUv;void main(){gl_FragColor=texture2D(uT,vUv);}';

    function shader(type, src) {
      var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    function program(vs, fs) {
      var p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < nU; i++) { var inf = gl.getActiveUniform(p, i), nm = inf.name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
      p.u = u; return p;
    }

    var pStroke, pScreen, pCopy;
    try { pStroke = program(strokeVS, strokeFS); pScreen = program(quadVS, screenFS); pCopy = program(quadVS, copyFS); }
    catch (err) { console.error(err); fallback(); return; }

    var vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, ab, gl.STATIC_DRAW);
    buf = null; bytes = null; ab = null;
    var qbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var locS = {
      aPos: gl.getAttribLocation(pStroke, 'aPos'), aSp: gl.getAttribLocation(pStroke, 'aSp'),
      aTl: gl.getAttribLocation(pStroke, 'aTl'), aInfo: gl.getAttribLocation(pStroke, 'aInfo')
    };
    var locQ = gl.getAttribLocation(pScreen, 'aQ'), locQc = gl.getAttribLocation(pCopy, 'aQ');

    function texImg(unit, img, repeat, nearest) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      var wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, flt = nearest ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, flt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, flt);
      if (img.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      return t;
    }
    // ضوضاء ناعمة تتكرر (بدال دالة sin اللي تطلع مربعات على الآيفون)
    var NZ = 256, nd = new Uint8Array(NZ * NZ * 4);
    (function () {
      var a = new Float32Array(NZ * NZ), b = new Float32Array(NZ * NZ), rs = 12345;
      function rnd() { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; }
      for (var i = 0; i < NZ * NZ; i++) { a[i] = rnd(); b[i] = rnd(); }
      function blur(src) {
        var out = new Float32Array(NZ * NZ);
        for (var y = 0; y < NZ; y++) for (var x = 0; x < NZ; x++) {
          var s = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) s += src[((y + dy + NZ) % NZ) * NZ + ((x + dx + NZ) % NZ)] * (dx || dy ? (dx && dy ? 1 : 2) : 4);
          out[y * NZ + x] = s / 16;
        }
        return out;
      }
      var a2 = blur(a), b2 = blur(blur(b));
      function norm(v) { var mn = 1, mx = 0; for (var i = 0; i < v.length; i++) { if (v[i] < mn) mn = v[i]; if (v[i] > mx) mx = v[i]; } return function (x) { return (x - mn) / (mx - mn); }; }
      var na = norm(a2), nb = norm(b2);
      for (var k = 0; k < NZ * NZ; k++) { nd[4 * k] = na(a2[k]) * 255; nd[4 * k + 1] = nb(b2[k]) * 255; nd[4 * k + 2] = a[k] * 255; nd[4 * k + 3] = 255; }
    })();

    // 0 الرسمة النهائية، 1 ترتيب التلوين، 2 الأقنعة، 3 السكيتش، 4 الضوضاء، 8 أرقام الموديلات
    texImg(0, A[0]); texImg(1, A[1]); texImg(2, A[2]); texImg(3, A[3]); texImg(4, { data: nd, w: NZ, h: NZ }, true);
    texImg(8, A[4], false, true);

    gl.useProgram(pStroke);
    gl.uniform1i(pStroke.u.uSketch, 3); gl.uniform1i(pStroke.u.uNoise, 4);
    gl.uniform2f(pStroke.u.uSize, IW, IH); gl.uniform1f(pStroke.u.uErase, -1);
    var paperHex = (getComputedStyle(root).getPropertyValue('--dd-paper').trim() || '#fbf5ec').replace('#', '');
    gl.useProgram(pScreen);
    gl.uniform1i(pScreen.u.uFbo, 5); gl.uniform1i(pScreen.u.uNoise, 4); gl.uniform1i(pScreen.u.uMask, 2);
    gl.uniform1i(pScreen.u.uFinal, 0); gl.uniform1i(pScreen.u.uRev, 1); gl.uniform1i(pScreen.u.uLab, 8);
    gl.uniform3f(pScreen.u.uPaper, parseInt(paperHex.substr(0, 2), 16) / 255, parseInt(paperHex.substr(2, 2), 16) / 255, parseInt(paperHex.substr(4, 2), 16) / 255);
    gl.uniform2f(pScreen.u.uSize, IW, IH);
    gl.useProgram(pCopy); gl.uniform1i(pCopy.u.uT, 6);

    /* ---- الكاميرا: تقرّب على الموديل اللي ديترسم، وبالنهاية تبعد على الأربعة ---- */
    var ZS = 0.72;
    var cams = META.map(function (m) {
      var cy = (m.y0 + m.y1) / 2 / IH, cx = (m.x0 + m.x1) / 2 / IW;
      return [Math.max(0, Math.min(1 - ZS, cx - ZS / 2)), Math.max(0, Math.min(1 - ZS, cy - ZS / 2)), ZS];
    });
    function sm(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
    function mixC(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    function camAt(P) {
      var endF = NF * FB;
      if (P >= endF) return mixC(cams[NF - 1], [0, 0, 1], sm((P - endF) / FINAL));
      var f = Math.min(NF - 1, Math.floor(P / FB)), lp = (P - f * FB) / FB;
      if (f > 0 && lp < 0.06) return mixC(cams[f - 1], cams[f], sm(lp / 0.06));
      return cams[f];
    }

    /* ---- طبقة الرسم (بكامل الصورة) + نقاط حفظ عند بداية كل موديل ---- */
    function makeTarget(w, h) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex: t, fb: f, n: 0 };
    }
    var main = null, cks = [], fw = 0, fh = 0;

    function bindStroke() {
      gl.useProgram(pStroke); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      var B = FL * 4;
      gl.enableVertexAttribArray(locS.aPos); gl.vertexAttribPointer(locS.aPos, 2, gl.FLOAT, false, B, 0);
      gl.enableVertexAttribArray(locS.aSp); gl.vertexAttribPointer(locS.aSp, 2, gl.FLOAT, false, B, 8);
      gl.enableVertexAttribArray(locS.aTl); gl.vertexAttribPointer(locS.aTl, 2, gl.FLOAT, false, B, 16);
      gl.enableVertexAttribArray(locS.aInfo); gl.vertexAttribPointer(locS.aInfo, 4, gl.UNSIGNED_BYTE, false, B, 24);
    }
    function unbindStroke() {
      gl.disableVertexAttribArray(locS.aPos); gl.disableVertexAttribArray(locS.aSp); gl.disableVertexAttribArray(locS.aTl); gl.disableVertexAttribArray(locS.aInfo);
    }
    function drawStrokes(a, b, frac) {
      if (b <= a) return;
      gl.uniform1f(pStroke.u.uFrac, frac);
      gl.drawArrays(gl.TRIANGLE_STRIP, vStart[a], vStart[b] - vStart[a]);
    }
    function drawMain(a, b) {          // كل شي ما عدا خطوط التوزيع
      var cur = a;
      for (var i = 0; i < guides.length && cur < b; i++) {
        var g = guides[i];
        if (g[1] <= cur || g[0] >= g[1]) continue;
        if (g[0] >= b) break;
        drawStrokes(cur, Math.min(g[0], b), 2);
        cur = Math.max(cur, g[1]);
      }
      if (cur < b) drawStrokes(cur, b, 2);
    }
    function copyInto(dst, src) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, fw, fh);
      gl.disable(gl.BLEND); gl.useProgram(pCopy);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(locQc); gl.vertexAttribPointer(locQc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(locQc);
      dst.n = src.n;
    }
    function bindMainDraw() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.viewport(0, 0, fw, fh);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      bindStroke(); gl.uniform1f(pStroke.u.uErase, -1); gl.uniform4f(pStroke.u.uView, 0, 0, 1, 1);
    }
    function advanceTo(n) {
      if (n === main.n) return;
      if (n < main.n) {
        var best = null;
        for (var i = 0; i < cks.length; i++) if (cks[i].valid && cks[i].n <= n && (!best || cks[i].n > best.n)) best = cks[i];
        if (best) copyInto(main, best);
        else { gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); main.n = 0; }
      }
      bindMainDraw();
      var from = main.n;
      for (var c = 0; c < cks.length; c++) {
        var ck = cks[c];
        if (!ck.valid && ck.at > from && ck.at <= n) {
          drawMain(from, ck.at); main.n = from = ck.at;
          unbindStroke(); copyInto(ck, main); ck.valid = true;
          bindMainDraw();
        }
      }
      drawMain(from, n); main.n = n;
      unbindStroke();
    }

    var dirty = true;
    var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    function resize() {
      var r = stage.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      var scale = Math.min(1, 2048 / h); w = Math.round(w * scale); h = Math.round(h * scale);
      glc.width = w; glc.height = h;
      // الطبقة تغطي الصورة كاملة بدقة أعلى، حتى من تقرّب الكاميرا يبقى الخط حاد
      var th = Math.min(Math.round(h / ZS), 2600, maxTex), tw = Math.round(th * IW / IH);
      if (tw !== fw || th !== fh) {
        fw = tw; fh = th;
        [main].concat(cks).forEach(function (t) { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } });
        main = makeTarget(fw, fh);
        cks = figFirst.slice(1).map(function (at) { var t = makeTarget(fw, fh); t.at = at; t.valid = false; return t; });
      }
      dirty = true;
    }

    /* ================= السكرول والرسم ================= */
    var target = 0, shown = 0, curI = 0, curF = 0, clock = 0, visible = true;
    function readScroll() {
      var r = root.getBoundingClientRect();
      var span = r.height - window.innerHeight;
      var f = span > 0 ? -r.top / span : 1;
      target = Math.max(0, Math.min(1, f / DONE_AT));
      visible = !(r.bottom < 0 || r.top > window.innerHeight);
      document.body.classList.toggle('dd-on', r.top < window.innerHeight * .5 && r.bottom > window.innerHeight * .5);
      if (!visible) shown = target;
    }
    function locate(x) {
      if (NS === 0 || x < startP[0]) return [0, 0];
      var lo = 0, hi = NS - 1;
      while (lo < hi) { var m = (lo + hi + 1) >> 1; if (startP[m] <= x) lo = m; else hi = m - 1; }
      if (x >= endP[lo]) return [lo + 1, 0];
      var span = endP[lo] - startP[lo];
      return [lo, span > 0 ? (x - startP[lo]) / span : 1];
    }
    var lastKey = '';
    function updateUI(P) {
      var endF = NF * FB, f, s;
      if (P >= endF) { f = NF - 1; s = NS_ + 1; }
      else { f = Math.min(NF - 1, Math.floor(P / FB)); s = 1; for (var q = NS_; q >= 1; q--) if (P >= stepStart(f, q) - 1e-9) { s = q; break; } }
      var key = f + ':' + s;
      if (key !== lastKey) {
        lastKey = key;
        elFig.textContent = s > NS_ ? 'الموديلات الأربعة' : 'الموديل ' + (f + 1) + ' من ' + NF + ' · ' + META[f].name;
        for (var d = 0; d < dots.length; d++) dots[d].classList.toggle('on', d <= f);
        if (s > NS_) { elNum.textContent = 'المجموعة كاملة'; elName.textContent = 'أربع موديلات بخطوة بخطوة ✦'; }
        else {
          var left = NS_ - s;
          elNum.textContent = 'الخطوة ' + s + ' من ' + NS_ + (left === 0 ? ' · آخر خطوة' : left <= 3 ? ' · باقي ' + (left === 1 ? 'خطوة وحدة' : left === 2 ? 'خطوتين' : '3 خطوات') : '');
          elName.textContent = STEPS[s - 1];
        }
      }
      for (var i = 0; i < segs.length; i++) segs[i].style.transform = 'scaleX(' + (s > NS_ ? 1 : local(f, i + 1, P)).toFixed(3) + ')';
      root.classList.toggle('dd-show-msg', s >= 8 && s <= NS_);
      root.classList.toggle('dd-finished', P >= 0.9999);
    }

    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
      var dlt = target - shown;
      if (reduce) { if (dlt !== 0) { shown = target; dirty = true; } }
      else if (Math.abs(dlt) > 1e-6) {
        var cap = (target >= 1 ? 1.2 : MAX_SPEED) * dt;
        var step = dlt * Math.min(1, FOLLOW * dt);
        if (Math.abs(dlt) < 0.00002) step = dlt;
        shown += Math.max(-cap, Math.min(cap, step));
        dirty = true;
      }
      var sp4 = [0, 0, 0, 0], p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], anySpark = false;
      for (var f = 0; f < NF; f++) {
        p1[f] = local(f, 8, shown); p2[f] = local(f, 9, shown); sp4[f] = Math.min(1, local(f, 10, shown) * 1.6);
        if (sp4[f] > 0) anySpark = true;
      }
      // القسم مو ظاهر: ما نرسم شي حتى ما يسخن الموبايل ويخلص الشحن
      if (!visible && !dirty) { requestAnimationFrame(frame); return; }
      if (dirty || anySpark) {
        var loc = locate(shown); curI = loc[0]; curF = loc[1];
        if (dirty) advanceTo(curI);
        var cam = camAt(shown);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, glc.width, glc.height);
        gl.disable(gl.BLEND); gl.useProgram(pScreen);
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, main.tex);
        gl.uniform4f(pScreen.u.uView, cam[0], cam[1], cam[2], cam[2]);
        gl.uniform4f(pScreen.u.uP1, p1[0], p1[1], p1[2], p1[3]);
        gl.uniform4f(pScreen.u.uP2, p2[0], p2[1], p2[2], p2[3]);
        gl.uniform4f(pScreen.u.uSp, sp4[0], sp4[1], sp4[2], sp4[3]);
        gl.uniform1f(pScreen.u.uClock, clock);
        gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(locQ); gl.vertexAttribPointer(locQ, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disableVertexAttribArray(locQ);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        bindStroke(); gl.uniform4f(pStroke.u.uView, cam[0], cam[1], cam[2], cam[2]);
        // خطوط التوزيع لكل موديل: تنرسم بطبقة لوحدها وتنمسح بخطوة التنظيف
        for (var g = 0; g < NF; g++) {
          var er = local(g, 7, shown), gg = guides[g];
          if (er >= 1 || gg[1] <= gg[0] || curI <= gg[0]) continue;
          gl.uniform1f(pStroke.u.uErase, er > 0 ? er : -1); gl.uniform2f(pStroke.u.uEr, (META[g].y0 - 20) / IH, (META[g].y1 + 20) / IH);
          drawStrokes(gg[0], Math.min(curI, gg[1]), 2);
        }
        gl.uniform1f(pStroke.u.uErase, -1);
        if (curI < NS && curF > 0) drawStrokes(curI, curI + 1, curF);
        unbindStroke();
        if (dirty) updateUI(shown);
        dirty = false;
      }
      requestAnimationFrame(frame);
    }

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', function () { resize(); readScroll(); });
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fallback(); });
    resize(); readScroll();
    shown = target;
    root.classList.add('dd-ready');
    
    requestAnimationFrame(frame);
  }
})();
})();
