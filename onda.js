// Uma rede neural pequena treinando de verdade no navegador, sem bibliotecas.
// À esquerda, os dados com ruído. À direita, o que a rede aprendeu com eles.
// O padrão muda devagar, então ela nunca para de aprender.
(() => {
'use strict';
const tela = document.getElementById('onda');
const gl = tela.getContext('webgl', {alpha: true, premultipliedAlpha: false, antialias: false});
if (!gl) return;
const parado = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- a rede: 2 entradas, duas camadas de N neurônios, 1 saída ----------
const N = 20, TAM = [2 * N, N, N * N, N, N, 1];
const pesos = TAM.map(n => new Float32Array(n)), grad = TAM.map(n => new Float32Array(n));
const m1 = TAM.map(n => new Float32Array(n)), m2 = TAM.map(n => new Float32Array(n));
const [A, a, B, b, C, c] = pesos, [gA, ga, gB, gb, gC, gc] = grad;
const sorteia = v => (Math.random() * 2 - 1) * v;
A.forEach((_, i) => A[i] = sorteia(1.6)); a.forEach((_, i) => a[i] = sorteia(1.2));
B.forEach((_, i) => B[i] = sorteia(.45)); C.forEach((_, i) => C[i] = sorteia(.3));
const h1 = new Float32Array(N), h2 = new Float32Array(N), d2 = new Float32Array(N);

function preve(x, z) {
  for (let i = 0; i < N; i++) h1[i] = Math.tanh(A[2 * i] * x + A[2 * i + 1] * z + a[i]);
  let s = c[0];
  for (let j = 0; j < N; j++) {
    let v = b[j];
    for (let i = 0, k = j * N; i < N; i++) v += B[k + i] * h1[i];
    h2[j] = Math.tanh(v); s += C[j] * h2[j];
  }
  return s;
}

// o padrão escondido nos dados
const padrao = (x, z, t) => .55 * Math.sin(x * 1.5 + z * .7 + .5 * Math.sin(t * .23)) + .4 * Math.cos(z * 1.7 - x * .6 + .6 * Math.sin(t * .31))
  + .7 * Math.exp(-((x - .9 - .3 * Math.sin(t * .19)) ** 2 + (z - .3) ** 2) * 1.1);

let passo = 0, erro = 1;
function treina(t) {
  const LOTE = 48;
  grad.forEach(g => g.fill(0));
  let soma = 0;
  for (let n = 0; n < LOTE; n++) {
    const x = sorteia(3.1), z = sorteia(2.7), certo = padrao(x, z, t);
    const saida = preve(x, z), e = saida - certo - sorteia(.25);      // aprende com dado ruidoso
    soma += (saida - certo) ** 2;
    gc[0] += e;
    for (let j = 0; j < N; j++) { gC[j] += e * h2[j]; d2[j] = e * C[j] * (1 - h2[j] * h2[j]); gb[j] += d2[j]; }
    for (let i = 0; i < N; i++) {
      let d = 0;
      for (let j = 0; j < N; j++) { gB[j * N + i] += d2[j] * h1[i]; d += d2[j] * B[j * N + i]; }
      d *= 1 - h1[i] * h1[i];
      gA[2 * i] += d * x; gA[2 * i + 1] += d * z; ga[i] += d;
    }
  }
  passo++;
  const taxa = .008 * Math.sqrt(1 - .999 ** passo) / (1 - .9 ** passo);
  pesos.forEach((p, q) => { const g = grad[q], u = m1[q], w = m2[q];
    for (let i = 0; i < p.length; i++) { const d = g[i] / LOTE; u[i] += .1 * (d - u[i]); w[i] += .001 * (d * d - w[i]); p[i] -= taxa * u[i] / (Math.sqrt(w[i]) + 1e-8); } });
  erro += .04 * (soma / LOTE - erro);
}

// ---------- os pontos ----------
const NX = 86, NZ = 62, T = NX * NZ, dados = new Float32Array(T * 4);
const ruido = Float32Array.from({length: T}, () => sorteia(1.3));
const corta = v => v < 0 ? 0 : v > 1 ? 1 : v;
let L = 0, H = 0, dpr = 1, largo = true, solto = 1;

function posiciona(t) {
  // no começo tudo é ruído; os pontos se soltam conforme o erro da rede cai
  solto += .06 * (corta((erro - .015) / .25) - solto);
  // no celular a onda ocupa a faixa toda; no computador, o lado direito
  const s = largo ? Math.min(L * .104, H * .19) : Math.min(L * .165, H * .5), cx = L * (largo ? .76 : .62), cy = H * (largo ? .45 : .5);
  for (let j = 0, n = 0; j < NZ; j++) {
    const z = 2.6 - j * 5.2 / (NZ - 1), prof = 7 / (7 + z);
    for (let i = 0; i < NX; i++, n++) {
      const x = -3 + i * 6 / (NX - 1), w = Math.max(solto, corta((-x - .2) / 2.8));
      let y = preve(x, z);
      if (w > 0) y += w * (padrao(x, z, t) + ruido[n] - y);
      const X = cx + x * s * prof + z * s * .165, Y = cy - y * .62 * s * prof - z * s * .36;
      let f = corta((3 - Math.abs(x)) * 1.3) * corta((2.6 - Math.abs(z)) * 1.6) * (.25 + .2 * (y + .9)) * (1 - z * .12) * 1.35;
      f *= largo ? corta((X / L - .53) / .14) : .85 * corta(Y / 24) * corta((H - Y) / 24);
      dados[4 * n] = X / L * 2 - 1; dados[4 * n + 1] = 1 - Y / H * 2; dados[4 * n + 2] = corta((y + .6) / 1.8); dados[4 * n + 3] = corta(f);
    }
  }
}

const prog = gl.createProgram();
[[gl.VERTEX_SHADER, 'attribute vec4 p;uniform vec2 r;varying vec2 v;void main(){v=p.zw;gl_Position=vec4(p.xy,0,1);gl_PointSize=(r.x+p.z*r.y)*2.+1.;}'],
 [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(20.+v.x*150.,150.+v.x*95.,150.+v.x*75.)/255.,v.y*smoothstep(.5,.34,d));}']]
 .forEach(([tipo, fonte]) => { const o = gl.createShader(tipo); gl.shaderSource(o, fonte); gl.compileShader(o); gl.attachShader(prog, o); });
gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, dados.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); gl.useProgram(prog);
gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
const raio = gl.getUniformLocation(prog, 'r');
gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

function mede() {
  const q = tela.getBoundingClientRect(); L = q.width; H = q.height; dpr = Math.min(devicePixelRatio || 1, 2);
  largo = innerWidth >= 1000;
  tela.width = Math.round(L * dpr); tela.height = Math.round(H * dpr); gl.viewport(0, 0, tela.width, tela.height);
  gl.uniform2f(raio, (largo ? 1.25 : L > 600 ? 1.1 : .8) * dpr, (largo ? 1.1 : L > 600 ? .9 : .6) * dpr);
}
function desenha(t) {
  posiciona(t); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dados);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, T);
}

let tempo = 0, antes = 0, visivel = true;
new ResizeObserver(() => { mede(); desenha(tempo); }).observe(tela);
mede();
if (parado) { for (let i = 0; i < 1500; i++) treina(0); solto = 0; erro = 0; desenha(0); }
else {
  new IntersectionObserver(e => visivel = e[0].isIntersecting).observe(tela);
  requestAnimationFrame(function quadro(agora) {
    requestAnimationFrame(quadro);
    if (!visivel || agora - antes < 30) return;                        // ~30 quadros por segundo poupam bateria
    tempo += Math.min(.05, (agora - antes) / 1000); antes = agora;
    for (let i = 0; i < 5; i++) treina(tempo);
    desenha(tempo);
  });
}
window.rede = {get erro() { return erro; }, get passo() { return passo; }};
})();
