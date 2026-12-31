# Écrit les programmes graphiques (GLSL ES 1.00) : le réseau entraîné et les effets. Même texte pour Android et pour le test.
import numpy as np,json,os
d=np.load('p.npz');N=len(d.files)//2;f=lambda x:('%.4f'%x)
HEAD='precision highp float;\nvarying vec2 v;\n'
S={}
S['PACK']=HEAD+'''uniform sampler2D t0;
uniform vec2 px;
float y(float a, float b) { return dot(texture2D(t0, v + vec2(a, b) * px).rgb, vec3(0.299, 0.587, 0.114)); }
void main() { gl_FragColor = vec4(y(-0.5, 0.5), y(0.5, 0.5), y(-0.5, -0.5), y(0.5, -0.5)); }'''
net=[]
for l in range(N):
    w,b=d[f'w{l}'],d[f'b{l}'];ni,no=w.shape[2]//4,w.shape[3]//4;last=l==N-1
    for o in range(no):
        s=HEAD+''.join(f'uniform sampler2D t{k};\n' for k in range(ni))+'uniform vec2 px;\nvoid main() {\n  vec4 r = vec4('+', '.join(f(x+(.5 if last else 0)) for x in b[o*4:o*4+4])+');\n'
        for i in range(3):
            for j in range(3):
                for k in range(ni):
                    m=w[i,j,k*4:k*4+4,o*4:o*4+4]
                    s+=f'  r += mat4({", ".join(f(x) for x in m.reshape(-1))}) * texture2D(t{k}, v + vec2({j-1}.0, {1-i}.0) * px);\n'
        net.append({'layer':l,'out':o,'src':s+'  gl_FragColor = clamp(r, 0.0, 1.0);\n}'})
S['MERGE']=HEAD+'''uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec2 p = floor(v / px);
  vec2 c = mod(p, 2.0);
  vec4 r = texture2D(t1, v);
  float e = c.y > 0.5 ? (c.x < 0.5 ? r.x : r.y) : (c.x < 0.5 ? r.z : r.w);
  gl_FragColor = vec4(clamp(texture2D(t0, v).rgb + (e - 0.502) * 0.5, 0.0, 1.0), 1.0);
}'''
S['SCREEN']=HEAD+'''uniform sampler2D t0;
uniform vec2 px;
void main() {
  vec2 p = v / px - 0.5, i = floor(p), f = p - i;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 m = w1 + w2, a = (i - 0.5) * px, b = (i + 0.5 + w2 / m) * px, c = (i + 2.5) * px;
  vec3 r = texture2D(t0, vec2(b.x, b.y)).rgb * m.x * m.y + texture2D(t0, vec2(a.x, b.y)).rgb * w0.x * m.y + texture2D(t0, vec2(c.x, b.y)).rgb * w3.x * m.y
    + texture2D(t0, vec2(b.x, a.y)).rgb * m.x * w0.y + texture2D(t0, vec2(b.x, c.y)).rgb * m.x * w3.y;
  float k = m.x * m.y + (w0.x + w3.x) * m.y + m.x * (w0.y + w3.y);
  gl_FragColor = vec4(clamp(r / k, 0.0, 1.0), 1.0);
}'''
# Effets : q = position à l'endroit (0 à 1, y vers le haut), quelle que soit la rotation du téléphone
FX=HEAD+'''uniform sampler2D t0;
uniform vec2 px;
uniform float time;
uniform float ratio;
uniform mat2 down;
uniform mat2 up;
vec3 at(vec2 q) { return texture2D(t0, down * (q - 0.5) + 0.5).rgb; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float rnd(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
vec3 sat(vec3 c, float k) { return mix(vec3(lum(c)), c, k); }
float edge(vec2 s) {
  float a = lum(texture2D(t0, v + vec2(-s.x, -s.y)).rgb), b = lum(texture2D(t0, v + vec2(0.0, -s.y)).rgb), c = lum(texture2D(t0, v + vec2(s.x, -s.y)).rgb);
  float d = lum(texture2D(t0, v + vec2(-s.x, 0.0)).rgb), e = lum(texture2D(t0, v + vec2(s.x, 0.0)).rgb);
  float f = lum(texture2D(t0, v + vec2(-s.x, s.y)).rgb), g = lum(texture2D(t0, v + vec2(0.0, s.y)).rgb), h = lum(texture2D(t0, v + s).rgb);
  return length(vec2(c + 2.0 * e + h - a - 2.0 * d - f, f + 2.0 * g + h - a - 2.0 * b - c));
}
void main() {
  vec2 q = up * (v - 0.5) + 0.5;
  vec3 c = texture2D(t0, v).rgb;
%s
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}'''
E={}
E['douceur']='''  vec3 s = c * 1.5; float w = 1.5;
  for (int i = 0; i < 14; i++) {
    float a = float(i) * 2.39996, r = sqrt(float(i) + 0.5) * 2.1;
    vec3 n = texture2D(t0, v + vec2(cos(a), sin(a)) * r * px * max(1.0, 1.0 / (min(1.0 / px.x, 1.0 / px.y) * 0.0) * 0.0 + min(1.0 / px.x, 1.0 / px.y) / 480.0)).rgb;
    float k = max(0.0, 1.0 - 9.0 * abs(lum(n) - lum(c))); s += n * k; w += k;
  }
  float skin = smoothstep(0.02, 0.12, c.r - c.b) * smoothstep(0.0, 0.05, c.r - c.g + 0.02);
  c = mix(c, s / w, 0.35 + 0.5 * skin); c = pow(c, vec3(0.92)) * 1.02;'''.replace("max(1.0, 1.0 / (min(1.0 / px.x, 1.0 / px.y) * 0.0) * 0.0 + min(1.0 / px.x, 1.0 / px.y) / 480.0)","max(1.0, min(1.0 / px.x, 1.0 / px.y) / 480.0)")
