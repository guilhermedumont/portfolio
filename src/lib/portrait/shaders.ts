/** Espaço, câmera e campo de dissolução: iguais para todos os programas. */
const COMMON = /* glsl */ `#version 300 es
precision highp float;

uniform vec4 uRect;    // retrato na tela, em px CSS: x, y, largura, altura
uniform vec2 uView;    // tamanho do canvas, em px CSS
uniform float uTime;
uniform vec2 uTilt;    // rotação da cena, em radianos: yaw, pitch
uniform vec3 uCursor;  // x, y no espaço do retrato e intensidade
uniform float uReveal; // 0..1, entrada
uniform float uBurst;  // 0..1, rolagem
uniform sampler2D uPhoto;

const float CAMERA = 2.1;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Relevo aproximado da foto: cabeça, nariz, testa e peito.
float relief(vec2 uv) {
  vec2 head = (uv - vec2(.505, .4)) / vec2(.2, .31);
  vec2 nose = (uv - vec2(.513, .475)) / vec2(.032, .07);
  vec2 chest = (uv - vec2(.5, 1.)) / vec2(.42, .3);
  return .2 * exp(-dot(head, head) * .75)
       + .032 * exp(-dot(nose, nose))
       + .07 * exp(-dot(chest, chest)) - .08;
}

vec3 rotateScene(vec3 p, vec2 tilt) {
  float a = tilt.x, b = tilt.y;
  p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
  p.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.yz;
  return p;
}

// Mundo para tela, em px CSS. z devolve a escala da perspectiva.
// A foto usa tilt zero: só o que está em volta dela gira com o mouse.
vec3 project(vec3 p, vec2 tilt) {
  p = rotateScene(p, tilt);
  float depth = CAMERA - uBurst * uBurst * 1.5 - p.z;
  float scale = CAMERA / max(depth, .02);
  vec2 center = uRect.xy + uRect.zw * .5;
  // A câmera avança mirando o rosto, não o centro da foto.
  center.y += (uView.y * .5 - (uRect.y + uRect.w * .42)) * uBurst;
  vec2 focus = vec2(0., .08) * uBurst;
  return vec3(center + (p.xy - focus) * vec2(1, -1) * scale * uRect.z - vec2(0., focus.y * uRect.z),
              depth < .06 ? 0. : scale);
}

vec2 cursorPx() { return uRect.xy + uCursor.xy * uRect.zw; }

// Redemoinho em volta do cursor, mais forte quanto mais rápido ele se move.
vec2 stir(vec2 screen, float amount) {
  vec2 d = (screen - cursorPx()) / uRect.z;
  float force = exp(-dot(d, d) * 38.) * (.15 + uCursor.z * .85) * amount;
  vec2 away = d / (length(d) + .001);
  return screen + (away * .012 + vec2(-away.y, away.x) * .03) * force * uRect.z;
}

vec4 toClip(vec2 screen) {
  vec2 c = screen / uView * 2. - 1.;
  return vec4(c.x, -c.y, 0, 1);
}

// 1 no contorno do recorte, 0 no miolo. Usa o alfa borrado como distância.
float contour(vec2 uv) {
  float lod = log2(float(textureSize(uPhoto, 0).x) * .024);
  float r = .016;
  float inside = textureLod(uPhoto, uv + vec2(r, r), lod).a + textureLod(uPhoto, uv + vec2(-r, r), lod).a
               + textureLod(uPhoto, uv + vec2(r, -r), lod).a + textureLod(uPhoto, uv + vec2(-r, -r), lod).a;
  return smoothstep(.97, .62, inside * .25);
}

// Luz azul atrás da cabeça; p é relativo ao centro dela. Também tinge o contorno da foto.
vec3 backlight(vec2 p, float fog) {
  return vec3(.03, .2, .95) * exp(-dot(p, p) * 7.) * (.45 + fog * .5)
       + vec3(.12, .46, 1.) * exp(-dot(p, p) * 26.) * .5;
}

// Pele: rosto, orelhas e pescoço nunca se desfazem. Mesma área em particles.ts.
float skin(vec2 uv) {
  return smoothstep(.28, .37, uv.y) * smoothstep(.72, .65, uv.y)
       * smoothstep(.2, .27, uv.x) * smoothstep(.82, .75, uv.x);
}

// Quanto a foto se desfaz: só na entrada e na rolagem. Em repouso o contorno fica
// intacto, e o mouse nunca mexe nele: qualquer mordida ali parece recorte malfeito.
float erosion(vec2 uv) {
  float rough = (noise(uv * 9.) - .5) * .17 + (noise(uv * 24.) - .5) * .08;
  float progress = (1. - uReveal) * 1.1 + uBurst * 1.5;
  return -.3 + rough * smoothstep(0., .1, progress) + progress;
}

// De onde as partículas nascem: atrás do contorno do cabelo e dos ombros.
// O cursor solta mais delas por perto.
float dissolve(vec2 uv) {
  float edge = contour(uv) * (1. - skin(uv));
  float d = mix(-.2, mix(.045, .075, smoothstep(.7, .3, uv.x)), edge);
  d += (noise(uv * 9. + vec2(0., uTime * .12)) - .5) * .17 * edge;
  d += (noise(uv * 24. - uTime * .08) - .5) * .08 * edge;
  vec2 c = uv - uCursor.xy;
  d += uCursor.z * .42 * edge * exp(-dot(c, c) * 30.);
  return d + (1. - uReveal) * 1.1 + uBurst * 1.5;
}
`

