// Cartão de metal em WebGL2, sem bibliotecas. Só desenha quando algo se mexe, para não gastar bateria.
(() => {
const botao = document.getElementById('cartao'), tela = document.getElementById('tela'), dica = document.getElementById('dica');
const gl = tela.getContext('webgl2', {alpha: true, antialias: true, premultipliedAlpha: true});
const desiste = () => document.documentElement.classList.add('sem3d');
if (!gl) return desiste();

// ---------- medidas (o cartão tem 90 x 50 mm) ----------
const LX = .9, LY = .5, ESP = .013, CANTO = .11, CHANFRO = .006, DIST = 4.6, FOCO = 4.5;
const TW = 2048, TH = 1138;

// ---------- o que está gravado em cada face: branco é metal exposto ----------
function face(desenha) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, TW, TH); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; desenha(x); return c;
}
const letra = (x, texto, px, py, peso, tam, esp = 0) => { x.font = `${peso} ${tam}px Inter, system-ui, sans-serif`; x.letterSpacing = esp + 'px'; x.fillText(texto, px, py); };
const frente = () => face(x => { letra(x, 'Fabio Romero', 148, 868, 600, 188, -5); letra(x, 'Especialista em Inteligência Artificial', 154, 988, 500, 80, 0); });
const verso = () => face(x => { letra(x, 'IA que sai do', 148, 700, 600, 188, -5); letra(x, 'papel e funciona.', 148, 916, 600, 188, -5); });
// riscos do escovado: linhas finas e compridas
function escovado() {
  const W = 1024, H = 1024, d = new Uint8Array(W * H); let s = 7; const a = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < H; j++) {
    const base = a(); let v = a(), alvo = a(), n = 0;
    for (let i = 0; i < W; i++) { if (n-- <= 0) { alvo = a(); n = 60 + a() * 260; } v += (alvo - v) * .02; d[j * W + i] = 255 * (.55 * base + .45 * v); }
  }
  return d;
}