E['lumiere']='''  float l = lum(c); vec3 b = pow(c, vec3(0.58)); c = sat(mix(b, c, smoothstep(0.45, 0.95, l)), 1.12);'''
E['chaud']='''  c = sat(c * vec3(1.10, 1.01, 0.86) + vec3(0.02, 0.008, 0.0), 1.12);'''
E['froid']='''  c = sat(c * vec3(0.88, 1.0, 1.14) + vec3(0.0, 0.006, 0.02), 1.05);'''
E['noirblanc']='''  float l = lum(c); c = vec3(mix(l, smoothstep(0.03, 0.97, l), 0.75));'''
E['retro']='''  float l = lum(c); vec3 s = vec3(l * 1.08 + 0.05, l * 0.90 + 0.035, l * 0.68 + 0.03); c = mix(c, s, 0.78);
  c += (rnd(floor(q * vec2(300.0, 300.0 * ratio)) + floor(time * 12.0)) - 0.5) * 0.09; c *= 1.0 - 0.62 * pow(length(q - 0.5) * 1.25, 3.0);'''
E['neon']='''  float e = smoothstep(0.12, 0.75, edge(px * max(1.0, min(1.0 / px.x, 1.0 / px.y) / 400.0)) * 1.6);
  vec3 n = 0.55 + 0.45 * cos(6.2831 * (q.y * 0.7 + q.x * 0.4 + time * 0.12) + vec3(0.0, 2.1, 4.2)); c = c * 0.22 + n * e * 1.25;'''
E['bd']='''  float e = edge(px * max(1.0, min(1.0 / px.x, 1.0 / px.y) / 480.0)); vec3 s = sat(pow(c, vec3(0.85)), 1.45); c = floor(s * 5.0 + 0.5) / 5.0; c *= 1.0 - smoothstep(0.35, 0.75, e);'''
E['pixels']='''  vec2 g = vec2(54.0, floor(54.0 * ratio)); vec2 k = (floor(q * g) + 0.5) / g; vec2 z = 0.25 / g; c = (at(k + z) + at(k - z) + at(k + vec2(z.x, -z.y)) + at(k + vec2(-z.x, z.y))) * 0.25; c = sat(c, 1.15);'''
E['miroir']='''  c = at(vec2(q.x < 0.5 ? q.x : 1.0 - q.x, q.y));'''
E['flou']='''  float d = smoothstep(0.24, 0.52, length((q - vec2(0.5, 0.48)) * vec2(1.0, 0.72)));
  if (d > 0.01) { vec3 s = c; float w = 1.0; float k = min(1.0 / px.x, 1.0 / px.y) / 360.0 * 3.4 * d;
    for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996; s += texture2D(t0, v + vec2(cos(a), sin(a)) * sqrt(float(i) + 0.5) * px * k).rgb; w += 1.0; } c = s / w; }'''