/* ---------- Fundo: névoa e feixes, em baixa resolução ---------- */

export const lightVertex = /* glsl */ `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition;
  gl_Position = vec4(aPosition.x * 2. - 1., 1. - aPosition.y * 2., 0, 1);
}`

export const lightFragment = /* glsl */ `${COMMON}
in vec2 vUv;
out vec4 outColor;

float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
    a *= .5;
  }
  return v;
}

void main() {
  vec2 px = vUv * uView;
  vec2 drift = uTilt * vec2(110., 80.);
  vec2 head = uRect.xy + uRect.zw * vec2(.5, .4);
  vec2 p = (px - head - drift * .5) / uRect.z;
  vec2 c = (px - cursorPx()) / uRect.z;
  float cursorGlow = exp(-dot(c, c) * 16.);

  // Nebulosa: névoa dobrada sobre si mesma, que o cursor empurra e acende.
  vec2 q = p * 1.7 - c * cursorGlow * (.25 + uCursor.z * .6);
  vec2 warp = vec2(fbm(q + uTime * .025), fbm(q + 5.2 - uTime * .02));
  float cloud = fbm(q * 1.3 + warp * 2.4);
  float fog = smoothstep(.28, .78, cloud);
  float veins = pow(1. - abs(cloud * 2. - 1.), 9.);

  // Feixes vindos do alto; a origem segue o mouse de leve.
  vec2 fromSource = p - vec2(.12 + uTilt.x * .9, -.62);
  float angle = atan(fromSource.x, fromSource.y);
  float reach = length(fromSource);
  float beams = noise(vec2(angle * 7. + uTime * .05, 3.)) * noise(vec2(angle * 17. - uTime * .08, 9.));
  beams = smoothstep(.12, .75, beams) * exp(-reach * 1.15) * smoothstep(1.5, .1, abs(angle));

  vec3 color = backlight(p, fog) * .85 + vec3(.14, .42, 1.) * beams * (.35 + fog * .8);
  color += vec3(.015, .09, .42) * fog * fog * .32 + vec3(.05, .26, .9) * veins * .12;
  color += vec3(.05, .3, 1.) * cursorGlow * (.1 + fog * .3) * (.55 + uCursor.z);

  outColor = vec4(sqrt(max(color, 0.) * .5), 1.); // raiz: menos faixas nos tons escuros
}`

/* ---------- Fundo: estrelas, planeta e granulação, nítidos por cima ---------- */