// ---------- programa ----------
const VS = `#version 300 es
in vec3 p; in vec3 n; in vec3 uv; uniform mat3 R; uniform vec4 cam; out vec3 P,N,T,U;
void main(){P=R*p;N=R*n;T=R*vec3(1,0,0);U=uv;float z=cam.x-P.z;gl_Position=vec4(P.x*cam.y/cam.z,P.y*cam.y,z*.2-.4,z);}`;
const FS = `#version 300 es
precision highp float; in vec3 P,N,T,U; out vec4 cor; uniform sampler2D fr,ve,es; uniform vec4 cam;
float faixa(float a,float c,float l,float s){float d=abs(a-c);d=min(d,6.28318-d);return 1.-smoothstep(l,l+s,d);}
// estúdio: um painel suave em cima e faixas de luz em volta
float estudio(vec3 r){
  float az=atan(r.x,r.z)+r.y*.12, el=r.y;
  float v=.07+.10*smoothstep(-.5,.9,el);
  v+=.42*faixa(az,-.24,.02,.26)+1.1*faixa(az,-.165,.006,.06)+.35*faixa(az,-.40,.004,.03);
  v+=1.3*faixa(az,.52,.03,.10)+.7*faixa(az,.80,.02,.05)+.30*faixa(az,.55,.2,.4);
  v+=1.3*faixa(az,-1.05,.08,.16)+.6*faixa(az,-1.5,.03,.08);
  v+=1.1*faixa(az,1.7,.12,.25)+1.*faixa(az,2.6,.1,.3)+.9*faixa(az,-2.3,.12,.3);
  return v*(.5+.5*smoothstep(-.8,.3,el))+.45*smoothstep(.5,.9,el);
}
void main(){
  vec3 n=normalize(N),t=normalize(T),v=normalize(vec3(0,0,cam.x)-P); float m=0.,risco=.5; bool plana=U.z<1.5;
  if(plana){
    vec2 e=vec2(1.3/2048.,1.3/1138.); vec4 k;
    if(U.z<.5){m=texture(fr,U.xy).r;k=vec4(texture(fr,U.xy+vec2(e.x,0)).r,texture(fr,U.xy-vec2(e.x,0)).r,texture(fr,U.xy+vec2(0,e.y)).r,texture(fr,U.xy-vec2(0,e.y)).r);}
    else{m=texture(ve,U.xy).r;k=vec4(texture(ve,U.xy+vec2(e.x,0)).r,texture(ve,U.xy-vec2(e.x,0)).r,texture(ve,U.xy+vec2(0,e.y)).r,texture(ve,U.xy-vec2(0,e.y)).r);t=-t;}
    vec3 b=cross(n,t); risco=texture(es,U.xy*vec2(1.,1.4)).r;
    n=normalize(n+.22*((k.x-k.y)*t+(k.w-k.z)*b)+(risco-.5)*.10*b);
  } else t=vec3(0,1,0);
  // o escovado espalha o reflexo só na direção atravessada aos riscos
  vec3 b=normalize(cross(n,t)); float L=0.,W=0.;
  for(int i=-7;i<=7;i++){float a=float(i)/7.,w=exp(-2.2*a*a);L+=w*estudio(reflect(-v,normalize(n+b*a*.24)));W+=w;} L/=W;
  L*=.82+.36*risco;
  float f=pow(1.-max(dot(n,v),0.),5.);
  vec3 verde=mix(vec3(.004,.36,.29),vec3(1),f*.45), prata=vec3(.86,.93,.91);
  vec3 c=plana?mix(verde*L*1.02+vec3(.03,.05,.045)*L*L,prata*(.74+.42*L),m):mix(verde,prata,.45)*(L*1.5+.05);
  c=c/(1.+c*.22);
  cor=vec4(pow(c,vec3(1./2.2)),1);
}`;
const compila = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
const prog = gl.createProgram();
try { gl.attachShader(prog, compila(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compila(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog)); } catch (e) { console.error(e); return desiste(); }
gl.useProgram(prog);

// ---------- forma: duas faces, chanfro e lateral ----------
const contorno = rec => { const L = [], r = CANTO - rec; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 28; i++) { const a = (a0 + i / 28) * Math.PI / 2; L.push([sx * (LX - CANTO) + r * Math.cos(a), sy * (LY - CANTO) + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } return L; };
const V = [], fora = contorno(0), dentro = contorno(CHANFRO), n = fora.length;
const ponto = (x, y, z, nx, ny, nz, id) => V.push(x, y, z, nx, ny, nz, id === 1 ? (LX - x) / (2 * LX) : (x + LX) / (2 * LX), (LY - y) / (2 * LY), id);
for (let i = 0; i < n; i++) {
  const j = (i + 1) % n, A = dentro[i], B = dentro[j], C = fora[i], D = fora[j], q = Math.SQRT1_2;
  for (const s of [1, -1]) {
    const id = s > 0 ? 0 : 1, z = s * ESP, zb = s * (ESP - CHANFRO);
    ponto(0, 0, z, 0, 0, s, id); ponto(A[0], A[1], z, 0, 0, s, id); ponto(B[0], B[1], z, 0, 0, s, id);
    const a = [A[0], A[1], z, A[2] * q, A[3] * q, s * q, 2], b = [B[0], B[1], z, B[2] * q, B[3] * q, s * q, 2], c = [C[0], C[1], zb, C[2] * q, C[3] * q, s * q, 2], d = [D[0], D[1], zb, D[2] * q, D[3] * q, s * q, 2];
    for (const k of [a, c, b, b, c, d]) ponto(...k);
  }
  const z = ESP - CHANFRO, a = [C[0], C[1], z, C[2], C[3], 0, 2], b = [D[0], D[1], z, D[2], D[3], 0, 2], c = [C[0], C[1], -z, C[2], C[3], 0, 2], d = [D[0], D[1], -z, D[2], D[3], 0, 2];
  for (const k of [a, c, b, b, c, d]) ponto(...k);
}
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
['p', 'n', 'uv'].forEach((k, i) => { const l = gl.getAttribLocation(prog, k); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, i * 12); } });
gl.enable(gl.DEPTH_TEST);

// ---------- texturas ----------
const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
function textura(unidade, nome, dado) {
  gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  if (dado instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1024, 1024, 0, gl.RED, gl.UNSIGNED_BYTE, dado); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dado);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.uniform1i(gl.getUniformLocation(prog, nome), unidade);
}
const uR = gl.getUniformLocation(prog, 'R'), uCam = gl.getUniformLocation(prog, 'cam');

