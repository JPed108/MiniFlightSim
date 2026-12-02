#version 120

varying float vHeight;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vViewPos;
varying vec3 vObjNormal;

uniform float uTime;
uniform float uPlanetRadius;
uniform vec3 uSunPos;
uniform vec3 uCameraPos;
uniform vec3 uPlanetCenter;

uniform sampler2D uNormalMap;



// Função de ruído obtida de: https://gist.github.com/clauswilke/c39feab04463b779200dfa68d6890b5a

//	Simplex 3D Noise 
//	by Ian McEwan, Ashima Arts
//

#define NUM_OCTAVES 2
const float PI = 3.14159265358979;

vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}

float snoise(vec3 v){ 
    const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
    const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

  // First corner
    vec3 i  = floor(v + dot(v, C.yyy) );
    vec3 x0 =   v - i + dot(i, C.xxx) ;

  // Other corners
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min( g.xyz, l.zxy );
    vec3 i2 = max( g.xyz, l.zxy );

    //  x0 = x0 - 0. + 0.0 * C 
    vec3 x1 = x0 - i1 + 1.0 * C.xxx;
    vec3 x2 = x0 - i2 + 2.0 * C.xxx;
    vec3 x3 = x0 - 1. + 3.0 * C.xxx;

  // Permutations
    i = mod(i, 289.0 ); 
    vec4 p = permute( permute( permute( 
              i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
            + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

  // Gradients
  // ( N*N points uniformly over a square, mapped onto an octahedron.)
    float n_ = 1.0/7.0; // N=7
    vec3  ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z *ns.z);  //  mod(p,N*N)

    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)

    vec4 x = x_ *ns.x + ns.yyyy;
    vec4 y = y_ *ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4( x.xy, y.xy );
    vec4 b1 = vec4( x.zw, y.zw );

    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

    vec3 p0 = vec3(a0.xy,h.x);
    vec3 p1 = vec3(a0.zw,h.y);
    vec3 p2 = vec3(a1.xy,h.z);
    vec3 p3 = vec3(a1.zw,h.w);

  //Normalise gradients
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

  // Mix final noise value
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                  dot(p2,x2), dot(p3,x3) ) );
}

float fbm(vec3 x) {
  float v = 0.0;
  float a = 0.5;
  vec3 shift = vec3(100);
  for (int i = 0; i < NUM_OCTAVES; ++i) {
    v += a * snoise(x);
    x = x * 2.0 + shift;
    a *= 0.5;
  }
  return v;
}

vec2 sphericalToEquirectangular(vec3 d)
{
    float u = 0.5 - atan(d.z, d.x) / (2.0 * PI);
    float v = 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI;
    return vec2(u, v);
}

vec3 getNormal(vec3 dir)
{
  vec2 uv = sphericalToEquirectangular(dir);
  vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;

  vec3 T = vec3(dir.z, 0.0, -dir.x);
  if (dot(T,T) < 0.00001)
  {
    T = vec3(1.0, 0.0, 0.0);
  }
  else
  {
    T = normalize(T);
  }

  vec3 B = cross(dir, T);
  vec3 objNormal =  normalize(T*mapN.x + B*mapN.y + dir*mapN.z);
  return objNormal;  

}

// Cook-Torrance BRDF para calcular a reflexão especular na água
// Distribuição normal pela função GGX
// baseado em https://graphicscompendium.com/theory/07-cook-torrance e https://graphicscompendium.com/theory/08-cook-torrance-ggx

float D_GGX(vec3 n, vec3 h, float alpha)
{
  float NdotH = max(dot(n, h), 0.0);
  float chi = step(0.0, NdotH);
  float alpha_sq = alpha*alpha;
  float den = (NdotH * NdotH * (alpha_sq - 1.0) + 1.0);
  float DDX = chi*(alpha_sq / (PI * den * den));
  return DDX;
}

float G1(vec3 x, vec3 h, vec3 n, float alpha)
{
  float XdotH = dot(x, h);
  float XdotN = clamp(dot(x, n), 0.0001, 1.0);
  float chi = step(0.0, XdotH / XdotN);
  float XdotN_sq = XdotN * XdotN;
  float tan_sq = ((1.0 - XdotN_sq)/XdotN_sq);
  float den = 1.0 + sqrt(1.0 + alpha*alpha * tan_sq);
  return (chi * 2.0) / den;  
}