export const skyFragment = /* glsl */ `${COMMON}
uniform sampler2D uFog;
in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 px = vUv * uView;
  vec2 drift = uTilt * vec2(110., 80.);
  vec3 fogColor = texture(uFog, vec2(vUv.x, 1. - vUv.y)).rgb;
  vec3 color = fogColor * fogColor * 2.;

  // Estrelas em duas camadas de paralaxe.
  for (int i = 0; i < 2; i++) {
    float cell = i == 0 ? 46. : 78.;
    vec2 g = (px - drift * (i == 0 ? .12 : .3)) / cell;
    vec2 id = floor(g);
    float r = hash(id + float(i) * 31.);
    vec2 at = fract(g) - .5 - (vec2(hash(id + 7.), hash(id + 13.)) - .5) * .7;
    float star = exp(-dot(at, at) * cell * cell * .9) * step(.72, r);
    color += vec3(.55, .75, 1.) * star * (.35 + .45 * sin(uTime * (.5 + r) + r * 90.)) * (1. - fogColor.b * .5);
  }

  // Planeta: o horizonte aceso cruza a base, atrás dos ombros.
  float radius = max(1.5, uView.x / uRect.z * 1.05);
  vec2 center = vec2((uView.x * .5 - drift.x * .35) / uRect.z,
                     (uView.y * .8 - drift.y * .2 + uBurst * uView.y * .3) / uRect.z + radius);
  vec2 s = px / uRect.z - center;
  float height = length(s) - radius;
  float sun = exp(-pow(s.x - uTilt.x * 1.2, 2.) * 3.2);
  float body = smoothstep(.003, -.003, height);
  float air = exp(-max(height, 0.) * 13.) * (1. - body);
  float line = exp(-abs(height) * 230.);
  float surface = exp(height * 9.) * body * (.35 + .65 * noise(s * vec2(9., 40.)) * noise(s * vec2(23., 11.)) * 2.);
  color = mix(color, color * .1, body);
  color += vec3(.04, .27, 1.) * air * (.16 + sun * .55)
         + vec3(.6, .82, 1.) * line * (.12 + sun * .85)
         + vec3(.02, .15, .62) * surface * (.12 + sun * .6);

  // Vinheta: escurece as bordas para a luz se concentrar no centro.
  vec2 v = (px / uView - vec2(.5, .46)) * vec2(1.15, 1.05);
  color *= mix(1., .16, smoothstep(.12, .62, length(v)));
  color += vec3(.3, .6, 1.) * line * sun * .5;

  color *= mix(.35, 1., uReveal) * (1. - uBurst * .45);
  color += (hash(px + fract(uTime) * 91.) - .5) * .022;
  outColor = vec4(max(color, 0.), 0.);
}`

/* ---------- Foto com relevo e luz ---------- */

export const portraitVertex = /* glsl */ `${COMMON}
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition;
  gl_Position = toClip(project(vec3(aPosition.x - .5, .5 - aPosition.y, relief(aPosition)), vec2(0.)).xy);
}`

