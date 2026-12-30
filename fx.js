// Rendering: procedural surface maps, HDR sky, soft shadows, reflections, particles, post-processing.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TIME = { value: 0 };
const TIERS = [
  { name: '낮음', block: 4, taps: 6, ao: 0, vol: 0, blur: 0, refl: 0, scale: 1, msaa: 2, amb: 300 },
  { name: '보통', block: 5, taps: 10, ao: 8, vol: 8, blur: 6, refl: .35, every: 2, scale: 1.25, msaa: 2, amb: 600 },
  { name: '높음', block: 9, taps: 18, ao: 14, vol: 18, blur: 10, refl: .5, every: 1, scale: 1.5, msaa: 4, amb: 1100 }
];
const FX = { tier: TIERS[2], hdr: true, mud: { value: new THREE.Vector3(.3, .2, .12) } };
const lin = h => new THREE.Color(h).convertSRGBToLinear();
const v3 = c => new THREE.Vector3(c.r, c.g, c.b);

// ---------- 1. procedural noise (shared GLSL)
const NOISE = `
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/.9375;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

// ---------- 2-4. normal (RG), roughness (B) and cavity occlusion (A) baked into one tiling map
const detailCache = {};
function detailMap(kind) {
  if (detailCache[kind]) return detailCache[kind];
  const n = 256, r = rng(kind.length * 97 + kind.charCodeAt(0)), L = Array.from({ length: 4096 }, r), h = new Float32Array(n * n), o = new Uint8Array(n * n * 4);
  const lat = (i, j, p, s) => L[(((i % p + p) % p) * 57 + ((j % p + p) % p) * 131 + s * 911) & 4095];
  const vn = (x, y, p, s = 0) => { x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(lat(i, j, p, s), lat(i + 1, j, p, s), u), lerp(lat(i, j + 1, p, s), lat(i + 1, j + 1, p, s), u), v); };
  const fb = (x, y, p, s, o = 4) => { let a = .5, t = 0; for (let k = 0; k < o; k++, p *= 2, a *= .5) t += a * vn(x, y, p, s + k); return t; };
  const cell = (x, y, p, s) => { x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y); let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const d = (i + a + lat(i + a, j + b, p, s) - x) ** 2 + (j + b + lat(i + a, j + b, p, s + 5) - y) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const K = {
    gravel: [(x, y) => fb(x, y, 6, 1) * .7 + Math.max(0, .5 - cell(x, y, 13, 2)) * .75 + Math.max(0, .42 - cell(x, y, 34, 3)) * .4, 7, h => .96 - h * .22],
    ripple: [(x, y) => .5 + .32 * Math.sin((y * 11 + fb(x, y, 3, 1) * 1.5) * 6.2832) * (.5 + vn(x, y, 4, 6) * .6) + fb(x, y, 32, 4, 2) * .16, 5, h => .8 + h * .14],
    snow: [(x, y) => fb(x, y, 4, 1) * .9 + vn(x, y, 90, 7) * .07, 5, (h, x, y) => .82 - (vn(x, y, 110, 9) > .8 ? .5 : 0) - h * .1],
    rock: [(x, y) => { const f = fb(x, y, 4, 1, 5); return Math.abs(fb(x, y, 5, 8) - .47) * 1.8 + f * .6; }, 5.5, h => .9 - h * .22],
    scuff: [(x, y) => .5 + fb(x, y, 16, 2) * .12 - (vn(x, y * .5, 128, 3) > .86 ? .12 : 0), 2.2, (h, x, y) => .32 + fb(x, y, 5, 6) * .7],
    water: [(x, y) => fb(x, y, 5, 1, 5) + Math.abs(fb(x, y, 7, 6) - .47), 6, () => 0]
  }[kind];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = K[0](i / n, j / n);
  const at = (i, j) => h[(j & 255) * n + (i & 255)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = at(i, j), gx = (at(i - 1, j) - at(i + 1, j)) * K[1], gy = (at(i, j - 1) - at(i, j + 1)) * K[1], l = Math.hypot(gx, gy, 1);
    let m = 0; for (const s of [3, 8]) m += at(i - s, j) + at(i + s, j) + at(i, j - s) + at(i, j + s);
    o.set([(gx / l * .5 + .5) * 255, (gy / l * .5 + .5) * 255, clamp(K[2](c, i / n, j / n), 0, 1) * 255, clamp(.86 + (c - m / 8) * 2.2, .25, 1) * 255], (j * n + i) * 4);
  }
  const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return detailCache[kind] = t;
}

// Physically based material with triplanar detail. terrain: colours and maps for the ground.
function std(o = {}) {
  const { det = 'scuff', scale = 1, bump = .5, terrain, still, mud = 0, ...rest } = o;
  const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: !terrain, roughness: 1, metalness: 1 }, rest));
  m.defines = Object.assign(m.defines || {}, { SB: FX.tier.block, ST: FX.tier.taps });
  m.customProgramCacheKey = () => 'std' + !!terrain + !!still + mud + FX.tier.taps;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { det: { value: detailMap(terrain ? terrain.ground : det) }, dK: { value: new THREE.Vector2(scale, bump) }, mudC: FX.mud });
    if (terrain) { s.uniforms.rkT = { value: detailMap('rock') }; terrain.rock.forEach((h, i) => s.uniforms['rk' + i] = { value: v3(lin(h)) }); s.uniforms.gRef = { value: terrain.snow ? 1 : 0 }; }
    s.vertexShader = `attribute vec3 aMR;varying vec3 vMR;varying vec3 vO,vN0;varying mat3 vM;${terrain ? 'attribute vec4 aX;varying vec4 vX;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vMR=aMR;vO=position;vN0=normal;vM=normalMatrix;${terrain ? 'vX=aX;' : ''}
      #ifdef USE_INSTANCING
      vM=normalMatrix*mat3(instanceMatrix);vO*=length(instanceMatrix[0].xyz);
      #endif`);
    let f = `uniform sampler2D det;uniform vec2 dK;uniform vec3 mudC;varying vec3 vMR;varying vec3 vO,vN0;varying mat3 vM;\n${NOISE}
      ${terrain ? 'uniform sampler2D rkT;uniform vec3 rk0,rk1,rk2;uniform float gRef;varying vec4 vX;' : ''}
      vec4 dT(sampler2D t,vec2 p){vec4 c=texture2D(t,p);c.xy=c.xy*2.-1.;return c;}
      void main(){` + s.fragmentShader.split('void main() {')[1];
    const pars = s.fragmentShader.split('void main() {')[0]; f = pars + f;
    f = f.replace('#include <map_fragment>', terrain ? `#include <map_fragment>
      vec3 nw=normalize(vN0);vec2 P=vO.xz;float road=vX.x,wet=vX.y;
      float mac=fbm(P*.045),mid=fbm(P*.31);
      vec4 g1=dT(det,P*.21),g2=dT(det,P*.057+.37);
      vec3 wT=pow(abs(nw),vec3(3.));wT.y*=.35;wT/=wT.x+wT.y+wT.z;
      vec4 ra=dT(rkT,vO.zy*.085),rb=dT(rkT,vO.xy*.085),rc=dT(rkT,vO.xz*.085);
      float yy=vO.y+(fbm(P*.06+vO.y*.03)-.5)*5.;float b=fract(yy*.17),b2=fract(yy*.071+.3);
      vec3 rk=mix(rk0,rk1,smoothstep(.3,.5,b)*(1.-smoothstep(.82,.98,b)));rk=mix(rk,rk2,smoothstep(.72,.8,b2)*.7);
      rk*=.75+.5*fbm(vec2(P.x+P.y,vO.y*3.)*.22);
      float rockK=1.-smoothstep(.72,.86,nw.y+(mid-.5)*.22);
      vec3 gd=diffuseColor.rgb*(.74+.34*mac+.2*mid);
      wet*=smoothstep(.15,.6,wet+(mid-.5)*.7);
      gd*=mix(1.,.36,wet);
      diffuseColor.rgb=mix(gd,rk,rockK);
      float rA=dot(vec3(ra.a,rc.a,rb.a),wT),gA=min(g1.a,g2.a+.15);float cav=mix(mix(gA,1.,wet*.7),rA,rockK);
      cav=mix(cav,1.,rockK*.35);diffuseColor.rgb*=.6+.45*cav;` : `#include <map_fragment>
      vec3 wT=pow(abs(normalize(vN0)),vec3(4.));wT/=wT.x+wT.y+wT.z;vec4 ta=dT(det,vO.zy*dK.x),tb=dT(det,vO.xz*dK.x+.31),tc=dT(det,vO.xy*dK.x+.67);
      vec4 tm=ta*wT.x+tb*wT.y+tc*wT.z;float cav=tm.a;diffuseColor.rgb*=.8+.24*cav;float md=0.;${mud ? `float mn=fbm(vO.zy*3.1+vO.x*2.),ms=fbm(vO.zx*13.+vO.y*9.);md=${mud === 1 ? 'smoothstep(.62,-.12,vO.y+(mn-.5)*1.1)*.9*smoothstep(.22,.6,ms+.18)+smoothstep(.66,.74,ms)*.5*smoothstep(1.1,.2,vO.y)' : '.12+.55*smoothstep(.35,.75,mn)'};md=clamp(md,0.,.92);diffuseColor.rgb=mix(diffuseColor.rgb,mudC*(.7+.5*mn),md);` : ''}`);
    f = f.replace('#include <roughnessmap_fragment>', terrain ? `float roughnessFactor=mix(mix(min(g1.b+.04,1.),.16,wet),dot(vec3(ra.b,rc.b,rb.b),wT),rockK);roughnessFactor=mix(roughnessFactor,.93,(1.-smoothstep(5.,9.,road))*(1.-wet)*gRef);` : `float roughnessFactor=mix(clamp(vMR.y*(.7+.6*tm.b),.05,1.),.96,md);`);
    f = f.replace('#include <metalnessmap_fragment>', terrain ? 'float metalnessFactor=0.;' : 'float metalnessFactor=vMR.x*(1.-md);');
    f = f.replace('#include <normal_fragment_maps>', terrain ? `
      float nf=1.-smoothstep(60.,220.,length(vViewPosition));
      vec3 dg=vec3(g1.x+g2.x*1.3,0.,g1.y+g2.y*1.3)*.62*(1.-wet*.85);
      vec3 dr=(vec3(0.,ra.y,ra.x)*wT.x+vec3(rc.x,0.,rc.y)*wT.y+vec3(rb.x,rb.y,0.)*wT.z)*1.05;
      normal=normalize(vM*normalize(nw+mix(dg,dr,rockK)*(.35+.65*nf)));` : `
      normal=normalize(normal+faceDirection*vM*((vec3(0.,ta.y,ta.x)*wT.x+vec3(tb.x,0.,tb.y)*wT.y+vec3(tc.x,tc.y,0.)*wT.z)*dK.y)/max(length(vM[0]),.001));`);
    f = f.replace('#include <aomap_fragment>', `float occ=cav${terrain ? '*vX.z' : '*vMR.z'};reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ*occ;${terrain ? 'reflectedLight.directDiffuse*=vX.w;reflectedLight.directSpecular*=vX.w;' : ''}`);
    if (still) f = f.replace('#include <dithering_fragment>', 'gl_FragColor.a=0.;');   // alpha marks what motion blur must leave alone
    s.fragmentShader = f;
  };
  return m;
}
// plain material (textured signs etc.); still = keep sharp under motion blur
function plain(o, still) { const m = new (o.basic ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial)(Object.assign(o.basic ? {} : { roughness: .6, metalness: 0 }, o.p)); m.defines = Object.assign(m.defines || {}, { SB: FX.tier.block, ST: FX.tier.taps }); m.customProgramCacheKey = () => 'pl' + !!still; if (still) m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a=0.;}'); }; return m; }

