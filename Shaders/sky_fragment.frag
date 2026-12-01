#version 120
varying vec3 vViewPos;
varying vec3 vObjPos;


uniform vec3 uCameraPos;
uniform vec3 uPlanetCenter;
uniform vec3 uSunPos;
uniform float uPlanetRadius;
uniform float uTime;
uniform float uOrbitalPeriod;

// Função de ruído obtida de: https://gist.github.com/clauswilke/c39feab04463b779200dfa68d6890b5a

//	Simplex 3D Noise 
//	by Ian McEwan, Ashima Arts
//

#define NUM_OCTAVES 4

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

// Função hash obtida de: https://www.shadertoy.com/view/4djSRW
// 3 entradas, 3 saída

vec3 hash33(vec3 p3)
{
	p3 = fract(p3 * vec3(.1031, .1030, .0973));
    p3 += dot(p3, p3.yxz+33.33);
    return fract((p3.xxy + p3.yxx)*p3.zyx);
}

mat3 rotate_y(float theta)
{
    float c = cos(theta);
    float s = sin(theta);
    return mat3(c, 0.0, -s, 
                0.0, 1.0, 0.0,
                s, 0.0, c);
}

void main()
{
    vec3 localUp = normalize(uCameraPos - uPlanetCenter);
    vec3 sunDir = normalize(uSunPos - uCameraPos);
    vec3 viewDir = normalize(vViewPos - uCameraPos);

    vec3 horizonColor  = vec3(0.510, 0.784, 0.898);
    vec3 zenithColor   = vec3(0.208, 0.647, 0.961);
    vec3 sunsetColor   = vec3(0.992, 0.369, 0.325);
    vec3 sunColor      = vec3(1.0, 1.0, 1.0);
    vec3 nightSky      = vec3(0.016, 0.102, 0.251);

    
    float ratio = (uPlanetRadius / (length(uCameraPos - uPlanetCenter)));

    float sunsetAngle = -sqrt(max((1.0 - ratio * ratio), 0.0));

    float sunHeight = dot(localUp, sunDir) - sunsetAngle;

    float dayFactor = smoothstep(-0.18, 0.05, sunHeight);

    float colorFactor = clamp(dot(localUp, viewDir), 0.0, 1.0);

    vec3 daylightColor = mix(horizonColor, zenithColor, smoothstep(-0.15, 0.20, colorFactor));

    vec3 skyColor = mix(nightSky, daylightColor, dayFactor);
    float sunsetFactor = smoothstep(-0.16, 0.0, sunHeight) * (1.0 - smoothstep(0.0, 0.14, sunHeight));

    float alignment = clamp(dot(viewDir, sunDir), 0.0, 1.0);
    float sunsetGlow = pow(alignment, 32.0) * 0.85 * sunsetFactor;
    skyColor = mix(skyColor, sunsetColor, sunsetGlow);   

    float viewOverHorizon = dot(localUp, viewDir) - sunsetAngle;
    float horizontalBand = exp(-max(viewOverHorizon, 0.0) * 16.0);

    float sunFacing      = dot(viewDir, sunDir) * 0.5 + 0.5;
    float azimuthWeight  = mix(0.20, 1.0, pow(sunFacing, 2.0));

    float bandStr = clamp(horizontalBand * sunsetFactor * azimuthWeight, 0.0, 1.0);

    skyColor = mix(skyColor, sunsetColor, bandStr);  


    float sunVisibleFactor = smoothstep(-0.1, 0.0, sunHeight);

    float sunDisk = smoothstep(0.999, 0.9996, max(alignment, 0.0));
    float glow1 = pow(alignment, 256.0) * 0.75;
    float glow2 = pow(alignment, 64.0) * 0.75;
    float halo = (glow1 + glow2) * sunVisibleFactor;
    vec3 haloColor = mix(sunColor, sunsetColor, sunsetFactor );

    vec3 color = mix(skyColor, haloColor, clamp(halo, 0.0, 1.0));
    
    float orbitPeriod = 2.0*3.14159265358979 / uOrbitalPeriod;
    float theta = orbitPeriod * uTime;

    vec3 dir = normalize(rotate_y(-theta) * vObjPos);
    vec3 p = dir * 150.0;
    vec3 cell = floor(p);
    vec3 local = fract(p) - 0.5;


    float starMask = (fbm(vObjPos * 10.0) + 1.0) * 0.5;

    vec3 rand = hash33(cell);
    float hasStar = step(rand.z, starMask);

    vec3 starOffset = (rand - 0.5) * 0.5;
    float dist = length(starOffset - local);

    float radius = mix(0.04, 0.16, rand.x * rand.x);
    float intensity = 1.0 - smoothstep(radius*0.2, radius, dist);

    float twinkle = 0.75 + 0.25 * sin(uTime * 10.0 + rand.x * 65.35);
    vec3 starColor = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.88, 0.72), rand.y);    
    
    color = mix(color, sunColor, sunDisk);

    color = color + hasStar * intensity * twinkle * starColor * (1 - dayFactor);

    gl_FragColor = vec4(color, 1.0);


}