export const portraitFragment = /* glsl */ `${COMMON}
uniform vec3 uOrbitLight; // cometa do anel principal, no mundo
in vec2 vUv;
out vec4 outColor;

vec3 lightFrom(vec3 source, vec3 p, vec3 n, float falloff) {
  vec3 l = source - p;
  float d2 = dot(l, l);
  return vec3(.1, .4, 1.) * max(dot(n, normalize(l)), 0.) / (1. + d2 * falloff);
}

void main() {
  float d = erosion(vUv);
  float grain = hash(floor(vUv * 520.));
  float solid = 1. - smoothstep(-.05, .045, d + (grain - .5) * .1);
  vec4 photo = texture(uPhoto, vUv);
  if (photo.a < .004) discard;

  // Come a franja do recorte e deixa a borda macia, como desfoque de lente.
  float lodUnit = log2(float(textureSize(uPhoto, 0).x) / 1254.);
  float feather = smoothstep(.06, .5, textureLod(uPhoto, vUv, 1.2 + lodUnit).a);
  feather = mix(feather, 1., smoothstep(.9, 1., vUv.y));

  // Normal vinda do relevo, com detalhe da própria foto.
  vec2 e = vec2(.004, 0.);
  float luma = dot(photo.rgb, vec3(.3, .59, .11));
  float detailX = dot(texture(uPhoto, vUv + e).rgb, vec3(.33)) - dot(texture(uPhoto, vUv - e).rgb, vec3(.33));
  float detailY = dot(texture(uPhoto, vUv + e.yx).rgb, vec3(.33)) - dot(texture(uPhoto, vUv - e.yx).rgb, vec3(.33));
  float hx = (relief(vUv + e) - relief(vUv - e)) / (2. * e.x);
  float hy = (relief(vUv + e.yx) - relief(vUv - e.yx)) / (2. * e.x);
  vec3 n = normalize(vec3(-hx - detailX * 1.4, hy + detailY * 1.4, 1.));
  vec3 p = vec3(vUv.x - .5, .5 - vUv.y, relief(vUv));

  // Igualar o tom: menos magenta na pele, sombra azulada, volume nas laterais.
  vec3 graded = mix(vec3(luma), photo.rgb, .94) * vec3(.97, 1., 1.03);
  graded = mix(graded * vec3(.6, .84, 1.3), graded, smoothstep(.04, .42, luma));
  graded = graded * (.98 + graded * .75) * mix(.72, 1.1, smoothstep(.25, .95, n.z));

  vec3 albedo = photo.rgb * .85 + .03 * photo.a;
  vec3 color = graded;
  color += albedo * lightFrom(uOrbitLight, p, n, 7.) * 1.3;
  color += albedo * lightFrom(vec3(uCursor.x - .5, .5 - uCursor.y, .42), p, n, 14.) * 1.2;

  // Light wrap: a luz do fundo vaza para dentro, em duas larguras, sem traço.
  float nearEdge = 1. - smoothstep(.55, 1., textureLod(uPhoto, vUv, 4.6 + lodUnit).a);
  float wideEdge = 1. - smoothstep(.6, 1., textureLod(uPhoto, vUv, 6. + lodUnit).a);
  // O contorno do tecido e do cabelo recebe só o azul da cena, sem franja esverdeada.
  float fringe = max(nearEdge, wideEdge) * (1. - skin(vUv) * .75);
  color = mix(color, dot(color, vec3(.3, .59, .11)) * vec3(.45, .85, 2.1), min(fringe * 1.25, 1.));
  float fromAbove = smoothstep(1.05, .15, vUv.y);
  vec3 behind = backlight(vUv - vec2(.5, .4), .6) + vec3(.015, .07, .3);
  vec3 wrap = behind * (nearEdge * .75 + wideEdge * .5) * (.45 + luma * 1.6) * mix(.6, 1.15, fromAbove);
  color = 1. - (1. - min(color, 1.)) * (1. - min(wrap, .95));

  // A borda acende antes de virar partícula; o resto fica como um vulto azul.
  float ember = exp(-pow((d - .0) / .035, 2.)) * photo.a;
  vec3 ghost = vec3(.05, .24, .85) * pow(luma, .9) * 1.25 * exp(-max(d, 0.) * 5.) * (1. - uBurst);
  vec3 lit = color * solid + ghost * (1. - solid);
  lit += vec3(.1, .45, 1.) * ember * (.08 + luma * .7) * (.4 + grain * .8);
  float alpha = photo.a * mix(.55 * exp(-max(d, 0.) * 9.), 1., solid);

  float ground = 1. - smoothstep(.78, .99, vUv.y);
  // Os ombros saem do quadro da foto: some com o corte reto das laterais.
  ground *= smoothstep(0., .12, min(vUv.x, 1. - vUv.x));
  outColor = vec4(lit, alpha) * ground * feather;
}`

/* ---------- Partículas ---------- */