E['neige']='''  c = c * vec3(0.95, 0.99, 1.05);
  for (int i = 0; i < 4; i++) { float n = float(i), z = 7.0 + n * 4.0; vec2 p = vec2(q.x, q.y * ratio) * z + vec2(sin(time * 0.5 + n) * 0.5 + n * 3.7, time * (1.1 + n * 0.25)); vec2 g = floor(p); vec2 o = vec2(rnd(g + n), rnd(g + 7.1 + n)) * 0.6 + 0.2;
    c = mix(c, vec3(1.0), smoothstep(0.17, 0.05, length(fract(p) - o)) * step(0.45, rnd(g + 3.3)) * (0.95 - n * 0.14)); }'''
E['etoiles']='''  c = sat(c, 1.1);
  for (int i = 0; i < 3; i++) { float n = float(i), z = 5.0 + n * 3.0; vec2 p = vec2(q.x, q.y * ratio) * z + n * 5.3; vec2 g = floor(p); vec2 d = abs(fract(p) - (vec2(rnd(g + n), rnd(g + 4.7)) * 0.5 + 0.25)); float r = rnd(g + 9.1 + n);
    float w = pow(max(0.0, sin(time * (1.4 + r * 2.0) + r * 30.0)), 3.0) * step(0.5, r); float s = 0.016 / (d.x * d.y * 26.0 + 0.012) * smoothstep(0.24, 0.0, max(d.x, d.y)); c += mix(vec3(1.0, 0.85, 0.45), vec3(1.0), 0.4) * min(s, 1.0) * w; }'''
E['coeurs']='''  c = mix(c, c * vec3(1.06, 0.95, 1.0), 0.8);
  for (int i = 0; i < 3; i++) { float n = float(i), z = 4.0 + n * 2.0; vec2 p = vec2(q.x + sin(time * 0.8 + n * 2.0) * 0.03, q.y * ratio) * z + vec2(n * 2.7, -time * (0.75 + n * 0.2)); vec2 g = floor(p); float r = rnd(g + 5.0 + n);
    vec2 h = (fract(p) - (vec2(rnd(g + n), rnd(g + 2.9)) * 0.4 + 0.3)) * (4.6 + r * 2.0); h.y -= 0.1; float a = abs(h.x); float k = h.y - 0.62 * sqrt(a) ; float s = smoothstep(1.0, 0.86, h.x * h.x + k * k * 1.15 + 0.0);
    c = mix(c, mix(vec3(1.0, 0.24, 0.42), vec3(1.0, 0.55, 0.72), r), s * step(0.52, r) * 0.9); }'''
E['arcenciel']='''  vec3 r = 0.5 + 0.5 * cos(6.2831 * (q.x * 0.6 + q.y * 0.5 - time * 0.1) + vec3(0.0, 2.1, 4.2)); c = mix(c, 1.0 - (1.0 - c) * (1.0 - r * 0.62), 0.75);'''
fx={k:FX%b for k,b in E.items()}
json.dump({'S':S,'net':net,'fx':fx},open('shaders.json','w'))
q='"""';K='package expo.modules.vyneximage\n\n// Fichier écrit par outils/ia/gen.py : ne pas modifier à la main.\n/** Petit réseau de neurones entraîné pour Vynex, et effets des appels. */\ninternal object Shaders {\n'
for k,s in S.items(): K+=f'  const val {k} = {q}{s}{q}\n\n'
K+='  /** Couches du réseau, dans l\'ordre. Chaque texte calcule quatre valeurs par point. */\n  val NET: List<List<String>> = listOf(\n'
for l in range(N): K+='    listOf(\n'+''.join(f'      {q}{n["src"]}{q},\n' for n in net if n['layer']==l)+'    ),\n'
K+='  )\n\n  val EFFECTS: Map<String, String> = mapOf(\n'+''.join(f'    "{k}" to {q}{s}{q},\n' for k,s in fx.items())+'  )\n}\n'
assert '$' not in K
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../apps/mobile/modules/vynex-image/android/src/main/java/expo/modules/vyneximage/Shaders.kt'),'w').write(K);print(len(K),len(net),list(fx))
