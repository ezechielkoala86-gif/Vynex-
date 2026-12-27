package expo.modules.vyneximage

// Fichier écrit par outils/ia/gen.py : ne pas modifier à la main.
/** Petit réseau de neurones entraîné pour Vynex, et effets des appels. */
internal object Shaders {
  const val PACK = """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform vec2 px;
float y(float a, float b) { return dot(texture2D(t0, v + vec2(a, b) * px).rgb, vec3(0.299, 0.587, 0.114)); }
void main() { gl_FragColor = vec4(y(-0.5, 0.5), y(0.5, 0.5), y(-0.5, -0.5), y(0.5, -0.5)); }"""

  const val MERGE = """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec2 p = floor(v / px);
  vec2 c = mod(p, 2.0);
  vec4 r = texture2D(t1, v);
  float e = c.y > 0.5 ? (c.x < 0.5 ? r.x : r.y) : (c.x < 0.5 ? r.z : r.w);
  gl_FragColor = vec4(clamp(texture2D(t0, v).rgb + (e - 0.502) * 0.5, 0.0, 1.0), 1.0);
}"""

  const val SCREEN = """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform vec2 px;
void main() {
  vec2 p = v / px - 0.5, i = floor(p), f = p - i;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 m = w1 + w2, a = (i - 0.5) * px, b = (i + 0.5 + w2 / m) * px, c = (i + 2.5) * px;
  vec3 r = texture2D(t0, vec2(b.x, b.y)).rgb * m.x * m.y + texture2D(t0, vec2(a.x, b.y)).rgb * w0.x * m.y + texture2D(t0, vec2(c.x, b.y)).rgb * w3.x * m.y
    + texture2D(t0, vec2(b.x, a.y)).rgb * m.x * w0.y + texture2D(t0, vec2(b.x, c.y)).rgb * m.x * w3.y;
  float k = m.x * m.y + (w0.x + w3.x) * m.y + m.x * (w0.y + w3.y);
  gl_FragColor = vec4(clamp(r / k, 0.0, 1.0), 1.0);
}"""