export const particleVertex = /* glsl */ `${COMMON}
uniform float uDpr;
in vec2 aHome;
in float aLuma;
in vec3 aSeed;
out vec4 vColor;
out float vSoft;

vec3 flow(vec3 p, float t) {
  return vec3(noise(p.yz * 4. + t), noise(p.zx * 4. + 17. - t), noise(p.xy * 4. + 31. + t)) - .5;
}

void main() {
  vec3 p;
  float alpha, size, tone;
  float loose = 1.;
  vSoft = 0.;

  if (aLuma < 0.) {
    // Poeira em todo o volume; algumas perto da câmera viram bokeh.
    p = vec3(aHome.x * 2.6 - 1.3, aHome.y * 1.5 - .75, aSeed.x * 2. - 1.1);
    p += flow(p * .5 + aSeed, uTime * .06) * .5;
    p.y = mod(p.y + uTime * .012 * (1. + aSeed.y) + .75, 1.5) - .75;
    float near = smoothstep(.45, .9, p.z);
    size = mix(1.6 + aSeed.y * 2., 9. + aSeed.y * 12., near);
    alpha = mix(.55, .1, near) * (.4 + .6 * sin(uTime * (.4 + aSeed.z) + aSeed.y * 40.));
    vSoft = near;
    tone = aSeed.z * .7;
  } else {
    p = vec3(aHome.x - .5, .5 - aHome.y, relief(aHome));
    float d = dissolve(aHome);
    loose = smoothstep(-.06, .05, d);
    if (loose < .004) { // presa na foto, invisível: não gasta mais nada
      gl_Position = vec4(2, 2, 2, 1);
      return;
    }
    float life = fract(uTime * (.03 + .05 * aSeed.x) + aSeed.y);
    float stays = step(aSeed.z, .16) * (1. - uBurst);

    // Parte das partículas segura a forma do rosto; o resto é levado embora.
    float travel = life * loose * (1. - stays) * (.14 + 1.05 * aSeed.x * aSeed.x);
    // Sai para o lado em que nasceu; o fluxo largo agrupa tudo em correntes.
    float outward = mix(-1., 1., smoothstep(.42, .6, aHome.x));
    vec3 wind = vec3(outward * (.55 + aSeed.y * .3), .5, -.15);
    vec3 current = flow(p * .55 + vec3(outward, 0., 0.), uTime * .07);
    vec3 turbulence = flow(p + aSeed * .12, uTime * .1);
    p += wind * travel + current * travel * 2.3 + turbulence * (travel * .7 + loose * .022);
    p += (aSeed - .5) * loose * .02;

    // Explosão da rolagem e montagem da entrada.
    vec3 out3 = normalize(p - vec3(0., .08, -.25) + (aSeed - .5) * .5);
    p += out3 * (uBurst * uBurst * uBurst * (.4 + aSeed.y * 1.9));
    float gather = pow(1. - uReveal, 2.);
    p += (out3 + turbulence * 2.) * gather * (.3 + aSeed.x * 1.1);

    tone = clamp(aLuma * 1.7 + aSeed.x * .12, 0., 1.);
    // Quem voa acende, mesmo saindo do cabelo ou do moletom escuros.
    tone = max(tone, (.42 + aSeed.y * .58) * loose * (1. - stays));
    float twinkle = .65 + .35 * sin(uTime * (1. + aSeed.y * 2.5) + aSeed.x * 60.);
    float fade = mix(smoothstep(0., .1, life) * (1. - smoothstep(.55, 1., life)), 1., max(stays, max(uBurst, 1. - uReveal)));
    alpha = loose * twinkle * fade * (.16 + .95 * tone);
    alpha *= 1. - smoothstep(.86, .99, aHome.y);
    alpha *= 1. - smoothstep(.62, 1., uBurst) * .75;
    // Brilho define o tamanho, para os traços do rosto continuarem lendo.
    size = 1.1 + tone * 2.3 + loose * (1. - stays) * aSeed.y * 1.6 + step(.985, aSeed.x) * 5.;
  }

  bool dust = aLuma < 0.;
  vec3 screen = project(p, dust ? uTilt : vec2(0.));
  screen.xy = stir(screen.xy, loose);
  // Perto do cursor as partículas acendem e crescem, sem abrir vazio.
  vec2 toCursor = (screen.xy - cursorPx()) / uRect.z;
  float lit = exp(-dot(toCursor, toCursor) * 45.) * uCursor.z;
  alpha *= 1. + lit * .45;
  size *= 1. + lit * .2;

  // Abre espaço para o menu e os textos da base continuarem legíveis.
  float row = screen.y / uView.y;
  float calm = max(smoothstep(.77, .87, row), smoothstep(.11, .05, row));
  alpha *= 1. - .85 * calm * (1. - uBurst);
  gl_Position = screen.z == 0. ? vec4(2, 2, 2, 1) : toClip(screen.xy);
  float unit = clamp(uRect.z / 900., .55, 1.5) * uDpr;
  float focus = min(screen.z, 5.);
  gl_PointSize = clamp(size * unit * focus * 1.7, 1.5, 90.);
  vSoft = max(vSoft, smoothstep(2., 5., focus));
  alpha *= mix(1., .3, smoothstep(1.6, 5., focus));

  vec3 color = mix(vec3(.03, .22, 1.), vec3(.2, .56, 1.), smoothstep(.1, .5, tone));
  color = mix(color, vec3(.82, .93, 1.), smoothstep(.5, 1., tone));
  vColor = vec4(color, max(alpha, 0.));
}`

