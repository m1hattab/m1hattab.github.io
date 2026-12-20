/* رسم الموديل ضربة بضربة مع السكرول — مؤمل الحطاب
   كل خط قلم وكل ضربة فرشاة عنصر مستقل يترسم بالترتيب اللي يرسم بيه الفنان.
   السحب لتحت يرسم، والسحب لفوق يمسح بالعكس بنفس الترتيب. */
(function () {
  'use strict';
  var root = document.querySelector('[data-dress-draw]');
  if (!root) return;
  var base = root.getAttribute('data-dress-draw') || '';
  var stage = root.querySelector('.dd-stage');
  var glc = root.querySelector('.dd-gl');
  var toolc = root.querySelector('.dd-tool');
  var elNum = root.querySelector('.dd-num');
  var elName = root.querySelector('.dd-name');
  var segs = root.querySelectorAll('.dd-segs i');

  var STEPS = [
    'خطوط التوزيع والنِّسب',
    'سكيتش أولي خفيف',
    'تثبيت الخطوط الخارجية',
    'الوجه والشعر والإيدين',
    'تفاصيل الفستان والطيّات',
    'تظليل الرصاص',
    'غسلة الخلفية',
    'لون البشرة والشعر',
    'أول طبقة وردية',
    'الأحمر والعنابي',
    'الظلال والحواف المبللة',
    'الإضاءات والأبيض',
    'لمسات الذهب والبريق',
    'ظل الأرض والرشّات'
  ];
  // حصة كل خطوة من طول السحب
  var BUDGET = [0.025, 0.045, 0.045, 0.06, 0.055, 0.07, 0.035, 0.08, 0.075, 0.14, 0.125, 0.125, 0.05, 0.07];
  var DONE_AT = 0.88;       // الرسم يكمل عند 88% من القسم، والباقي يبقى ثابت
  var FOLLOW = 9;           // سرعة اللحاق بالسحب (كلما زاد صار أدق)
  var MAX_SPEED = 0.35;     // أقصى سرعة رسم (جزء من الرسم بالثانية) وقت السحب السريع

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function loadImg(src) {
    return new Promise(function (ok, no) {
      var i = new Image(); i.decoding = 'async';
      i.onload = function () { ok(i); }; i.onerror = no; i.src = base + src;
    });
  }
  Promise.all([loadImg('final.jpg'), loadImg('low.jpg'), loadImg('masks.png'), loadImg('sketch.jpg'),
    fetch(base + 'strokes.json').then(function (r) { return r.json(); })])
    .then(start).catch(function (e) { console.error(e); root.classList.add('dd-fallback'); });

  function start(A) {
    var data = A[4], IW = data.w, IH = data.h;
    var gl = glc.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) { root.classList.add('dd-fallback'); return; }

    /* ================= الضربات ================= */
    var S = data.s, NS = S.length;
    var spines = new Array(NS), lens = new Float32Array(NS), kinds = new Uint8Array(NS), params = new Uint8Array(NS), stageOf = new Uint8Array(NS);
    var widths = new Float32Array(NS);
    var stageFirst = new Int32Array(16).fill(-1), stageCount = new Int32Array(16);

    function catmull(p, step) {      // تنعيم المسار ثم إعادة تقسيمه بخطوات متساوية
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
      stageOf[i] = st; kinds[i] = code >> 4; params[i] = code & 15; widths[i] = r[2] / 10;
      if (stageFirst[st] < 0) stageFirst[st] = i; stageCount[st]++;
      var pts = [], x = 0, y = 0;
      for (var j = 4; j < r.length; j += 2) { x += r[j]; y += r[j + 1]; pts.push(x / 2, y / 2); }
      var sp = kinds[i] === 3 ? pts : catmull(pts, kinds[i] === 0 ? 4 : 8);
      var L = 0;
      for (var q = 2; q < sp.length; q += 2) L += Math.hypot(sp[q] - sp[q - 2], sp[q + 1] - sp[q - 1]);
      spines[i] = new Float32Array(sp); lens[i] = kinds[i] === 3 ? widths[i] : Math.max(L, 0.5);
      totalVerts += sp.length + 2;   // نقطتين لكل عقدة + نقطتين للربط
    }

    // وزن كل ضربة داخل خطوتها ← تقدم السحب
    var startP = new Float64Array(NS + 1), acc = 0;
    var stageStartP = new Float64Array(15);
    for (var s = 1; s <= 14; s++) {
      stageStartP[s] = acc;
      if (stageFirst[s] < 0) continue;
      var a0 = stageFirst[s], n0 = stageCount[s], wsum = 0, ww = new Float64Array(n0);
      for (var k2 = 0; k2 < n0; k2++) { ww[k2] = Math.sqrt(lens[a0 + k2]) + 2; wsum += ww[k2]; }
      var share = BUDGET[s - 1];
      for (var k3 = 0; k3 < n0; k3++) { startP[a0 + k3] = acc; acc += share * ww[k3] / wsum; }
    }
    startP[NS] = acc;
    var totalP = acc;

    /* ================= الهندسة ================= */
    var FL = 7; // 6 أرقام float (pos2, sp2, tl2) + 4 بايت (kind,param,op,seed) = 28 بايت للنقطة
    var ab = new ArrayBuffer(totalVerts * FL * 4), buf = new Float32Array(ab), bytes = new Uint8Array(ab);
    var vStart = new Int32Array(NS + 1);
    var o = 0, vc = 0;
    function V(x, y, s, hw, t, L, kind, param, op, seed, idx) {
      buf[o++] = x; buf[o++] = y; buf[o++] = s; buf[o++] = hw; buf[o++] = t; buf[o++] = L;
      var b4 = o * 4; bytes[b4] = kind; bytes[b4 + 1] = param; bytes[b4 + 2] = Math.min(255, Math.round(op * 255)); bytes[b4 + 3] = Math.round(seed * 5); o++; vc++;
    }
    for (var i2 = 0; i2 < NS; i2++) {
      vStart[i2] = vc;
      var sp2 = spines[i2], n = sp2.length / 2, kind = kinds[i2], W0 = widths[i2], op = S[i2][3] / 100;
      var seed = (i2 * 0.6180339) % 1 * 50, L2 = lens[i2], d = 0;
      if (kind === 3) {      // نقطة/رشّة: نخليها قرص
        var cx = (sp2[0] + sp2[2]) / 2, cy = (sp2[1] + sp2[3]) / 2, rr = W0 / 2 + 1.5;
        V(cx - rr, cy - rr, -rr, W0 / 2, 0, L2, kind, params[i2], op, seed, i2);
        V(cx - rr, cy - rr, -rr, W0 / 2, 0, L2, kind, params[i2], op, seed, i2);
        V(cx - rr, cy + rr, rr, W0 / 2, 0, L2, kind, params[i2], op, seed, i2);
        V(cx + rr, cy - rr, -rr, W0 / 2, 1, L2, kind, params[i2], op, seed, i2);
        V(cx + rr, cy + rr, rr, W0 / 2, 1, L2, kind, params[i2], op, seed, i2);
        V(cx + rr, cy + rr, rr, W0 / 2, 1, L2, kind, params[i2], op, seed, i2);
        continue;
      }
      for (var j2 = 0; j2 < n; j2++) {
        var xa = sp2[2 * Math.max(0, j2 - 1)], ya = sp2[2 * Math.max(0, j2 - 1) + 1];
        var xb = sp2[2 * Math.min(n - 1, j2 + 1)], yb = sp2[2 * Math.min(n - 1, j2 + 1) + 1];
        var tx = xb - xa, ty = yb - ya, tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        if (j2 > 0) d += Math.hypot(sp2[2 * j2] - sp2[2 * j2 - 2], sp2[2 * j2 + 1] - sp2[2 * j2 - 1]);
        var t = L2 > 0 ? d / L2 : 0, hw;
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
        if (j2 === 0) V(px + nx * ext, py + ny * ext, ext, hw, t, L2, kind, params[i2], op, seed, i2); // ربط
        V(px + nx * ext, py + ny * ext, ext, hw, t, L2, kind, params[i2], op, seed, i2);
        V(px - nx * ext, py - ny * ext, -ext, hw, t, L2, kind, params[i2], op, seed, i2);
        if (j2 === n - 1) V(px - nx * ext, py - ny * ext, -ext, hw, t, L2, kind, params[i2], op, seed, i2);
      }
    }
    vStart[NS] = vc;

    /* ================= WebGL ================= */
    var HP = 'precision highp float;';
    var fhp = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    var FP = (fhp && fhp.precision > 0) ? HP : 'precision mediump float;';

    var strokeVS = HP + [
      'attribute vec2 aPos,aSp,aTl;attribute vec4 aInfo;',
      'uniform vec2 uSize;uniform vec3 uPal[8];',
      'varying vec2 vPos,vSp,vTl;varying vec4 vInfo;varying vec3 vCol;',
      'void main(){vPos=aPos;vSp=aSp;vTl=aTl;vInfo=vec4(aInfo.xy,aInfo.z/255.,aInfo.w/5.);',
      ' vCol=uPal[int(clamp(aInfo.y,0.,7.))];',
      ' gl_Position=vec4(aPos.x/uSize.x*2.-1.,1.-aPos.y/uSize.y*2.,0.,1.);}'
    ].join('\n');
    var strokeFS = FP + [
      'uniform sampler2D uFinal,uLow,uMask,uSketch,uNoise;uniform vec2 uSize;uniform float uFrac;',
      'varying vec2 vPos,vSp,vTl;varying vec4 vInfo;varying vec3 vCol;',
      'float N(vec2 p){return texture2D(uNoise,p).r;}',
      'float N2(vec2 p){return texture2D(uNoise,p).g;}',
      'void main(){',
      ' float kind=vInfo.x,param=vInfo.y,op=vInfo.z,seed=vInfo.w,t=vTl.x,len=vTl.y;',
      ' if(t>uFrac)discard;',
      ' vec2 uv=vPos/uSize;vec4 m=texture2D(uMask,uv);',
      ' float d=abs(vSp.x)/vSp.y;float a;vec3 c;',
      ' vec2 sv=vec2(seed*.37,seed*.71);',
      ' if(kind<.5){',                                   // قلم رصاص
      '  float core=1.-smoothstep(.3,1.,d);',
      '  float gr=N(vPos/2.3+sv)*.6+N2(vPos/11.)*.4;',
      '  a=op*core*(.5+.75*gr);',
      '  float sk=1.-texture2D(uSketch,uv).r;',
      '  if(param>1.5){a=.42*op*(1.-smoothstep(.5,1.,d))*pow(clamp(sk*1.15-.08,0.,1.),1.3)*(.7+.5*gr);}',
      '  else if(param>.5){a*=clamp(.5+sk*1.5,0.,1.25);}',
      '  c=vec3(.25,.21,.23);',
      ' }else{',                                         // فرشاة
      '  float rag=N(vPos/34.+sv)*.55+N2(vPos/8.+sv)*.45;',
      '  float edge=1.-smoothstep(.80-.3*rag,1.-.06*rag,d);',
      '  if(kind>2.5){float dd=length(vec2((t-.5)*2.,vSp.x/vSp.y));edge=1.-smoothstep(.55-.3*rag,.95,dd);}',
      '  float pool=1.+.55*smoothstep(.42,.9,d)*edge;',
      '  float br=N2(vec2(t*len/26.,vSp.x/2.4)+sv);',
      '  float dry=smoothstep(.62,1.,t)*step(kind,2.5);',
      '  float bristle=mix(1.,smoothstep(.28,.62,br),dry*.85);',
      '  float gran=.8+.4*N(vPos/1.7+sv*3.);',
      '  float wet=1.+.3*(1.-smoothstep(0.,.12,t));',
      '  a=op*edge*pool*bristle*gran*wet;',
      '  if(kind<1.5){',
      '   vec3 fin=texture2D(uFinal,uv).rgb;vec3 lw=texture2D(uLow,uv).rgb;',
      '   vec3 ng=mix(fin,lw,m.g);float l=dot(ng,vec3(.3,.59,.11));',
      '   if(param<.5){c=mix(vec3(1.),ng,.3);a*=m.b;}',
      '   else if(param<1.5){c=mix(vec3(1.),ng,.55);a*=m.b;}',
      '   else if(param<2.5){c=mix(vec3(1.),ng,.8);a*=m.b;}',
      '   else if(param<3.5){c=ng;a*=m.b*(1.-smoothstep(.42,.58,l));}',
      '   else if(param<4.5){c=ng;a*=m.b*smoothstep(.32,.46,l);}',
      '   else if(param<5.5){c=ng;a*=clamp((m.r-m.b)*1.6,0.,1.);}',
      '   else{c=fin;a*=smoothstep(.04,.3,m.g);}',
      '  }else{c=vCol;a*=1.-smoothstep(.12,.55,m.r)*(kind>2.5?.75:1.);}',
      ' }',
      ' a=clamp(a,0.,1.)*clamp(((uFrac-t)*len+1.)/3.,0.,1.);',
      ' gl_FragColor=vec4(c*a,a);',
      '}'
    ].join('\n');
    var quadVS = HP + 'attribute vec2 aQ;varying vec2 vUv;void main(){vUv=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}';
    var screenFS = FP + [
      'uniform sampler2D uFbo,uNoise,uMask;uniform vec3 uPaper;uniform vec2 uSize;uniform float uSpark,uClock;',
      'varying vec2 vUv;',
      'float N(vec2 p){return texture2D(uNoise,p).r;}',
      'void main(){',
      ' vec2 px=vec2(vUv.x,1.-vUv.y)*uSize;',
      ' float g=N(px/1.6)*.45+N(px/6.)*.35+texture2D(uNoise,px/40.).g*.2;',
      ' float e=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));float ef=smoothstep(0.,.05,e);',
      ' vec3 paper=uPaper*(1.-.06*(g-.42)*ef);',
      ' vec4 f=texture2D(uFbo,vUv);',
      ' vec3 c=paper*(1.-f.a)+f.rgb*(1.-.05*(g-.5));',
      ' if(uSpark>0.){',
      '  float gm=texture2D(uMask,vec2(vUv.x,1.-vUv.y)).g;',
      '  float gd=gm*smoothstep(.06,.18,c.g-c.b)*smoothstep(.55,.7,c.r);',
      '  float tw=N(px/2.5+vec2(uClock*1.3,-uClock*.9));tw=pow(tw,7.)*6.;',
      '  float sx=(px.y/uSize.y+px.x/uSize.x*.35)-mod(uClock*.2,1.8)+.2;float sw=exp(-sx*sx*70.);',
      '  c+=vec3(1.,.86,.55)*gd*uSpark*(.35*tw+.45*sw);',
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
    var pStroke = program(strokeVS, strokeFS), pScreen = program(quadVS, screenFS), pCopy = program(quadVS, copyFS);

    var vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, ab, gl.STATIC_DRAW);
    buf = null; bytes = null; ab = null;
    var qbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var locS = {
      aPos: gl.getAttribLocation(pStroke, 'aPos'), aSp: gl.getAttribLocation(pStroke, 'aSp'),
      aTl: gl.getAttribLocation(pStroke, 'aTl'), aInfo: gl.getAttribLocation(pStroke, 'aInfo')
    };
    var locQ = gl.getAttribLocation(pScreen, 'aQ'), locQc = gl.getAttribLocation(pCopy, 'aQ');

    function texImg(unit, img, repeat) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      var wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (img.data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      return t;
    }
    // ضوضاء ناعمة (256×256 تتكرر) — بدال دالة sin اللي تطلع مربعات على الآيفون
    var NZ = 256, nd = new Uint8Array(NZ * NZ * 4);
    (function () {
      var a = new Float32Array(NZ * NZ), b = new Float32Array(NZ * NZ), rs = 12345;
      function rnd() { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; }
      for (var i = 0; i < NZ * NZ; i++) { a[i] = rnd(); b[i] = rnd(); }
      function blur(src) {        // تنعيم خفيف حتى الضوضاء تصير عضوية مو حادة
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
    texImg(0, A[0]); texImg(1, A[1]); texImg(2, A[2]); texImg(3, A[3]); texImg(4, { data: nd, w: NZ, h: NZ }, true);

    // ألوان الخلفية للضربات الصلبة
    var pal = new Float32Array(24);
    data.pal.forEach(function (c, i) { pal[3 * i] = c[0] / 255; pal[3 * i + 1] = c[1] / 255; pal[3 * i + 2] = c[2] / 255; });
    gl.useProgram(pStroke);
    gl.uniform1i(pStroke.u.uFinal, 0); gl.uniform1i(pStroke.u.uLow, 1); gl.uniform1i(pStroke.u.uMask, 2);
    gl.uniform1i(pStroke.u.uSketch, 3); gl.uniform1i(pStroke.u.uNoise, 4);
    gl.uniform2f(pStroke.u.uSize, IW, IH); gl.uniform3fv(pStroke.u.uPal, pal);
    var paperHex = (getComputedStyle(root).getPropertyValue('--dd-paper').trim() || '#fbf5ec').replace('#', '');
    gl.useProgram(pScreen);
    gl.uniform1i(pScreen.u.uFbo, 5); gl.uniform1i(pScreen.u.uNoise, 4); gl.uniform1i(pScreen.u.uMask, 2);
    gl.uniform3f(pScreen.u.uPaper, parseInt(paperHex.substr(0, 2), 16) / 255, parseInt(paperHex.substr(2, 2), 16) / 255, parseInt(paperHex.substr(4, 2), 16) / 255);
    gl.uniform2f(pScreen.u.uSize, IW, IH);
    gl.useProgram(pCopy); gl.uniform1i(pCopy.u.uT, 6);

    /* ---- طبقات الرسم: طبقة رئيسية + نقاط حفظ عند بداية الخطوات الثقيلة (حتى المسح بالعكس يبقى سريع) ---- */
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
    var CK_STAGES = [7, 9, 10, 11, 12, 13, 14];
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
    function copyInto(dst, src) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, fw, fh);
      gl.disable(gl.BLEND); gl.useProgram(pCopy);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(locQc); gl.vertexAttribPointer(locQc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      dst.n = src.n;
    }
    // نوصل الطبقة الرئيسية لعدد ضربات مكتملة = n
    function advanceTo(n) {
      if (n === main.n) return;
      if (n < main.n) {       // رجوع: نبدي من أقرب نقطة حفظ
        var best = null;
        for (var i = 0; i < cks.length; i++) if (cks[i].valid && cks[i].n <= n && (!best || cks[i].n > best.n)) best = cks[i];
        if (best) copyInto(main, best);
        else { gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); main.n = 0; }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.viewport(0, 0, fw, fh);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      bindStroke();
      var from = main.n;
      for (var c = 0; c < cks.length; c++) {      // نحفظ نقطة كل ما نعبر بداية خطوة ثقيلة
        var ck = cks[c];
        if (!ck.valid && ck.at > from && ck.at <= n) {
          drawStrokes(from, ck.at, 2); main.n = from = ck.at;
          unbindStroke(); copyInto(ck, main); ck.valid = true;
          gl.bindFramebuffer(gl.FRAMEBUFFER, main.fb); gl.viewport(0, 0, fw, fh);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); bindStroke();
        }
      }
      drawStrokes(from, n, 2); main.n = n;
      unbindStroke();
    }

    function resize() {
      var r = stage.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      var scale = Math.min(1, 2048 / h); w = Math.round(w * scale); h = Math.round(h * scale);
      glc.width = w; glc.height = h; toolc.width = Math.round(r.width * dpr); toolc.height = Math.round(r.height * dpr);
      if (w !== fw || h !== fh) {
        fw = w; fh = h;
        [main].concat(cks).forEach(function (t) { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } });
        main = makeTarget(fw, fh);
        cks = CK_STAGES.map(function (s) { var t = makeTarget(fw, fh); t.at = stageFirst[s] < 0 ? NS : stageFirst[s]; t.valid = false; return t; });
      }
      dirty = true;
    }

    /* ================= أداة الرسم (قلم / فرشاة) ================= */
    var tctx = toolc.getContext('2d');
    var lowC = document.createElement('canvas'); lowC.width = A[1].width; lowC.height = A[1].height;
    var lctx = lowC.getContext('2d'); lctx.drawImage(A[1], 0, 0);
    var lowPx = lctx.getImageData(0, 0, lowC.width, lowC.height).data;
    function paintColor(i, x, y) {
      var k = kinds[i], p = params[i];
      if (k === 2 || k === 3) { var c = data.pal[p]; return c; }
      var ix = Math.max(0, Math.min(lowC.width - 1, Math.round(x / IW * lowC.width))), iy = Math.max(0, Math.min(lowC.height - 1, Math.round(y / IH * lowC.height)));
      var o4 = (iy * lowC.width + ix) * 4, r = lowPx[o4], g = lowPx[o4 + 1], b = lowPx[o4 + 2];
      var lv = p === 0 ? 0.3 : p === 1 ? 0.55 : p === 2 ? 0.8 : 1;
      if (p === 6) return [214, 172, 96];
      return [255 + (r - 255) * lv, 255 + (g - 255) * lv, 255 + (b - 255) * lv];
    }
    function pointOn(i, f) {
      var sp = spines[i], n = sp.length / 2;
      if (n < 2) return [sp[0], sp[1], 1, 0];
      var target = f * lens[i], d = 0;
      for (var j = 1; j < n; j++) {
        var sl = Math.hypot(sp[2 * j] - sp[2 * j - 2], sp[2 * j + 1] - sp[2 * j - 1]);
        if (d + sl >= target || j === n - 1) {
          var u = sl > 0 ? Math.max(0, Math.min(1, (target - d) / sl)) : 0;
          var dx = sp[2 * j] - sp[2 * j - 2], dy = sp[2 * j + 1] - sp[2 * j - 1], dl = Math.hypot(dx, dy) || 1;
          return [sp[2 * j - 2] + dx * u, sp[2 * j - 1] + dy * u, dx / dl, dy / dl];
        }
        d += sl;
      }
      return [sp[2 * n - 2], sp[2 * n - 1], 1, 0];
    }
    var toolAlpha = 0, toolAng = -1.0;
    function drawTool(i, f, alpha) {
      var cw = toolc.width, ch = toolc.height;
      tctx.clearRect(0, 0, cw, ch);
      if (alpha < 0.02 || i >= NS) return;
      var p = pointOn(i, f), sc = cw / IW;
      var x = p[0] * sc, y = p[1] * ch / IH, u = ch / 900;   // u: وحدة حجم الأداة
      // ميلان الأداة يتبع اتجاه الضربة شوية، بنعومة
      var want = -1.05 + Math.max(-0.35, Math.min(0.35, p[2] * 0.3));
      toolAng += (want - toolAng) * 0.15;
      tctx.save(); tctx.globalAlpha = alpha; tctx.translate(x, y); tctx.rotate(toolAng);
      tctx.shadowColor = 'rgba(59,37,39,.25)'; tctx.shadowBlur = 6 * u; tctx.shadowOffsetY = 3 * u;
      if (kinds[i] === 0) {           // قلم رصاص
        tctx.fillStyle = '#e9cfa6'; tctx.beginPath(); tctx.moveTo(0, 0); tctx.lineTo(9 * u, -5 * u); tctx.lineTo(9 * u, 5 * u); tctx.closePath(); tctx.fill();
        tctx.shadowColor = 'transparent';
        tctx.fillStyle = '#3b2527'; tctx.beginPath(); tctx.moveTo(0, 0); tctx.lineTo(3.2 * u, -1.8 * u); tctx.lineTo(3.2 * u, 1.8 * u); tctx.closePath(); tctx.fill();
        tctx.fillStyle = '#8d6365'; tctx.fillRect(9 * u, -5 * u, 70 * u, 10 * u);
        tctx.fillStyle = 'rgba(255,255,255,.25)'; tctx.fillRect(9 * u, -5 * u, 70 * u, 3.3 * u);
        tctx.fillStyle = '#c9a46a'; tctx.fillRect(79 * u, -5 * u, 7 * u, 10 * u);
        tctx.fillStyle = '#e9b5b0'; tctx.fillRect(86 * u, -5 * u, 6 * u, 10 * u);
      } else {                        // فرشاة ألوان مائية
        var c = paintColor(i, p[0], p[1]);
        var col = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
        tctx.fillStyle = col; tctx.beginPath();
        tctx.moveTo(0, 0); tctx.quadraticCurveTo(6 * u, -6 * u, 16 * u, -4.5 * u); tctx.lineTo(16 * u, 4.5 * u); tctx.quadraticCurveTo(6 * u, 6 * u, 0, 0); tctx.fill();
        tctx.shadowColor = 'transparent';
        tctx.fillStyle = '#d9b98a'; tctx.fillRect(16 * u, -4.8 * u, 13 * u, 9.6 * u);
        tctx.fillStyle = 'rgba(255,255,255,.35)'; tctx.fillRect(16 * u, -4.8 * u, 13 * u, 2.6 * u);
        tctx.fillStyle = '#5c3c3f'; tctx.beginPath(); tctx.moveTo(29 * u, -4.2 * u); tctx.lineTo(95 * u, -2.2 * u); tctx.lineTo(95 * u, 2.2 * u); tctx.lineTo(29 * u, 4.2 * u); tctx.fill();
      }
      tctx.restore();
    }

    /* ================= السكرول والرسم ================= */
    var target = 0, shown = 0, dirty = true, lastMove = 0, curI = -1, curF = 0, clock = 0;
    function readScroll() {
      var r = root.getBoundingClientRect();
      var span = r.height - window.innerHeight;
      var f = span > 0 ? -r.top / span : 1;
      target = Math.max(0, Math.min(1, f / DONE_AT));
      if (r.bottom < 0 || r.top > window.innerHeight) shown = target;   // القسم مو ظاهر: لا نخلي الرسم ناقص
    }
    function locate(P) {            // تقدم ← (رقم الضربة، كم مرسوم منها)
      var x = P * totalP;
      if (x >= totalP) return [NS, 0];
      var lo = 0, hi = NS - 1;
      while (lo < hi) { var m = (lo + hi + 1) >> 1; if (startP[m] <= x) lo = m; else hi = m - 1; }
      var span = startP[lo + 1] - startP[lo];
      return [lo, span > 0 ? (x - startP[lo]) / span : 1];
    }
    function stageAt(P) {
      var x = P * totalP;
      for (var s = 14; s >= 1; s--) if (x >= stageStartP[s] - 1e-9) return s;
      return 1;
    }
    var lastStage = -1;
    function updateUI(P) {
      var s = stageAt(P);
      if (s !== lastStage) {
        lastStage = s;
        elNum.textContent = 'الخطوة ' + s + ' من 14';
        elName.textContent = STEPS[s - 1];
      }
      for (var i = 0; i < segs.length; i++) {
        var a = stageStartP[i + 1] / totalP, b = (i + 1 < 14 ? stageStartP[i + 2] : totalP) / totalP;
        var f = Math.max(0, Math.min(1, (P - a) / (b - a)));
        segs[i].style.transform = 'scaleX(' + f.toFixed(3) + ')';
      }
      root.classList.toggle('dd-finished', P >= 0.9999);
    }

    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
      var d = target - shown;
      if (reduce) { if (d !== 0) { shown = target; dirty = true; } }
      else if (Math.abs(d) > 1e-6) {
        var cap = (target >= 1 ? 1.2 : MAX_SPEED) * dt;
        var step = d * Math.min(1, FOLLOW * dt);
        if (Math.abs(d) < 0.00005) step = d;
        shown += Math.max(-cap, Math.min(cap, step));
        dirty = true; lastMove = now;
      }
      var spark = Math.max(0, Math.min(1, (shown * totalP - stageStartP[13]) / (BUDGET[12] * 0.5)));
      if (dirty || spark > 0) {
        var loc = locate(shown); curI = loc[0]; curF = loc[1];
        if (dirty) advanceTo(curI);
        // الشاشة: الورق + الرسم + البريق
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, glc.width, glc.height);
        gl.disable(gl.BLEND); gl.useProgram(pScreen);
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, main.tex);
        gl.uniform1f(pScreen.u.uSpark, spark); gl.uniform1f(pScreen.u.uClock, clock);
        gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(locQ); gl.vertexAttribPointer(locQ, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // الضربة اللي ديترسم هسه (جزء منها)
        if (curI < NS && curF > 0) {
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          bindStroke(); drawStrokes(curI, curI + 1, curF); unbindStroke();
        }
        if (dirty) updateUI(shown);
        dirty = false;
      }
      // الأداة تبين وقت الرسم وتختفي بهدوء لما يوقف
      var wantA = (now - lastMove < 900 && curI < NS) ? 1 : 0;
      var na = toolAlpha + (wantA - toolAlpha) * Math.min(1, dt * (wantA ? 10 : 3));
      if (Math.abs(na - toolAlpha) > 0.002 || wantA) { toolAlpha = na; drawTool(curI, curF, toolAlpha); }
      requestAnimationFrame(frame);
    }

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', function () { resize(); readScroll(); });
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); root.classList.add('dd-fallback'); });
    resize(); readScroll();
    shown = target;
    root.classList.add('dd-ready');
    requestAnimationFrame(frame);
  }
})();