  /** Couches du réseau, dans l'ordre. Chaque texte calcule quatre valeurs par point. */
  val NET: List<List<String>> = listOf(
    listOf(
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.2249, 0.2127, 0.3907, 0.2767);
  r += mat4(-0.0242, 0.0951, 0.0662, -0.1540, -0.0903, -0.1822, 0.0663, 0.0868, -0.1418, -0.0468, -0.0062, 0.2633, -0.0531, 0.0953, 0.0191, -0.1093) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(0.0733, 0.0669, 0.2827, 0.1001, -0.1861, 0.2075, 0.0865, 0.1933, 0.4503, 0.5032, 0.3515, -0.2812, -0.1371, 0.3518, -0.2775, -0.1809) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(0.1022, -0.2336, 0.1915, 0.4740, 0.2036, -0.1192, 0.1353, -0.3421, -0.2152, -0.1514, 0.1619, -0.1659, -0.1728, 0.2011, -0.0923, 0.2311) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.0889, -0.1011, -0.3332, -0.0802, -0.1008, -0.3197, -0.1788, 0.3125, -0.0392, 0.1370, 0.5377, -0.3854, -0.0853, 0.0540, 0.3094, -0.2158) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.1996, -0.2930, -0.1575, 0.0519, 0.4933, 0.0982, -0.6588, 0.1947, 0.2374, -0.1320, -0.2185, 0.0228, 0.0071, 0.0647, -0.0589, -0.2830) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(0.1105, -0.1679, 0.0151, 0.0312, 0.5544, 0.1279, 0.2390, -0.0501, -0.4145, 0.2439, -0.3221, 0.0530, -0.1211, -0.0351, 0.1736, 0.1061) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0771, 0.0302, 0.0827, 0.1266, -0.2656, -0.0340, -0.3497, 0.1516, -0.2907, 0.2526, -0.0122, 0.2735, 0.0383, -0.0546, -0.1316, 0.6082) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.0547, 0.2733, 0.1993, -0.2226, 0.2200, 0.4464, 0.0373, -0.3815, 0.2697, -0.2236, 0.0696, -0.3622, -0.0265, -0.2487, 0.1232, -0.1068) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.2383, 0.0539, -0.0745, 0.5361, 0.0895, 0.0423, -0.0031, -0.0163, 0.0314, -0.1545, -0.0906, -0.0449, 0.0325, 0.0254, 0.0330, -0.0515) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.4354, 0.2932, 0.4122, 0.3765);
  r += mat4(0.0982, -0.0380, 0.1214, 0.0545, -0.3568, -0.0278, -0.0578, -0.0670, 0.1065, 0.1101, 0.1887, 0.0988, 0.0097, 0.0343, 0.0338, -0.0372) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.1154, 0.1516, -0.0201, 0.0597, 0.1029, 0.0402, -0.0033, 0.0053, 0.0206, 0.1984, -0.4241, 0.1788, -0.1615, -0.3430, 0.5318, -0.0817) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(0.1360, -0.4848, -0.1247, -0.1164, 0.0459, 0.1508, -0.0114, 0.1061, -0.4659, -0.0622, 0.1608, 0.2490, -0.3233, -0.2062, -0.1788, 0.2652) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(0.1099, -0.0258, 0.0912, -0.1432, -0.6055, 0.0864, -0.1944, -0.0456, 0.2376, 0.0370, 0.0419, 0.1050, -0.0274, -0.1691, 0.1125, 0.0800) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.0005, 0.4656, -0.2290, 0.4772, -0.0131, 0.1384, 0.2737, -0.0577, -0.2252, 0.4224, -0.0773, -0.0087, 0.0118, 0.1431, -0.5225, -0.8104) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(0.3963, -0.1688, 0.0103, -0.5643, 0.0577, 0.0028, 0.2871, -0.0816, 0.0947, -0.1861, -0.1425, 0.0657, 0.2031, -0.0902, -0.4131, -0.3021) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(-0.3051, -0.1344, -0.0354, -0.0579, 0.0956, -0.1801, 0.3492, 0.0370, -0.0068, 0.1833, 0.0258, 0.0974, -0.1331, -0.4551, -0.0078, 0.0646) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.1667, -0.4666, -0.2160, -0.2104, -0.3848, -0.4019, -0.4728, -0.1523, 0.2238, -0.1532, -0.0511, 0.3702, 0.2137, -0.4716, 0.3800, 0.1477) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.1360, -0.0775, 0.1440, 0.2538, -0.0884, -0.1605, 0.4898, 0.3408, 0.0491, -0.1874, 0.0199, 0.2886, -0.3572, 0.1228, -0.1698, -0.3683) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
    ),
    listOf(
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.2809, 0.3362, 0.3440, 0.2474);
  r += mat4(0.0319, -0.0250, -0.1534, -0.3217, 0.0856, 0.0707, -0.1656, 0.1538, 0.0259, -0.0689, 0.0117, -0.1195, 0.1291, -0.0791, 0.2031, 0.0295) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.0235, -0.0412, -0.0687, -0.0605, -0.0161, 0.0716, 0.0748, -0.0624, 0.0906, -0.0287, 0.2343, 0.0212, 0.0583, 0.0031, 0.0035, 0.1573) * texture2D(t1, v + vec2(-1.0, 1.0) * px);
  r += mat4(0.0740, -0.2141, 0.2776, -0.1053, -0.0697, 0.4315, 0.1929, 0.0459, -0.0900, -0.1232, 0.1618, -0.0963, 0.0384, 0.0053, 0.0687, 0.1439) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(0.0772, -0.0335, -0.0556, -0.1728, 0.0676, -0.1076, 0.1372, -0.0844, -0.0707, -0.0580, -0.1351, 0.0322, -0.0342, -0.1563, 0.0372, 0.0137) * texture2D(t1, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.0519, 0.0084, 0.2020, -0.0467, 0.1157, 0.1192, -0.1556, -0.0435, 0.0005, -0.1064, 0.0915, 0.2186, 0.0286, 0.1459, 0.1638, 0.1094) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(0.1684, 0.0597, 0.1789, -0.0923, 0.0402, 0.0290, 0.0513, 0.0198, -0.0036, 0.1680, -0.0012, 0.0636, 0.0020, 0.1729, 0.0571, 0.1819) * texture2D(t1, v + vec2(1.0, 1.0) * px);
  r += mat4(0.1055, 0.2679, -0.0278, 0.1805, 0.1964, -0.0673, -0.0821, 0.1001, 0.0198, 0.0891, -0.1324, -0.2512, -0.0329, 0.2789, 0.0224, 0.0348) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.0255, 0.0579, 0.2623, -0.0891, 0.2015, -0.0792, -0.0540, -0.0562, 0.0165, 0.3266, 0.1588, 0.1641, -0.2726, 0.1406, -0.1580, -0.2747) * texture2D(t1, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.1070, 0.1610, 0.0360, -0.0986, 0.0128, 0.1023, -0.1713, -0.1026, -0.3056, -0.1131, 0.0417, 0.2604, 0.0837, 0.0061, 0.1620, -0.0893) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(0.2668, -0.0786, 0.0574, -0.2366, -0.1482, 0.2033, -0.1110, 0.2631, -0.0824, 0.1317, 0.1251, -0.0457, 0.0289, -0.2179, -0.0020, 0.6928) * texture2D(t1, v + vec2(0.0, 0.0) * px);
  r += mat4(-0.3147, 0.0426, 0.0758, -0.1205, -0.3521, -0.0939, 0.1116, 0.1477, -0.0641, -0.4611, 0.0040, -0.2822, 0.1755, 0.3267, 0.1205, 0.1312) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(0.2099, 0.1155, -0.0169, -0.1721, -0.0258, 0.0286, -0.0557, 0.0237, 0.2245, -0.1109, -0.0113, 0.0510, -0.0712, 0.1783, 0.0047, 0.0775) * texture2D(t1, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0622, 0.1033, -0.1352, 0.2459, 0.0450, -0.0230, 0.2647, 0.0342, 0.0635, -0.0632, 0.0513, -0.1163, -0.0656, 0.1088, 0.0109, -0.0088) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(0.0609, -0.0141, 0.1502, -0.2296, 0.2042, -0.0087, 0.0194, -0.0928, 0.0004, 0.0975, 0.2039, 0.2008, 0.2109, -0.3078, 0.0104, -0.0315) * texture2D(t1, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.2319, -0.1707, -0.1506, -0.0386, 0.0225, -0.3486, -0.0751, -0.4729, 0.3671, -0.1826, 0.4232, 0.0949, -0.0101, 0.2425, 0.0662, 0.0693) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(0.1816, -0.0094, 0.1511, -0.2185, 0.0196, -0.0811, -0.1423, 0.0320, 0.0551, 0.0805, 0.0864, -0.2068, -0.0774, -0.2397, 0.1587, -0.0432) * texture2D(t1, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.0178, -0.0542, 0.0378, -0.0401, -0.0155, -0.0708, 0.1624, 0.0305, -0.1035, -0.1477, 0.2708, -0.0734, -0.0499, 0.1886, 0.0132, -0.0473) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  r += mat4(0.1505, 0.0040, -0.0676, -0.1061, -0.0288, -0.0003, 0.0247, 0.0908, 0.2488, -0.0452, 0.2450, -0.2916, 0.0022, 0.0298, 0.1304, 0.1400) * texture2D(t1, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.2519, 0.2502, 0.2753, 0.2831);
  r += mat4(0.0635, 0.1697, -0.0567, 0.0793, 0.1392, -0.0232, 0.0906, -0.6531, -0.0523, -0.0338, 0.1552, -0.0210, -0.2145, -0.1306, -0.1560, 0.0643) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(0.0417, 0.0365, 0.1293, 0.0042, 0.1277, 0.0871, 0.0262, -0.1159, -0.3111, -0.0435, 0.0826, 0.1469, 0.2191, -0.0110, -0.2494, 0.3432) * texture2D(t1, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.1182, 0.1626, -0.2031, 0.1251, -0.2049, 0.0517, -0.1356, -0.1322, 0.0788, 0.3254, -0.1133, 0.0448, -0.2323, -0.2325, 0.0982, 0.0171) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.0952, -0.2459, -0.0275, -0.0924, 0.2469, 0.0895, -0.3404, 0.0092, -0.2966, 0.0394, 0.0036, 0.1942, -0.1035, -0.3740, 0.0443, 0.0302) * texture2D(t1, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.2896, 0.1519, 0.1609, -0.0594, 0.1336, -0.1120, 0.2836, -0.1472, -0.3860, 0.1591, 0.2807, -0.1208, 0.1711, 0.1925, -0.2988, -0.0022) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.0125, -0.1944, -0.1169, -0.0514, -0.3069, 0.0233, -0.3839, 0.0862, -0.1658, -0.1544, -0.7227, -0.1467, -0.0890, -0.0168, -0.6658, 0.0335) * texture2D(t1, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.1584, -0.0012, -0.1894, -0.0807, -0.0131, -0.2000, 0.0315, -0.3282, -0.0933, 0.1923, -0.2109, -0.0277, 0.0639, 0.0923, 0.0585, 0.0038) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.2417, -0.0587, -0.0107, -0.0583, 0.1551, -0.0987, 0.2389, 0.0385, -0.2502, 0.1990, 0.2729, -0.1795, -0.1200, 0.1304, 0.4175, -0.0032) * texture2D(t1, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.1135, 0.0397, 0.1284, -0.0847, -0.1163, -0.0715, 0.1857, -0.0977, -0.4458, -0.0511, 0.3852, 0.1294, 0.1027, -0.2093, -0.1902, 0.1594) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(0.1463, -0.1090, 0.3041, 0.1253, -0.2567, -0.0333, -0.3403, -0.1018, -0.3526, -0.2933, -0.1818, 0.0337, -0.0654, 0.3075, -0.1830, 0.0978) * texture2D(t1, v + vec2(0.0, 0.0) * px);
  r += mat4(-0.0892, -0.0654, -0.0254, -0.1290, 0.2751, 0.2608, -0.0875, 0.1162, -0.2079, 0.0981, -0.5592, -0.0304, 0.1928, -0.0859, 0.2410, -0.0251) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(-0.2876, -0.1016, -0.0870, -0.1361, 0.1511, 0.0334, 0.9508, -0.0980, -0.3236, 0.2652, 0.5725, -0.2256, -0.2123, -0.1946, 0.1167, 0.0091) * texture2D(t1, v + vec2(1.0, 0.0) * px);
  r += mat4(-0.0085, -0.0428, 0.0100, 0.0588, 0.1180, -0.2098, 0.1462, 0.0357, -0.1856, 0.3403, 0.1727, -0.1041, 0.1485, 0.2122, -0.2339, -0.0753) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.1644, 0.2016, 0.0320, -0.0253, 0.0800, 0.1212, 0.0780, 0.1510, 0.0658, -0.4059, -0.3709, 0.1325, -0.0831, -0.0040, -0.1243, -0.0532) * texture2D(t1, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.3223, 0.1796, 0.0341, -0.3468, 0.1417, -0.0575, -0.1410, 0.0488, -0.0594, 0.1608, 0.0547, 0.0403, 0.3079, 0.0374, 0.1600, -0.0460) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.7227, 0.1602, -0.0470, -0.1680, -0.2338, 0.0525, -0.1444, 0.1916, -0.0668, 0.2613, 0.3709, 0.1422, -0.1090, 0.1655, 0.0511, -0.0099) * texture2D(t1, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.0967, -0.2405, -0.1766, -0.0246, 0.2615, -0.0459, 0.0478, -0.0881, 0.0684, -0.1210, -0.1222, -0.0465, -0.0460, -0.2231, 0.1075, 0.1259) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  r += mat4(-0.2449, 0.0453, -0.2896, 0.0214, -0.2196, 0.0464, 0.5286, 0.0721, 0.0925, 0.2147, -0.0387, 0.0420, -0.2022, -0.1413, -0.1100, -0.0195) * texture2D(t1, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
    ),
    listOf(
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.2727, 0.2945, 0.2954, 0.2747);
  r += mat4(-0.0744, -0.1107, 0.1694, -0.0880, -0.0668, 0.1534, -0.0631, -0.0779, -0.0991, 0.0714, -0.0186, 0.0018, 0.0872, 0.1255, -0.1058, -0.0288) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(0.1931, -0.0908, 0.1135, -0.0224, 0.2833, -0.0935, 0.0189, -0.1520, 0.0853, 0.0733, -0.0679, -0.2119, -0.1194, -0.0842, -0.1896, 0.0276) * texture2D(t1, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.2837, -0.1277, -0.0848, -0.4619, -0.0551, -0.2004, 0.0034, 0.0576, 0.2629, -0.1244, -0.1233, -0.0247, -0.2892, -0.0163, -0.0629, 0.1223) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.4473, -0.0579, 0.1088, -0.0815, -0.2909, -0.0558, -0.0387, -0.2171, 0.0557, 0.0713, 0.1917, 0.0127, -0.0127, -0.0781, -0.0058, -0.1475) * texture2D(t1, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.0670, 0.0980, -0.2015, 0.1373, 0.1535, 0.1120, 0.0788, -0.0040, -0.1164, -0.0158, 0.0066, -0.0398, 0.1570, -0.0037, 0.1015, 0.2357) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(0.0526, 0.2656, -0.1456, -0.0377, -0.1702, 0.0589, 0.1353, -0.2659, 0.0704, 0.0577, 0.0079, -0.0512, 0.2943, 0.1810, 0.0514, 0.4554) * texture2D(t1, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.2840, -0.1972, -0.1751, -0.6739, 0.2923, 0.1778, -0.1636, -0.0771, -0.0409, 0.0105, -0.3735, 0.0392, 0.0046, -0.1648, -0.0776, 0.0738) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(-0.0827, 0.1695, 0.2673, 0.2397, -0.1009, -0.1719, 0.3916, -0.0309, 0.1744, 0.2725, 0.5445, -0.4062, 0.0157, 0.0067, 0.0416, -0.1892) * texture2D(t1, v + vec2(-1.0, 0.0) * px);
  r += mat4(-0.2391, 0.3008, -0.0312, 0.0138, 0.1239, 0.5076, -0.1720, 0.1472, -0.1580, 0.0139, -0.0297, -0.0806, 0.1278, 0.2844, -0.1823, -0.1123) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(-0.1992, -0.1049, 0.0617, -0.0380, -0.2059, 0.3131, -0.6405, -0.1672, 0.2123, 0.2321, 0.2011, -0.5675, -0.0380, 0.3811, 0.2174, 0.0598) * texture2D(t1, v + vec2(0.0, 0.0) * px);
  r += mat4(-0.1079, -0.0220, -0.0651, -0.1107, -0.1683, -0.1384, -0.1809, 0.0597, -0.2455, 0.0463, 0.2415, -0.0936, -0.0542, -0.0073, -0.0898, -0.0668) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0499, 0.1180, 0.0741, -0.0976, -0.0089, -0.1896, -0.1324, -0.0154, 0.4988, 0.0882, 0.1348, -0.6940, 0.0083, 0.1644, -0.1856, 0.1645) * texture2D(t1, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0888, -0.1240, 0.3504, -0.1966, -0.1639, -0.2905, 0.2213, -0.2061, -0.0870, -0.2241, -0.1651, 0.0762, -0.2317, 0.0535, 0.3503, 0.0944) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(0.0804, -0.0104, -0.0934, -0.3106, 0.0627, 0.2383, 0.4755, 0.1253, -0.1360, 0.1388, 0.3071, -0.5244, -0.0236, -0.0165, 0.0012, 0.3401) * texture2D(t1, v + vec2(-1.0, -1.0) * px);
  r += mat4(0.2214, -0.2454, -0.0899, -0.3036, 0.0856, 0.1260, 0.3276, 0.0379, -0.3052, -0.0773, 0.1771, -0.2377, 0.1146, -0.0361, 0.3209, -0.1391) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(0.1450, 0.0594, -0.2272, -0.1003, 0.1937, 0.0139, -0.0383, 0.0240, -0.3840, 0.0981, 0.0238, -0.8684, 0.0911, -0.0762, 0.0244, -0.0846) * texture2D(t1, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.3654, 0.0184, 0.0770, -0.1292, -0.0531, -0.0293, -0.1035, 0.3143, 0.1897, -0.0252, -0.2351, 0.2022, -0.1534, 0.0342, 0.1366, 0.0406) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  r += mat4(0.0961, -0.1754, -0.0224, -0.2213, 0.0761, 0.1013, -0.0770, -0.0230, -0.3768, 0.0812, 0.1349, -1.4314, -0.0302, -0.0344, 0.3211, -0.1152) * texture2D(t1, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.3362, 0.3370, 0.2771, 0.2890);
  r += mat4(-0.0684, -0.0299, -0.0805, 0.1427, 0.0049, -0.0567, 0.1033, -0.1011, 0.1385, 0.1135, 0.0183, -0.0338, -0.0752, 0.0066, -0.3348, -0.0602) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.1266, 0.2128, 0.0726, -0.3353, 0.0776, 0.0403, 0.0165, 0.0565, -0.0876, -0.0275, -0.4054, 0.0685, -0.0542, -0.0619, -0.2036, -0.0598) * texture2D(t1, v + vec2(-1.0, 1.0) * px);
  r += mat4(0.1365, 0.2741, 0.0350, 0.0439, 0.0347, -0.1552, 0.0199, -0.0223, -0.4477, -0.0429, -0.0677, -0.0816, -0.1835, -0.1133, -0.0568, 0.1999) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.2615, 0.0616, 0.0322, -0.0904, -0.8334, 0.0920, -0.0620, -0.1676, -1.5663, 0.0023, -0.7861, 0.1139, 0.0013, -0.0350, 0.0490, -0.1564) * texture2D(t1, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.2311, 0.1750, -0.2020, -0.0350, -0.0687, -0.0332, -0.1756, 0.2104, 0.0255, -0.0557, -0.1968, -0.1159, -0.3006, 0.0872, -0.2013, -0.1313) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(0.1812, -0.2226, 0.0364, -0.0965, 0.4587, -0.0317, -0.2166, 0.1481, 0.3042, 0.0109, -0.2585, 0.1044, -0.1992, 0.0827, 0.0281, 0.1260) * texture2D(t1, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.1220, 0.0925, -0.1687, -0.1959, 0.0908, -0.0664, -0.0124, -0.5151, -0.1978, -0.3093, 0.2048, -0.2221, -0.1274, 0.0715, 0.0414, 0.1304) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.0894, 0.0762, 0.4468, 0.3215, 0.0189, 0.0983, 0.0779, 0.4149, -2.4196, 0.1068, 0.5092, 0.1587, -0.2203, 0.0530, -0.0290, -0.0243) * texture2D(t1, v + vec2(-1.0, 0.0) * px);
  r += mat4(-0.1687, -0.0280, -0.1341, -0.2734, 0.1493, 0.1311, -0.1343, 0.4227, -0.0648, 0.0154, -0.3102, 0.1297, 0.1164, 0.5977, -0.0709, 0.2477) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(-0.1036, -0.3920, 0.0874, 0.0064, 0.6960, -0.0495, 0.0449, -0.6935, 0.7282, 0.0752, -0.4712, 0.4193, -0.1424, 0.1378, -0.1076, 0.3027) * texture2D(t1, v + vec2(0.0, 0.0) * px);
  r += mat4(0.2133, -0.1159, 0.2270, 0.0007, -0.0640, 0.1477, 0.0199, -0.2734, -0.1754, -0.2008, -0.1353, 0.2512, 0.0748, -0.2403, -0.1673, 0.1057) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(-0.2880, -0.1031, 0.0235, -0.2674, -0.3245, 0.1641, -0.3404, -0.1830, -0.1168, 0.0183, -0.3717, 0.1031, 0.1494, 0.0729, -0.0327, 0.0912) * texture2D(t1, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0879, 0.0383, -0.1931, -0.0148, -0.2998, 0.1736, -0.3300, -0.0834, 0.0782, -0.1027, 0.0644, 0.2349, 0.0737, 0.0000, -0.1531, 0.0208) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(0.0199, -0.1056, -0.0451, 0.0633, -0.4925, -0.0812, 0.3837, 0.0438, 1.3711, 0.0766, -0.8209, 0.2494, -0.1188, 0.0313, -0.0104, 0.0628) * texture2D(t1, v + vec2(-1.0, -1.0) * px);
  r += mat4(0.1098, 0.0804, 0.0740, 0.1341, 0.0071, -0.0891, 0.0374, 0.1907, 0.2467, 0.1228, -0.0606, -0.0324, -0.1370, 0.1705, 0.1100, 0.1445) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(0.0265, 0.0265, -0.3620, 0.1237, -0.8002, 0.1134, -0.2693, 0.0233, -1.5077, 0.0526, -0.3622, 0.1843, 0.0371, -0.0042, 0.0344, 0.0061) * texture2D(t1, v + vec2(0.0, -1.0) * px);
  r += mat4(0.0137, -0.0796, -0.0604, 0.0251, -0.0503, -0.0013, -0.0083, -0.0432, 0.2730, -0.1291, 0.1000, -0.1376, 0.1094, -0.0029, 0.0909, 0.0050) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  r += mat4(-0.1553, 0.0023, 0.1519, 0.2891, 0.1584, 0.0398, -0.1364, -0.0513, -0.1763, 0.0080, -0.1299, 0.1468, 0.1415, -0.0517, 0.0342, 0.0037) * texture2D(t1, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
    ),
    listOf(
      """precision highp float;
varying vec2 v;
uniform sampler2D t0;
uniform sampler2D t1;
uniform vec2 px;
void main() {
  vec4 r = vec4(0.5107, 0.5125, 0.5120, 0.5132);
  r += mat4(0.0055, 0.0048, -0.0107, -0.0001, -0.0077, -0.0209, -0.0109, -0.0161, 0.0042, -0.0038, -0.0044, -0.0071, 0.0077, 0.0131, 0.0060, 0.0055) * texture2D(t0, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.0124, 0.0032, -0.0065, 0.0129, -0.0421, 0.0017, 0.0022, 0.0000, 0.0163, -0.0099, -0.0144, -0.0007, 0.0199, -0.0135, 0.0133, 0.0001) * texture2D(t1, v + vec2(-1.0, 1.0) * px);
  r += mat4(-0.0019, 0.0011, -0.0070, 0.0098, -0.0701, 0.0046, -0.0205, 0.0024, -0.0177, -0.0201, -0.0354, -0.0227, 0.0010, 0.0131, 0.0086, -0.0075) * texture2D(t0, v + vec2(0.0, 1.0) * px);
  r += mat4(0.0152, 0.0182, 0.0191, -0.0121, -0.0005, -0.0840, 0.0347, 0.0131, 0.0139, -0.0015, -0.0053, -0.0012, 0.0334, 0.0520, 0.0259, 0.0279) * texture2D(t1, v + vec2(0.0, 1.0) * px);
  r += mat4(-0.0141, -0.0106, 0.0054, 0.0222, -0.0348, -0.0953, -0.0154, -0.0330, 0.0196, 0.0381, -0.0037, -0.0106, 0.0004, 0.0046, -0.0037, 0.0010) * texture2D(t0, v + vec2(1.0, 1.0) * px);
  r += mat4(0.0115, -0.0121, 0.0067, 0.0056, 0.0295, 0.0705, 0.0020, 0.0286, 0.0004, 0.0103, 0.0268, 0.0033, 0.0228, 0.0285, 0.0041, 0.0170) * texture2D(t1, v + vec2(1.0, 1.0) * px);
  r += mat4(-0.0051, 0.0190, -0.0014, 0.0063, 0.0146, 0.0105, 0.0243, 0.0006, 0.0060, -0.0154, 0.0253, -0.0086, 0.0084, 0.0104, 0.0058, 0.0214) * texture2D(t0, v + vec2(-1.0, 0.0) * px);
  r += mat4(0.0044, -0.0060, -0.0011, -0.0024, -0.0838, -0.0115, -0.1204, -0.0070, 0.0146, -0.0216, 0.0125, 0.0176, 0.0347, 0.0291, 0.0375, 0.0098) * texture2D(t1, v + vec2(-1.0, 0.0) * px);
  r += mat4(-0.0241, 0.0140, 0.0062, 0.0200, 0.1314, 0.0815, -0.0223, 0.0431, -0.0390, 0.0066, -0.0109, 0.0195, 0.0137, 0.0106, 0.0089, 0.0163) * texture2D(t0, v + vec2(0.0, 0.0) * px);
  r += mat4(0.0023, -0.0016, -0.0198, 0.0018, -0.0167, -0.1181, -0.0925, -0.2240, 0.0122, 0.0050, -0.0056, 0.0057, -0.1010, -0.0448, -0.0392, 0.0106) * texture2D(t1, v + vec2(0.0, 0.0) * px);
  r += mat4(0.0067, 0.0023, -0.0179, 0.0006, -0.0217, 0.0343, -0.0194, -0.0664, -0.0102, -0.0365, 0.0147, 0.0217, 0.0204, -0.0081, -0.0026, 0.0409) * texture2D(t0, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0001, 0.0170, 0.0089, 0.0012, 0.0246, 0.0463, 0.0492, 0.0657, -0.0097, -0.0242, -0.0090, -0.0062, 0.0138, -0.0396, 0.0389, 0.0005) * texture2D(t1, v + vec2(1.0, 0.0) * px);
  r += mat4(0.0066, 0.0118, 0.0046, 0.0057, -0.0132, 0.0095, -0.0216, 0.0075, 0.0012, 0.0002, -0.0097, -0.0081, 0.0010, -0.0087, 0.0105, 0.0057) * texture2D(t0, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.0008, 0.0008, 0.0061, 0.0006, 0.0290, 0.0104, 0.0180, 0.0043, -0.0043, -0.0185, -0.0063, 0.0100, -0.0224, -0.0056, -0.0140, 0.0050) * texture2D(t1, v + vec2(-1.0, -1.0) * px);
  r += mat4(-0.0267, 0.0050, 0.0104, 0.0106, 0.0188, -0.0136, 0.1201, 0.0316, 0.0157, 0.0071, 0.0045, -0.0008, -0.0049, 0.0072, 0.0071, 0.0127) * texture2D(t0, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.0041, -0.0019, -0.0022, 0.0015, 0.0413, 0.0430, 0.0830, 0.0528, 0.0054, -0.0005, 0.0084, -0.0200, -0.0048, -0.0289, -0.0579, -0.0555) * texture2D(t1, v + vec2(0.0, -1.0) * px);
  r += mat4(-0.0068, -0.0013, -0.0151, 0.0042, -0.0143, 0.0032, -0.0372, 0.0378, 0.0072, 0.0147, 0.0045, 0.0056, -0.0364, 0.0032, -0.0168, 0.0028) * texture2D(t0, v + vec2(1.0, -1.0) * px);
  r += mat4(-0.0001, -0.0050, -0.0017, -0.0043, 0.0085, 0.0256, 0.0094, 0.0481, -0.0109, -0.0027, 0.0218, 0.0078, 0.0004, 0.0107, -0.0047, -0.0207) * texture2D(t1, v + vec2(1.0, -1.0) * px);
  gl_FragColor = clamp(r, 0.0, 1.0);
}""",
    ),
  )

  val EFFECTS: Map<String, String> = mapOf(
    "douceur" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  vec3 s = c * 1.5; float w = 1.5;
  for (int i = 0; i < 14; i++) {
    float a = float(i) * 2.39996, r = sqrt(float(i) + 0.5) * 2.1;
    vec3 n = texture2D(t0, v + vec2(cos(a), sin(a)) * r * px * max(1.0, min(1.0 / px.x, 1.0 / px.y) / 480.0)).rgb;
    float k = max(0.0, 1.0 - 9.0 * abs(lum(n) - lum(c))); s += n * k; w += k;
  }
  float skin = smoothstep(0.02, 0.12, c.r - c.b) * smoothstep(0.0, 0.05, c.r - c.g + 0.02);
  c = mix(c, s / w, 0.35 + 0.5 * skin); c = pow(c, vec3(0.92)) * 1.02;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "lumiere" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float l = lum(c); vec3 b = pow(c, vec3(0.58)); c = sat(mix(b, c, smoothstep(0.45, 0.95, l)), 1.12);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "chaud" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = sat(c * vec3(1.10, 1.01, 0.86) + vec3(0.02, 0.008, 0.0), 1.12);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "froid" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = sat(c * vec3(0.88, 1.0, 1.14) + vec3(0.0, 0.006, 0.02), 1.05);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "noirblanc" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float l = lum(c); c = vec3(mix(l, smoothstep(0.03, 0.97, l), 0.75));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "retro" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float l = lum(c); vec3 s = vec3(l * 1.08 + 0.05, l * 0.90 + 0.035, l * 0.68 + 0.03); c = mix(c, s, 0.78);
  c += (rnd(floor(q * vec2(300.0, 300.0 * ratio)) + floor(time * 12.0)) - 0.5) * 0.09; c *= 1.0 - 0.62 * pow(length(q - 0.5) * 1.25, 3.0);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "neon" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float e = smoothstep(0.12, 0.75, edge(px * max(1.0, min(1.0 / px.x, 1.0 / px.y) / 400.0)) * 1.6);
  vec3 n = 0.55 + 0.45 * cos(6.2831 * (q.y * 0.7 + q.x * 0.4 + time * 0.12) + vec3(0.0, 2.1, 4.2)); c = c * 0.22 + n * e * 1.25;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "bd" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float e = edge(px * max(1.0, min(1.0 / px.x, 1.0 / px.y) / 480.0)); vec3 s = sat(pow(c, vec3(0.85)), 1.45); c = floor(s * 5.0 + 0.5) / 5.0; c *= 1.0 - smoothstep(0.35, 0.75, e);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "pixels" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  vec2 g = vec2(54.0, floor(54.0 * ratio)); vec2 k = (floor(q * g) + 0.5) / g; vec2 z = 0.25 / g; c = (at(k + z) + at(k - z) + at(k + vec2(z.x, -z.y)) + at(k + vec2(-z.x, z.y))) * 0.25; c = sat(c, 1.15);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "miroir" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = at(vec2(q.x < 0.5 ? q.x : 1.0 - q.x, q.y));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "flou" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  float d = smoothstep(0.24, 0.52, length((q - vec2(0.5, 0.48)) * vec2(1.0, 0.72)));
  if (d > 0.01) { vec3 s = c; float w = 1.0; float k = min(1.0 / px.x, 1.0 / px.y) / 360.0 * 3.4 * d;
    for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996; s += texture2D(t0, v + vec2(cos(a), sin(a)) * sqrt(float(i) + 0.5) * px * k).rgb; w += 1.0; } c = s / w; }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "neige" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = c * vec3(0.95, 0.99, 1.05);
  for (int i = 0; i < 4; i++) { float n = float(i), z = 7.0 + n * 4.0; vec2 p = vec2(q.x, q.y * ratio) * z + vec2(sin(time * 0.5 + n) * 0.5 + n * 3.7, time * (1.1 + n * 0.25)); vec2 g = floor(p); vec2 o = vec2(rnd(g + n), rnd(g + 7.1 + n)) * 0.6 + 0.2;
    c = mix(c, vec3(1.0), smoothstep(0.17, 0.05, length(fract(p) - o)) * step(0.45, rnd(g + 3.3)) * (0.95 - n * 0.14)); }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "etoiles" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = sat(c, 1.1);
  for (int i = 0; i < 3; i++) { float n = float(i), z = 5.0 + n * 3.0; vec2 p = vec2(q.x, q.y * ratio) * z + n * 5.3; vec2 g = floor(p); vec2 d = abs(fract(p) - (vec2(rnd(g + n), rnd(g + 4.7)) * 0.5 + 0.25)); float r = rnd(g + 9.1 + n);
    float w = pow(max(0.0, sin(time * (1.4 + r * 2.0) + r * 30.0)), 3.0) * step(0.5, r); float s = 0.016 / (d.x * d.y * 26.0 + 0.012) * smoothstep(0.24, 0.0, max(d.x, d.y)); c += mix(vec3(1.0, 0.85, 0.45), vec3(1.0), 0.4) * min(s, 1.0) * w; }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "coeurs" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  c = mix(c, c * vec3(1.06, 0.95, 1.0), 0.8);
  for (int i = 0; i < 3; i++) { float n = float(i), z = 4.0 + n * 2.0; vec2 p = vec2(q.x + sin(time * 0.8 + n * 2.0) * 0.03, q.y * ratio) * z + vec2(n * 2.7, -time * (0.75 + n * 0.2)); vec2 g = floor(p); float r = rnd(g + 5.0 + n);
    vec2 h = (fract(p) - (vec2(rnd(g + n), rnd(g + 2.9)) * 0.4 + 0.3)) * (4.6 + r * 2.0); h.y -= 0.1; float a = abs(h.x); float k = h.y - 0.62 * sqrt(a) ; float s = smoothstep(1.0, 0.86, h.x * h.x + k * k * 1.15 + 0.0);
    c = mix(c, mix(vec3(1.0, 0.24, 0.42), vec3(1.0, 0.55, 0.72), r), s * step(0.52, r) * 0.9); }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
    "arcenciel" to """precision highp float;
varying vec2 v;
uniform sampler2D t0;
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
  vec3 r = 0.5 + 0.5 * cos(6.2831 * (q.x * 0.6 + q.y * 0.5 - time * 0.1) + vec3(0.0, 2.1, 4.2)); c = mix(c, 1.0 - (1.0 - c) * (1.0 - r * 0.62), 0.75);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}""",
  )
}