export const particleFragment = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vColor;
in float vSoft;
out vec4 outColor;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float dot1 = exp(-r * r * 5.) * smoothstep(1., .7, r);
  float bokeh = smoothstep(1., .75, r) * (.45 + .4 * r);
  outColor = vec4(vColor.rgb * vColor.a * mix(dot1 * 1.25, bokeh, vSoft), 0.);
}`

/* ---------- Anéis de luz em órbita ---------- */

export const ringVertex = /* glsl */ `${COMMON}
uniform vec4 uRing;  // raio, inclinação x, inclinação z, fase
uniform float uSpeed;
in vec2 aStrip;      // ângulo 0..1, lado -1..1
out float vSide;
out float vTrail;
out float vDepth;

vec3 orbit(float turn) {
  float a = turn * 6.2831853;
  vec3 p = vec3(cos(a), 0., sin(a)) * uRing.x * (1. + uBurst * 1.4);
  p.yz = mat2(cos(uRing.y), sin(uRing.y), -sin(uRing.y), cos(uRing.y)) * p.yz;
  p.xy = mat2(cos(uRing.z), sin(uRing.z), -sin(uRing.z), cos(uRing.z)) * p.xy;
  return p + vec3(0., .06, 0.);
}

void main() {
  vec3 world = orbit(aStrip.x);
  vec3 here = project(world, uTilt);
  vec3 next = project(orbit(aStrip.x + .002), uTilt);
  vec2 along = normalize(next.xy - here.xy + 1e-5);
  // Cauda longa que termina na cabeça do cometa.
  vTrail = fract(aStrip.x - uTime * uSpeed - uRing.w);
  float width = (5. + 15. * pow(vTrail, 14.) * smoothstep(1., .975, vTrail)) * min(here.z, 3.) * clamp(uRect.z / 900., .6, 1.4);
  vSide = aStrip.y;
  vDepth = world.z;
  gl_Position = here.z == 0. ? vec4(2, 2, 2, 1) : toClip(here.xy + vec2(-along.y, along.x) * aStrip.y * width);
}`

export const ringFragment = /* glsl */ `${COMMON}
uniform float uFront;
in float vSide;
in float vTrail;
in float vDepth;
out vec4 outColor;
void main() {
  if ((vDepth > 0.) != (uFront > .5)) discard;
  float s = abs(vSide);
  float head = pow(vTrail, 14.) * smoothstep(1., .975, vTrail);
  float tail = pow(vTrail, 3.) * smoothstep(1., .975, vTrail);
  float edge = 1. - s;
  float coreLine = exp(-s * s * mix(160., 45., head)) * (.1 + tail * .8 + head);
  float glow = exp(-s * s * 7.) * edge * (tail * .16 + head * .6);
  vec3 color = mix(vec3(.12, .45, 1.), vec3(.88, .95, 1.), clamp(tail * .5 + head, 0., 1.)) * coreLine
             + vec3(.04, .28, 1.) * glow;
  color *= uReveal * (1. - uBurst) * mix(.65, 1., smoothstep(-.6, .6, vDepth));
  outColor = vec4(color, 0.);
}`

/* ---------- Cristais flutuando em volta ---------- */

export const crystalVertex = /* glsl */ `${COMMON}
in vec3 aPoint;
in vec3 aNormal;
in vec3 aCenter;
in vec3 aSpin; // fase, velocidade, tamanho
in vec3 aCorner;
out vec3 vCorner;
out vec3 vNormal;
out vec3 vWorld;
out float vNear;