// ---------- movimento ----------
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches, REPOUSO = -.14, TOMBO = .05;
const e = {y: REPOUSO, x: TOMBO, vy: 0, vx: 0, alvo: 0, mx: 0, my: 0}; let preso = null, pedido = 0, antes = 0, abertura = null, fixo = false;
function desenha() {
  const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(tela.clientWidth * d), h = Math.round(tela.clientHeight * d);
  if (!w || !h) return; if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
  gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const cy = Math.cos(e.y), sy = Math.sin(e.y), cx = Math.cos(e.x), sx = Math.sin(e.x);
  gl.uniformMatrix3fv(uR, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);
  gl.uniform4f(uCam, DIST, FOCO * w / h, w / h, 0); gl.drawArrays(gl.TRIANGLES, 0, V.length / 9);
}
function quadro(t) {
  pedido = 0; const dt = Math.min((t - (antes || t)) / 1000, .033); antes = t; let mexe = false;
  if (abertura !== null) {
    abertura += dt; const k = Math.min(abertura / 2.8, 1), s = 1 - Math.pow(1 - k, 4);
    e.y = REPOUSO - 2 * Math.PI * (1 - s); e.x = TOMBO + .22 * (1 - s); mexe = true; if (k >= 1) abertura = null;
  } else if (!preso) {
    const ay = e.alvo + REPOUSO + e.mx, ax = TOMBO + e.my;
    for (let i = 0; i < 4; i++) { const q = dt / 4; e.vy += (-34 * (e.y - ay) - 8.5 * e.vy) * q; e.vx += (-34 * (e.x - ax) - 8.5 * e.vx) * q; e.y += e.vy * q; e.x += e.vx * q; }
    mexe = Math.abs(e.y - ay) + Math.abs(e.x - ax) + Math.abs(e.vy) + Math.abs(e.vx) > .002;
    if (!mexe) { e.y = ay; e.x = ax; e.vy = e.vx = 0; }
  }
  desenha(); if (mexe) acorda(); else antes = 0;
}
const acorda = () => { if (!pedido && !fixo) pedido = requestAnimationFrame(quadro); };
const usou = () => { dica.classList.add('some'); abertura = null; };
function vira(sentido = 1) { usou(); e.alvo += Math.PI * sentido; if (calmo) { e.y = e.alvo + REPOUSO; e.x = TOMBO; } acorda(); }

botao.addEventListener('pointerdown', ev => { if (ev.button) return; botao.setPointerCapture(ev.pointerId); abertura = null; preso = {id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp, andou: 0, t0: ev.timeStamp}; e.vy = e.vx = 0; });
botao.addEventListener('pointermove', ev => {
  if (preso && ev.pointerId === preso.id) {
    const dx = ev.clientX - preso.x, dy = ev.clientY - preso.y, dt = Math.max(ev.timeStamp - preso.t, 1) / 1000, k = 3.6 / tela.clientWidth;
    preso.andou += Math.abs(dx) + Math.abs(dy); preso.x = ev.clientX; preso.y = ev.clientY; preso.t = ev.timeStamp;
    if (preso.andou < 6) return; usou();
    e.y += dx * k; e.x = Math.max(-.7, Math.min(.7, e.x + dy * k)); e.vy = .6 * e.vy + .4 * dx * k / dt; e.vx = .6 * e.vx + .4 * dy * k / dt; if (!pedido) pedido = requestAnimationFrame(quadro);
  } else if (ev.pointerType === 'mouse' && !calmo) { const r = botao.getBoundingClientRect(); e.mx = ((ev.clientX - r.left) / r.width - .5) * .5; e.my = ((ev.clientY - r.top) / r.height - .5) * .3; if (abertura === null) acorda(); }
});
function solta(ev, cancelou) {
  if (!preso || ev.pointerId !== preso.id) return; const p = preso; preso = null;
  if (!cancelou && p.andou < 6) { if (ev.timeStamp - p.t0 < 500) vira(); else acorda(); return; }
  if (ev.timeStamp - p.t > 80) e.vy = e.vx = 0;
  e.vy = Math.max(-14, Math.min(14, e.vy)); e.alvo = Math.round((e.y - REPOUSO + e.vy * .22) / Math.PI) * Math.PI; acorda();
}
botao.addEventListener('pointerup', ev => solta(ev, false)); botao.addEventListener('pointercancel', ev => solta(ev, true));
botao.addEventListener('pointerleave', () => { if (!preso) { e.mx = e.my = 0; acorda(); } });
botao.addEventListener('click', ev => { if (ev.detail === 0) vira(); });        // teclado e leitores de tela
botao.addEventListener('keydown', ev => { const s = {ArrowLeft: -1, ArrowRight: 1}[ev.key]; if (s) { ev.preventDefault(); vira(s); } });
new ResizeObserver(() => { if (!pedido) desenha(); }).observe(tela);
tela.addEventListener('webglcontextlost', ev => { ev.preventDefault(); desiste(); });

const fontes = Promise.all([document.fonts.load('600 40px Inter', 'Fê'), document.fonts.load('500 40px Inter', 'Fê')]).catch(() => 0);
Promise.race([fontes, new Promise(r => setTimeout(r, 2500))]).then(() => {
  textura(0, 'fr', frente()); textura(1, 've', verso()); textura(2, 'es', escovado()); if (!calmo) abertura = 0; else desenha(); acorda();
});
// para conferir uma pose parada: cartao3d.pose(giro, tombo)
window.cartao3d = {pose(y, x) { fixo = true; cancelAnimationFrame(pedido); pedido = 0; e.y = y; e.x = x; desenha(); }, solta() { fixo = false; abertura = null; antes = 0; acorda(); }, estado: e, get desenhando() { return !!pedido; }};
})();