// ---------- 6. soft shadows: blocker search, then a penumbra as wide as the gap to the caster
{
  const K = THREE.ShaderChunk, a = K.shadowmap_pars_fragment;
  const s = a.indexOf('float shadow = 1.0;'), i = a.indexOf('#if defined( SHADOWMAP_TYPE_PCF )', s), j = a.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', i);
  K.shadowmap_pars_fragment = a.slice(0, s) + `
    #ifndef SB
    #define SB 5
    #define ST 10
    #endif
    vec3 qx=dFdx(shadowCoord.xyz),qy=dFdy(shadowCoord.xyz);float qd=qx.x*qy.y-qx.y*qy.x;
    vec2 qg=abs(qd)<1e-12?vec2(0.):clamp(vec2(qy.y*qx.z-qx.y*qy.z,qx.x*qy.z-qy.x*qx.z)/qd,-1.5,1.5);
    ` + a.slice(s, i) + `#if defined( SHADOWMAP_TYPE_PCF )
      float ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,bs=0.,bn=0.;
      for(int k=0;k<SB;k++){float r=sqrt((float(k)+.5)/float(SB))*.011,t=float(k)*2.39996+ph;vec2 o=vec2(cos(t),sin(t))*r;float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+o));if(d<shadowCoord.z+dot(qg,o)-.0005){bs+=d;bn+=1.;}}
      if(bn>0.){float pen=clamp((shadowCoord.z-bs/bn)*.14,1.3/shadowMapSize.x,.012);shadow=0.;
      for(int k=0;k<ST;k++){float r=sqrt((float(k)+.5)/float(ST))*pen,t=float(k)*2.39996+ph;vec2 o=vec2(cos(t),sin(t))*r;shadow+=texture2DCompare(shadowMap,shadowCoord.xy+o,shadowCoord.z+dot(qg,o)-pen*.05);}shadow/=float(ST);}
      vec2 ed=smoothstep(vec2(.5),vec2(.42),abs(shadowCoord.xy-.5));shadow=mix(1.,shadow,ed.x*ed.y);
    ` + a.slice(j);
}