mat3 turn(float a, float b) {
  float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  return mat3(ca, 0., -sa, sa * sb, cb, ca * sb, sa * cb, -sb, ca * cb);
}

void main() {
  vec3 center = aCenter;
  center.x *= min(1., uView.x / uRect.z * .68); // cabe em telas estreitas
  center.y += sin(uTime * .3 + aSpin.x) * .018;
  center *= 1. + uBurst * uBurst * 1.2 + pow(1. - uReveal, 2.) * .8;

  // O cursor afasta e acelera o cristal.
  vec3 middle = project(center, uTilt);
  vec2 pushed = stir(middle.xy, 1.4);
  vec2 d = (middle.xy - cursorPx()) / uRect.z;
  vNear = exp(-dot(d, d) * 14.);

  float a = uTime * aSpin.y + aSpin.x + vNear * 1.6;
  mat3 m = turn(a, a * .7 + aSpin.x);
  vCorner = aCorner;
  vNormal = m * aNormal;
  vWorld = center + m * aPoint * aSpin.z;
  vec3 screen = project(vWorld, uTilt);
  gl_Position = screen.z == 0. ? vec4(2, 2, 2, 1) : toClip(screen.xy + pushed - middle.xy);
}`

export const crystalFragment = /* glsl */ `${COMMON}
in vec3 vNormal;
in vec3 vWorld;
in vec3 vCorner;
in float vNear;
out vec4 outColor;
void main() {
  // Vidro: as faces de trás aparecem através das da frente, mais fracas.
  vec3 n = normalize(vNormal);
  float front = step(0., n.z);
  n *= sign(n.z + .0001);
  vec3 toHead = normalize(vec3(0., .1, -.1) - vWorld);
  float glow = max(dot(n, toHead), 0.);
  float spark = pow(max(dot(n, normalize(vec3(-.35, .6, .72))), 0.), 30.);
  float fresnel = pow(1. - abs(n.z), 2.);

  // Arestas finas e acesas; o brilho corre de um canto ao outro da face.
  vec3 w = fwidth(vCorner);
  vec3 e = smoothstep(vec3(0.), w * 1.6, vCorner);
  float edge = 1. - min(e.x, min(e.y, e.z));
  float sheen = pow(vCorner.x, 1.5) * .8 + .15;

  vec3 color = vec3(.03, .22, 1.) * (.12 + glow * 1.1 + fresnel * .8 + vNear * .5) * sheen
             + vec3(.55, .78, 1.) * spark * sheen * .7
             + vec3(.25, .58, 1.) * edge * (.1 + glow * .35 + vNear * .5) * mix(.35, 1., front);
  float visible = uReveal * (1. - uBurst) * mix(.4, 1., front);
  float alpha = .55 * front;
  outColor = vec4(color + vec3(.004, .016, .07) * alpha, alpha) * visible;
}`

/* ---------- Rastro de faíscas do mouse ---------- */

export const trailVertex = /* glsl */ `${COMMON}
uniform float uDpr;
in vec2 aStart;  // px CSS
in vec2 aSpeed;  // px por segundo
in vec2 aLife;   // nascimento, valor aleatório
out vec4 vColor;
out float vSoft;
void main() {
  float age = (uTime - aLife.x) / (.9 + aLife.y * 1.5);
  if (age < 0. || age > 1.) { gl_Position = vec4(2, 2, 2, 1); return; }
  float t = uTime - aLife.x;
  vec2 p = aStart + aSpeed * (1. - exp(-t * 2.2)) / 2.2;
  vec2 swirl = vec2(noise(p * .009 + uTime * .3), noise(p * .009 + 50. - uTime * .3)) - .5;
  p += swirl * 130. * t + vec2(0., -14.) * t * t;
  gl_Position = toClip(p);
  float big = step(.93, aLife.y);
  gl_PointSize = (2.6 + aLife.y * 4.5 + big * 14.) * (1. - age * .6) * uDpr;
  vSoft = big;
  float alpha = smoothstep(0., .06, age) * pow(1. - age, 1.6) * mix(.95, .2, big);
  vColor = vec4(mix(vec3(.75, .9, 1.), vec3(.05, .3, 1.), smoothstep(0., .55, age)), alpha);
}`