float G_GGX(vec3 v, vec3 l, vec3 h, vec3 n, float alpha)
{
  return  G1(v, h, n, alpha) * G1(l, h, n, alpha);
}

float F_Schlick(vec3 v, vec3 h, float F0)
{
  float VdotH = clamp(dot(v, h), 0.0, 1.0);
  float F = F0 + (1.0 - F0) * pow((1.0 - VdotH), 5.0);
  return F;
}

float cookTorrance(vec3 n, vec3 v, vec3 l, float alpha, float F0)
{
  // Se n dot L ou n dot v for menor que 0, saímos cedo da função retornando 0.
  float NdotL = dot(n, l);
  float NdotV = dot(n, v);
  if (NdotL <= 0.0 || NdotV <= 0.0)
    return 0.0;

  vec3 h = normalize(l + v);
  float D = D_GGX(n, h, alpha);
  float G = G_GGX(v, l, h, n, alpha);
  float F = F_Schlick(v, h, F0);
  float denom = 4.0 * max(dot(n, l), 0.0) * max(dot(n, v), 0.0) + 0.0001;
  return D * G * F / denom;
}



void main()
{
    float h = clamp(vHeight, 0.0, 1.0);

    vec3 dir = normalize(vObjPos);

    vec3 localUp = normalize(uCameraPos - uPlanetCenter);
    vec3 sunDir = normalize(uSunPos - uCameraPos);
    vec3 viewDir = normalize(vViewPos - uCameraPos);
    vec3 surfaceUp = normalize(gl_NormalMatrix * dir);


    vec3 objNormal = getNormal(dir);
    float landMask = smoothstep(0.22, 0.23, h);

    vec3 objSurfaceNormal = normalize(mix(dir, objNormal, landMask));
    vec3 viewNormal       = normalize(gl_NormalMatrix * objSurfaceNormal);

    float noise = fbm(dir * 8.0);
    // Adicionamos ruído na altura para quebrar a transição entre cores
    float hNoise = h + noise * 0.0001;
    // E adicionamos ruído na latitude para quebrar a transição para o gelo
    float lat = clamp(abs(dir.y), 0.0, 1.0) + noise * 0.05;
    // Máscara para o oceano
    float continentMask = smoothstep(0.22, 0.23, hNoise);

    vec3 deepWater    = vec3(0.04, 0.14, 0.36);
    vec3 shallowWater = vec3(0.10, 0.35, 0.60);
    vec3 sand         = vec3(0.76, 0.70, 0.50);
    vec3 grass        = vec3(0.18, 0.45, 0.16);
    vec3 grass2       = vec3(0.043, 0.302, 0.016);
    vec3 dirt         = vec3(0.608, 0.463, 0.325);
    vec3 snow         = vec3(0.95, 0.96, 0.98);
    vec3 seaIce       = vec3(0.352, 0.731, 0.950);


    // Misturamos os dois tipos de grama com base no ruído para quebrar a cor uniforme
    vec3 grassColor = mix(grass, grass2, smoothstep(0.3, 0.7, (noise + 1.0) * 0.5));

    // Misturamos água profunda e rasa baseado na profundidade 
    vec3 waterColor = mix(deepWater, shallowWater, smoothstep(0.1, 0.2, hNoise));
    // E criamos gelo no oceano polar no oceano
    float seaIceFactor = smoothstep(0.9, 0.93, abs(lat)) * (1.0 - continentMask);
    waterColor = mix(waterColor, seaIce, seaIceFactor);

    // Misturamos o restante das cores
    vec3 albedo = mix(waterColor, sand,  smoothstep(0.22, 0.23, hNoise));
    albedo = mix(albedo, grassColor, smoothstep(0.235, 0.24, hNoise));
    albedo = mix(albedo, snow,  smoothstep(0.55, 0.7, hNoise));

    // Gelo devido à latitude.
    // 55 < lat < 60 & é solo
    float snowFactor = smoothstep(0.55, 0.91, abs(lat)) * continentMask;
    albedo = mix(albedo, snow, snowFactor);

    // Vetor dir é a normal em relação à superfície do planeta. O ângulo é dado por:
    float inc = dot(dir, objSurfaceNormal);
    // Se o ângulo for muito elevado, pintamos o terreno com cor de terra
    float dirtCenter = 0.57 + noise * 0.1;  
    float dirtFactor = (1.0 - smoothstep(dirtCenter - 0.1, dirtCenter + 0.1, inc)) * (1.0 - smoothstep(0.906, 0.940, abs(lat)));

    albedo = mix(albedo, dirt, dirtFactor);

    // Ondas na praia
    // Criamos uma função seno variando no tempo, regiões mais distantes dos continentes possuem alturas menores, ondas chegam primeiro
    // Máscara de regiões próximas às costas
    // Frequência das ondas aumenta quanto mais próximo da costa
    // Fase das ondas depende da produndidade
    float noise2 = snoise(dir * 20.0*PI + vec3(uTime * 0.15));
    
    float coast = smoothstep(0.18, 0.19, h + noise * 0.004) * (1.0 - smoothstep(0.21, 0.23, hNoise + noise * 0.004));
    float phase = h * 180.0 - uTime * 3.0 + noise * 5.0;

    float wave = pow(max(sin(phase) - (0.3 + noise2 * 0.3), 0.0), 4.0);

    // Aplicamos a cor da água na onda
    vec3 wave_color = mix(waterColor, vec3(1.0), wave);
    albedo = mix(albedo, wave_color, coast);

    // Reflexão na água
    // Usamos o modelo de Cook-Torrance para calcular o reflexo na água
    // Aplicamos a mesma cor para o pôr do sol usada no shader do céu

    vec3 daylightColor = vec3(0.510, 0.784, 0.898);
    vec3 sunsetColor   = vec3(0.992, 0.369, 0.325);

    // Vetor em direção à câmera
    vec3 V = normalize(-vViewPos);
    // Vetor em direção à fonte de luz
    vec3 l = normalize(gl_LightSource[0].position.xyz - vViewPos);

    float sunHeight = dot(surfaceUp, l);
    float sunsetFactor = smoothstep(-0.16, 0.0, sunHeight) * (1.0 - smoothstep(0.0, 0.14, sunHeight));
    vec3 specularColor = mix(daylightColor, sunsetColor, sunsetFactor);

    // No nascer e no pôr do sol movemos a câmera ligeiramente para cima para melhorar o reflexo no oceano
    float liftFactor = 1.0 - smoothstep(-0.05, 0.1, sunHeight);
    vec3 lSpec = normalize(l + 0.08 * surfaceUp);
    
    // misturamos l e lSpec com base no fator de pôr do sol. 

    vec3 L = normalize(mix(l, lSpec, liftFactor));

    //Lambertiano puro para reflexão difusa
    float NdotL = dot(viewNormal, l);
    // Máscara de sombreamento
    float horizonShadow = smoothstep(-0.03, 0.05, sunHeight);
    float diff = clamp(NdotL, 0.0, 1.0) * horizonShadow;

    vec3 H = normalize(V + L);
    
    // Cook-Torrance (n, v, l, alpha, F0) aplicado no oceano
    float spec = cookTorrance(viewNormal, V, L, 0.2, 0.02) * (1.0 - continentMask) * max(dot(viewNormal, L), 0.0);

    // Névoa atmosférica
    // Calculamos a distância da câmera ao horizonte
    float camHeight = length(uCameraPos - uPlanetCenter);
    float distHoriz = sqrt(camHeight*camHeight - uPlanetRadius*uPlanetRadius);
    // Distância normalizada do fragmento à câmera
    float distFrag = length(vViewPos) / distHoriz;
    // Exponencial para reduzir a visibilidade com a distância
    float hazeFactor = smoothstep(0.5, 1.5, distFrag);

    // A névoa só fica com a cor da especular na direção do sol
    vec3 viewVec = normalize(vViewPos);
    float sunAlign = smoothstep(-0.2, 0.85, dot(viewVec, l));
    // A cor da névoa só torna-se avermelhada na direção do sol durante o pôr ou nascer do sol
    // Na direção oposta continua azulada
    vec3 dayHazeColor = mix(daylightColor, sunsetColor, sunsetFactor * sunAlign);

    // Misturamos a cor da névoa com base na altura do sol
    vec3 nightSky = vec3(0.016, 0.102, 0.251);

    vec3 hazeColor = mix(nightSky, dayHazeColor, smoothstep(-0.16, 0.14, sunHeight));

    vec3 litColor = albedo * (0.2 + 0.8 * diff) + spec * specularColor;
    litColor = mix(litColor, hazeColor, hazeFactor);

    // tone mapping
    litColor = 1.0 - exp(-litColor * 1.4);    
    gl_FragColor = vec4(litColor, 1.0);

}