// ---------- 5. HDR sky, also baked to a prefiltered light probe
const SKY = `${NOISE}
uniform vec3 zen,hor,sunD,sunC;
vec3 skyBase(vec3 e){float y=max(e.y,0.),g=max(dot(e,sunD),0.);vec3 c=mix(hor,zen,pow(smoothstep(0.,.5,y),.5));
  c+=sunC*(pow(g,6.)*.05+pow(g,48.)*.12+pow(g,500.)*.5)*(1.-.4*y);return c;}
vec3 skyFull(vec3 e,float disc){vec3 c=skyBase(e);float g=max(dot(e,sunD),0.);
  if(e.y>0.){vec2 p=e.xz/(e.y+.14)*1.5+TIMEU*.004;float w=fbm(p*.6+3.),d=smoothstep(.48,.8,fbm(p*1.5+w*1.3));
    float d2=smoothstep(.48,.8,fbm((p+sunD.xz*.22)*1.5+w*1.3));float a=d*smoothstep(.02,.22,e.y);
    vec3 cl=mix(hor*.75+zen*.35,sunC*.42+hor*.5,exp(-d2*1.7))+sunC*pow(g,10.)*(1.-d)*.7;c=mix(c,cl,a*.92);disc*=1.-a;}
  c+=sunC*disc*smoothstep(.99945,.99975,g)*28.;return c;}
`.replace('TIMEU', 'uT').replace('uniform vec3 zen', 'uniform float uT;uniform vec3 zen');
function skyUniforms(c, sun) { return { uT: TIME, zen: { value: v3(lin(c.sky[0])).multiplyScalar(c.skyK || 1) }, hor: { value: v3(lin(c.sky[1])).multiplyScalar(c.skyK || 1) }, sunD: { value: sun }, sunC: { value: v3(lin(c.light)).multiplyScalar(c.sunK) } }; }
function makeSky(c, sun, env) {
  const u = skyUniforms(c, sun); u.gnd = { value: v3(lin(c.ground[1])).multiplyScalar(.75) };
  return new THREE.Mesh(new THREE.SphereGeometry(env ? 50 : 1500, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, defines: env ? { ENV: 1 } : {},
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}',
    fragmentShader: `varying vec3 d;uniform vec3 gnd;${SKY}
      void main(){vec3 e=normalize(d);
      #ifdef ENV
      gl_FragColor=vec4(e.y<0.?mix(hor*.6,gnd,smoothstep(0.,-.15,e.y)):skyFull(e,0.),1.);
      #else
      gl_FragColor=vec4(skyFull(e,1.),1.);
      #endif
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` }));
}

// ---------- 7. water with a mirrored render of the world
const MIRROR = { tex: { value: null }, mat: { value: new THREE.Matrix4() } };
function makeWater(xs, zs, level, height, c, sun, sea) {
  const p = [], d = [], ix = [], w = xs.length;
  for (const z of zs) for (const x of xs) { p.push(x, level, z); d.push(Math.abs(x) > 400 || Math.abs(z) > 400 ? 20 : level - height(x, z)); }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const q = j * w + i; ix.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(d, 1)); g.setIndex(ix);
  const u = Object.assign(skyUniforms(c, sun), { mir: MIRROR.tex, mm: MIRROR.mat, on: { value: 0 }, wn: { value: detailMap('water') }, deep: { value: v3(lin(sea ? '#0a5f78' : c.rut)).multiplyScalar(sea ? 1 : .35) }, shal: { value: v3(lin(sea ? '#3fc4bd' : c.road)).multiplyScalar(sea ? 1 : .6) } });
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, uniforms: u, defines: c.lava && sea ? { SEA: 1, LAVA: 1 } : sea ? { SEA: 1 } : {},
    vertexShader: 'attribute float dep;varying float vD;varying vec3 vW;varying vec4 vM;uniform mat4 mm;void main(){vD=dep;vW=position;vM=mm*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float vD;varying vec3 vW;varying vec4 vM;uniform sampler2D mir,wn;uniform float on;uniform vec3 deep,shal;${SKY}
      void main(){if(vD<0.)discard;vec3 V=cameraPosition-vW;float L=length(V);V/=L;
      #ifdef LAVA
      vec2 q0=vW.xz*.05,fl=vec2(uT*.035,uT*.021);float w0=fbm(q0+fl),n1=fbm(q0*1.7+w0*2.2-fl),cr=abs(fbm(q0*2.6+n1*1.4+fl*.6)-.5)*2.;
      float hot=pow(1.-smoothstep(0.,.34,cr),2.)+smoothstep(.62,.8,n1)*.8+smoothstep(1.3,.0,vD)*.9;
      vec3 lc=mix(vec3(.018,.013,.012)*(.6+n1),vec3(5.5,1.15,.10),clamp(hot,0.,1.))+vec3(3.,1.6,.3)*max(hot-1.,0.);
      lc=mix(lc,hor*.7,smoothstep(300.,1500.,L)*.85);gl_FragColor=vec4(lc,1.);
      #else
      #ifdef SEA
      float sc=.045,am=.34;
      #else
      float sc=.16,am=.07;
      #endif
      vec2 a=texture2D(wn,vW.xz*sc+uT*vec2(.021,.013)).xy*2.-1.,b=texture2D(wn,vW.zx*sc*2.3-uT*vec2(.017,.026)).xy*2.-1.;
      vec2 w=(a+b*.6)*am/(1.+L*.012);vec3 N=normalize(vec3(w.x,1.,w.y));
      float F0=.03;
      #ifndef SEA
      F0=.12;
      #endif
      float F=F0+(1.-F0)*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);
      vec3 r=skyBase(R);if(on>.5){vec2 q=vM.xy/vM.w+w*.16;r=texture2D(mir,clamp(q,.002,.998)).rgb;}
      float dp=vD;vec3 body=mix(shal,deep,1.-exp(-dp*.55))*(sunC*max(sunD.y,0.)*.5+zen*.5);
      float al=1.-exp(-dp*3.2);
      vec3 c=mix(body,r,F);al=max(al,F);
      vec3 H=normalize(V+sunD);c+=sunC*pow(max(dot(N,H),0.),420.)*7.;
      #ifdef SEA
      float fo=smoothstep(.55,.0,dp+(vnoise(vW.xz*1.3+uT*.4)-.5)*.5+sin(uT*.9+vW.x*.05)*.12);c=mix(c,sunC*.42+zen*.3,fo*.8);al=max(al,fo*.8);
      #endif
      al*=smoothstep(0.,.05,vD);c=mix(c,hor*.82,smoothstep(170.,1500.,L));
      gl_FragColor=vec4(c,al);
      #endif
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` }));
  m.userData = { level, x: (xs[0] + xs[w - 1]) / 2, z: (zs[0] + zs[zs.length - 1]) / 2, sea, lava: c.lava && sea }; m.renderOrder = 2; return m;
}

// ---------- 8. particles: lit, soft against the scene, plus drifting weather
const SOFT = { tD: { value: null }, nf: { value: new THREE.Vector2(.2, 3200) }, soft: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, k: { value: 500 }, sunV: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, ambC: { value: new THREE.Vector3() } };
const SOFTGL = 'uniform sampler2D tD;uniform vec2 nf,res;uniform float soft;float fadeS(float z,float w){if(soft<.5)return 1.;float d=texture2D(tD,gl_FragCoord.xy/res).r;float s=nf.x*nf.y/(nf.y-d*(nf.y-nf.x));return clamp((s-z)/w,0.,1.);}';
function pointsMat(ambient) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: Object.assign({ uT: TIME, wind: { value: new THREE.Vector3() }, col: { value: new THREE.Vector4() }, sz: { value: .05 } }, SOFT),
    vertexShader: ambient ? `uniform float uT,k,sz;uniform vec3 wind;varying float vz,vA;void main(){vec3 B=vec3(44.,20.,44.);vec3 s=position*B+wind*uT+vec3(sin(uT*.7+position.x*40.),0.,cos(uT*.6+position.z*50.))*.7;vec3 r=mod(s-cameraPosition,B)-B*.5;vec4 p=viewMatrix*vec4(cameraPosition+r,1.);vz=-p.z;vA=smoothstep(22.,14.,length(r))*smoothstep(.8,3.,vz);gl_PointSize=clamp(sz*k/max(vz,.5),1.,14.);gl_Position=projectionMatrix*p;}`
      : 'attribute vec4 col;attribute float size,kind;varying vec4 c;varying float vz,kd,sd;uniform float k;void main(){c=col;kd=kind;sd=fract(position.x*.13+position.z*.17)*0.+float(gl_VertexID%97);vec4 p=viewMatrix*vec4(position,1.);vz=-p.z;gl_PointSize=min(size*k/max(vz,.5),k*.55);c.a*=smoothstep(1.,4.,vz);gl_Position=projectionMatrix*p;}',
    fragmentShader: ambient ? `uniform vec4 col;varying float vz,vA;${SOFTGL}void main(){float a=smoothstep(.5,.1,length(gl_PointCoord-.5))*col.a*vA*fadeS(vz,.3);gl_FragColor=vec4(col.rgb*a,a);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` : `varying vec4 c;varying float vz,kd,sd;uniform vec3 sunV,sunC,ambC;${NOISE}${SOFTGL}
      void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q);if(d>1.)discard;vec3 col;float a;
      if(kd<.5){float n=fbm(q*1.4+sd*3.7+c.a);a=smoothstep(1.,.15,d+(n-.5)*1.1)*c.a*fadeS(vz,1.1);vec3 N=normalize(vec3(q.x,-q.y,sqrt(max(0.,1.-d*d))+.25)+(n-.5)*.8);
        float wr=max(0.,dot(N,sunV)*.55+.45),th=pow(max(0.,-sunV.z),3.)*.6;col=c.rgb*(sunC*(wr*.75+th*(1.-a))+ambC*.8);gl_FragColor=vec4(col*a,a);}
      else if(kd<1.5){a=smoothstep(1.,.0,d)*c.a*fadeS(vz,.4);gl_FragColor=vec4(c.rgb*a,0.);}
      else{a=smoothstep(1.,.5,d)*c.a*fadeS(vz,.2);col=c.rgb*(ambC+sunC*.4)+sunC*smoothstep(.45,0.,length(q-vec2(-.3,-.35)))*.8;gl_FragColor=vec4(col*a,a);}
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` });
}

// ---------- post: occlusion, 9. volumetric light, bloom, 10. motion blur, 11. colour grade
class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.cut = true; this.n = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.scene.add(this.q);
    this.vcam = new THREE.PerspectiveCamera(); const V2 = () => ({ value: new THREE.Vector2() }), M4 = () => ({ value: new THREE.Matrix4() }), T = () => ({ value: null });
    const mk = (fs, u, d) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, defines: d || {}, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;\n' + fs });
    this.light = mk(`#include <packing>
      ${NOISE}
      uniform sampler2D tD,tS;uniform mat4 iP,iV,sM,P;uniform vec3 cp,sunD,sunC;uniform vec3 sunS;uniform vec2 px;uniform float dens,uT,shOn;
      vec3 vp(vec2 u){vec4 p=iP*vec4(u*2.-1.,texture2D(tD,u).r*2.-1.,1.);return p.xyz/p.w;}
      void main(){float z=texture2D(tD,v).r;vec3 p=vp(v);float j=ign(gl_FragCoord.xy),ao=1.;
      #if AO>0
      if(z<.99999&&-p.z<130.){vec3 a=vp(v+vec2(px.x,0.))-p,b=p-vp(v-vec2(px.x,0.)),c=vp(v+vec2(0.,px.y))-p,d=p-vp(v-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));float R=1.5,rs=min(R*P[1][1]*.5/-p.z,.16),s=0.;
        for(int i=0;i<AO;i++){float f=(float(i)+j)/float(AO),t=float(i)*2.39996+j*6.2832;vec2 o=vec2(cos(t),sin(t))*f*rs;o.x*=px.x/px.y;vec3 w=vp(v+o)-p;float l=dot(w,w);s+=max(0.,dot(w,n)-.03+p.z*.0012)/(l+.02)*max(0.,1.-l/(R*R));}
        ao=mix(max(0.,1.-s*2.1/float(AO)),1.,smoothstep(60.,130.,-p.z));}
      #endif
      vec3 wp=(iV*vec4(p,1.)).xyz,rd=wp-cp;float L=length(rd);rd/=L;float mu=dot(rd,sunD);
      float ph=.35+.65*(.36/pow(1.64-1.6*mu,1.5));float acc=0.;
      #if VOL>0
      float mx=min(L,52.),st=mx/float(VOL);
      for(int i=0;i<VOL;i++){vec3 q=cp+rd*st*(float(i)+j);vec4 s=sM*vec4(q,1.);float lit=1.;if(shOn>.5&&all(lessThan(abs(s.xy-.5),vec2(.49))))lit=step(s.z-.001,unpackRGBAToDepth(texture2D(tS,s.xy)));
        float nz=.55+.9*vnoise(q.xz*.12+vec2(uT*.35,q.y*.2));acc+=lit*nz;}
      acc*=st*dens;
      #endif
      float ray=0.;if(sunS.z>0.){vec2 dl=(sunS.xy-v)/12.;vec2 u=v+dl*j;for(int i=0;i<12;i++){if(all(lessThan(abs(u-.5),vec2(.5))))ray+=step(.99999,texture2D(tD,u).r);u+=dl;}ray=ray/12.*pow(max(mu,0.),14.)*.16;}
      gl_FragColor=vec4(sunC*(acc*ph+ray*.24),ao);}`,
      { tD: T(), tS: T(), iP: M4(), iV: M4(), sM: M4(), P: M4(), cp: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sunS: { value: new THREE.Vector3() }, px: V2(), dens: { value: .004 }, uT: TIME, shOn: { value: 0 } });
    this.smooth = mk(`uniform sampler2D t,tD;uniform vec2 px,nf;float lz(vec2 u){float d=texture2D(tD,u).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
      void main(){float z=lz(v),w=0.;vec4 s=vec4(0.);for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 u=v+(vec2(float(i),float(j))-1.5)*px;float k=exp(-abs(lz(u)-z)*6./(1.+z*.12))+.0001;s+=texture2D(t,u)*k;w+=k;}gl_FragColor=s/w;}`, { t: T(), tD: T(), px: V2(), nf: SOFT.nf });
    this.mix = mk(`uniform sampler2D tS,tL,tP;void main(){vec4 s=texture2D(tS,v),l=texture2D(tL,v),p=texture2D(tP,v);vec3 c=min(s.rgb,vec3(60.))*l.a+l.rgb;c=c*(1.-p.a)+p.rgb;gl_FragColor=vec4(c,s.a);}`, { tS: T(), tL: T(), tP: T() });
    this.bright = mk(`uniform sampler2D t;uniform vec2 px;void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.);vec3 c=min(texture2D(t,v+o*px).rgb,vec3(24.));float l=max(c.r,max(c.g,c.b));s+=c*max(0.,l-1.15)/max(l,.001)/(1.+l*.08);}gl_FragColor=vec4(s*.25,1.);}`, { t: T(), px: V2() });
    this.gauss = mk(`uniform sampler2D t;uniform vec2 d;void main(){vec3 s=texture2D(t,v).rgb*.196;s+=(texture2D(t,v+d*1.41).rgb+texture2D(t,v-d*1.41).rgb)*.297;s+=(texture2D(t,v+d*3.29).rgb+texture2D(t,v-d*3.29).rgb)*.094;s+=(texture2D(t,v+d*5.2).rgb+texture2D(t,v-d*5.2).rgb)*.011;gl_FragColor=vec4(s,1.);}`, { t: T(), d: V2() });
    this.grade = mk(`${NOISE}
      uniform sampler2D t,tB,tC,tD;uniform mat4 iVP,pVP;uniform float mb,expo,sat,con,uT;uniform vec3 tint,lift,gain;
      vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
      void main(){vec4 s=texture2D(t,v);vec3 c=s.rgb;
      #if BLUR>0
      if(mb>0.&&s.a>.5){vec4 w=iVP*vec4(v*2.-1.,texture2D(tD,v).r*2.-1.,1.);w/=w.w;vec4 q=pVP*w;vec2 d=(v-(q.xy/q.w*.5+.5))*mb;float l=length(d);if(q.w>0.&&l>.0006){d*=min(1.,.045/l);float n=1.,j=ign(gl_FragCoord.xy)-.5;for(int i=0;i<BLUR;i++){vec4 k=texture2D(t,clamp(v+d*((float(i)+.5+j)/float(BLUR)-.5),.001,.999));float o=smoothstep(.3,.9,k.a);c+=k.rgb*o;n+=o;}c/=n;}}
      #endif
      c+=texture2D(tB,v).rgb*.1+texture2D(tC,v).rgb*.09;
      c=aces(c*tint*expo/.6);c=mix(c*12.92,1.055*pow(max(c,vec3(.0001)),vec3(.41667))-.055,step(.0031308,c));
      float y=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(y),c,sat);c=(c-.5)*con+.5;c=c*gain+lift*(1.-y)*(1.-y);
      vec2 e=v-.5;c*=1.-dot(e,e)*.55;c+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)*.018;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`,
      { t: T(), tB: T(), tC: T(), tD: T(), iVP: M4(), pVP: M4(), mb: { value: 0 }, expo: { value: 1 }, sat: { value: 1 }, con: { value: 1 }, uT: TIME, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) } });
  }
  size(w, h) {
    for (const k in this.rt) this.rt[k].dispose(); const Q = FX.tier, H = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), Object.assign({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o));
    this.w = w; this.h = h; const main = new THREE.WebGLMultisampleRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false }); main.samples = Q.msaa; main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); main.depthTexture.minFilter = main.depthTexture.magFilter = THREE.NearestFilter;
    this.rt = { main, l1: H(w / 2, h / 2), l2: H(w / 2, h / 2), p: H(w / 2, h / 2), mix: H(w, h), b1: H(w / 4, h / 4), b2: H(w / 4, h / 4), c1: H(w / 16, h / 16), c2: H(w / 16, h / 16), refl: H(w * (Q.refl || .01), h * (Q.refl || .01), { depthBuffer: true }) };
    this.light.defines = { AO: Q.ao, VOL: Q.vol }; this.grade.defines = { BLUR: Q.blur }; this.light.needsUpdate = this.grade.needsUpdate = true; MIRROR.tex.value = this.rt.refl.texture; this.cut = true;
  }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  mirror(scene, cam, world, hide) {
    let best = null, bd = 1e9; const e = cam.position;
    for (const w of world.waters) { const u = w.userData, d = u.sea ? 0 : Math.hypot(u.x - e.x, u.z - e.z); w.material.uniforms.on.value = 0; if (u.lava) continue; if (d < bd && e.y > u.level) { bd = d; best = w; } }
    if (!best || !FX.tier.refl || bd > 110) return;
    best.material.uniforms.on.value = 1; if (this.n % FX.tier.every && this.lastW === best) return; this.lastW = best;
    const y = best.userData.level, c = this.vcam, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    c.position.set(e.x, 2 * y - e.y, e.z); c.up.set(-up.x, up.y, -up.z).multiplyScalar(1); c.up.set(up.x, -up.y, up.z).negate(); c.lookAt(e.x + f.x, 2 * y - e.y - f.y, e.z + f.z); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix);
    MIRROR.mat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .02).applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), E = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(k.x) + E[8]) / E[0], (Math.sign(k.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); k.multiplyScalar(2 / k.dot(q)); E[2] = k.x; E[6] = k.y; E[10] = k.z + 1; E[14] = k.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.rt.refl); this.r.render(scene, c); this.r.shadowMap.autoUpdate = au; hide.forEach((o, i) => o.visible = was[i]);
  }
  render(scene, fx, cam, world, dt, hide) {
    const R = this.r, t = this.rt, Q = FX.tier, c = world.course, sm = world.dir.shadow, W = this.w, H = this.h; this.n++;
    cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); R.autoClear = true;
    if (sm.map) this.mirror(scene, cam, world, hide);
    R.setRenderTarget(t.main); R.render(scene, cam); const D = t.main.depthTexture;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const sunP = new THREE.Vector4(world.sun.x, world.sun.y, world.sun.z, 0).applyMatrix4(this.vp);
    let u = this.light.uniforms; u.tD.value = D; u.tS.value = sm.map && sm.map.texture; u.shOn.value = sm.map ? 1 : 0; u.iP.value.copy(cam.projectionMatrixInverse); u.P.value.copy(cam.projectionMatrix); u.iV.value.copy(cam.matrixWorld); u.sM.value.copy(sm.matrix); u.cp.value.copy(cam.position); u.sunD.value.copy(world.sun); u.sunC.value.copy(world.sunC); u.sunS.value.set(sunP.x / sunP.w * .5 + .5, sunP.y / sunP.w * .5 + .5, sunP.w); u.px.value.set(2 / W, 2 / H); u.dens.value = c.dens;
    this.pass(this.light, t.l1); u = this.smooth.uniforms; u.t.value = t.l1.texture; u.tD.value = D; u.px.value.set(2 / W, 2 / H); this.pass(this.smooth, t.l2);
    SOFT.tD.value = D; SOFT.soft.value = 1; SOFT.res.value.set(W / 2 | 0, H / 2 | 0); R.setRenderTarget(t.p); R.render(fx, cam); SOFT.tD.value = null;
    u = this.mix.uniforms; u.tS.value = t.main.texture; u.tL.value = t.l2.texture; u.tP.value = t.p.texture; this.pass(this.mix, t.mix);
    this.bright.uniforms.t.value = t.mix.texture; this.bright.uniforms.px.value.set(1 / W, 1 / H); this.pass(this.bright, t.b1);
    const G = (a, b, x, y) => { this.gauss.uniforms.t.value = a.texture; this.gauss.uniforms.d.value.set(x, y); this.pass(this.gauss, b); };
    G(t.b1, t.b2, 4 / W, 0); G(t.b2, t.b1, 0, 4 / H); G(t.b1, t.c1, 8 / W, 0); G(t.c1, t.c2, 0, 16 / H); G(t.c2, t.c1, 16 / W, 0);
    u = this.grade.uniforms; u.t.value = t.mix.texture; u.tB.value = t.b1.texture; u.tC.value = t.c1.texture; u.tD.value = D; u.iVP.value.copy(this.vp).invert(); u.pVP.value.copy(this.cut ? this.vp : this.prev); u.mb.value = this.blurOn ? clamp(.008 / dt, .06, 1) : 0;
    const g = c.grade; u.expo.value = g.expo; u.sat.value = g.sat; u.con.value = g.con; u.tint.value.set(...g.tint); u.lift.value.set(...g.lift); u.gain.value.set(...g.gain);
    this.pass(this.grade, null); this.prev.copy(this.vp); this.cut = false;
  }
}
