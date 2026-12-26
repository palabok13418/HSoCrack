// SPDX-License-Identifier: GPL-3.0-only
// Adapted from TeamBitChord/BitChord-PC app/src/shell/MeshBackdrop.tsx
// and app/src/lib/meshPalette.ts. The shader and cover-derived palette follow
// the upstream full-screen player implementation.
const GRID = 4;
const FALLBACK = {
  deep: [0.07, 0.07, 0.085],
  prim: [0.16, 0.16, 0.19],
  acc: [0.28, 0.28, 0.33],
};
const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uPrim;
uniform vec3 uAcc;
uniform vec4 uOrbit;
uniform vec2 uRot;
vec2 rotVec(vec2 cs, vec2 v) {
  return vec2(cs.x * v.x - cs.y * v.y, cs.y * v.x + cs.x * v.y);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = clamp(uRes.x / max(uRes.y, 1.0), 0.7, 2.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime;
  vec2 d1 = p - uOrbit.xy;
  vec2 d2 = p - uOrbit.zw;
  vec2 d3 = p + uOrbit.xy * 0.65;
  float pool1 = exp(-dot(d1, d1) * 1.35);
  float pool2 = exp(-dot(d2, d2) * 1.65);
  float pool3 = exp(-dot(d3, d3) * 1.15);
  vec3 color = uDeep;
  color = mix(color, uPrim, clamp(pool1 * 0.76 + pool3 * 0.32, 0.0, 0.86));
  color = mix(color, uAcc * 0.88, clamp(pool2 * 0.46, 0.0, 0.56));
  vec2 rp = rotVec(uRot, p);
  float curve = 0.16 * sin(rp.x * 1.85 + t * 0.055) + 0.06 * cos(rp.x * 1.1 - t * 0.038);
  float dist = rp.y - curve;
  float halo = exp(-dist * dist * 6.5);
  float core = exp(-dist * dist * 20.0);
  vec3 lineTint = mix(uPrim, uAcc, 0.72);
  color = mix(color, lineTint, halo * 0.44);
  color += lineTint * (core * 0.28);
  color = clamp(color, 0.0, 1.0);
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.22);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 0.44) {
    float target = 0.44 + (luma - 0.44) * 0.28;
    color *= target / luma;
  }
  float vig = 1.0 - 0.24 * dot(uv - 0.5, uv - 0.5) * 2.2;
  color *= clamp(vig, 0.70, 1.0);
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-4) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6
    : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6;
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  if (s <= 1e-4) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const hue = (t) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1/6) return p + (q-p)*6*x;
    if (x < 1/2) return q;
    if (x < 2/3) return p + (q-p)*(2/3-x)*6;
    return p;
  };
  return [clamp(hue(h+1/3),0,1),clamp(hue(h),0,1),clamp(hue(h-1/3),0,1)];
}
function shapeHsl(h,s,targetLuma) {
  let rgb = hslToRgb(h,s,targetLuma);
  const y = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  if (y > 1e-4) rgb = hslToRgb(h,s,clamp(targetLuma+(targetLuma-y)*.75,.05,.72));
  return rgb;
}
function paletteFromPixels(data) {
  const bins = Array.from({length:12},()=>({w:0,r:0,g:0,b:0}));
  let sumR=0,sumG=0,sumB=0,sumL=0,sumS=0,count=0;
  for(let i=0;i+2<data.length;i+=4){
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,[h,s,l]=rgbToHsl(r,g,b);
    sumR+=r;sumG+=g;sumB+=b;sumL+=l;sumS+=s;count++;
    const w=s*s*Math.sin(Math.PI*l);
    if(w>.008){const bin=bins[Math.floor(h*12)%12];bin.w+=w;bin.r+=r*w;bin.g+=g*w;bin.b+=b*w;}
  }
  if(!count)return FALLBACK;
  const avgL=sumL/count,avgS=sumS/count;
  let bestIdx=0;
  for(let i=1;i<12;i++)if(bins[i].w>bins[bestIdx].w)bestIdx=i;
  const best=bins[bestIdx];
  if(best.w/count<.012||avgS<.08){
    const [nh,ns]=rgbToHsl(sumR/count,sumG/count,sumB/count),s=Math.min(ns,.07),k=avgL<.18?.78:1;
    return {deep:hslToRgb(nh,s,.08*k),prim:hslToRgb(nh,s,.17*k),acc:hslToRgb(nh,s,.3*k)};
  }
  const [ph,ps,pl]=rgbToHsl(best.r/best.w,best.g/best.w,best.b/best.w);
  let second=-1;
  for(let i=0;i<12;i++){const dist=Math.min(Math.abs(i-bestIdx),12-Math.abs(i-bestIdx));if(dist<2)continue;if(bins[i].w>=best.w*.25&&(second===-1||bins[i].w>bins[second].w))second=i;}
  const [ah,as,al]=second!==-1?rgbToHsl(bins[second].r/bins[second].w,bins[second].g/bins[second].w,bins[second].b/bins[second].w):[(ph+.06)%1,ps,pl];
  const darkScale=avgL<.18?.72+(avgL/.18)*.28:1;
  return {
    deep:shapeHsl(ph,clamp(ps*.85,.24,.58),clamp(.08+pl*.05,.07,.12)*darkScale),
    prim:shapeHsl(ph,clamp(ps*1.12,.42,.76),clamp(.18+pl*.1,.17,.27)*darkScale),
    acc:shapeHsl(ah,clamp(as*1.18,.48,.84),clamp(.28+al*.12,.28,.4)*darkScale),
  };
}
function mix(a,b,k){return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];}
function cssRgb(c,a){return `rgb(${Math.round(c[0]*255)} ${Math.round(c[1]*255)} ${Math.round(c[2]*255)} / ${a})`;}
function gradient(t){return [
  `radial-gradient(circle at 22% 28%, ${cssRgb(t.prim,.85)} 0%, transparent 65%)`,
  `radial-gradient(circle at 78% 72%, ${cssRgb(t.acc,.58)} 0%, transparent 62%)`,
  `linear-gradient(${cssRgb(t.deep,1)}, ${cssRgb(t.deep,1)})`,
].join(', ');}
function sampleArtwork(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(FALLBACK);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      try {
        const side=24,canvas=document.createElement('canvas');
        canvas.width=canvas.height=side;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(image,0,0,side,side);
        resolve(paletteFromPixels(ctx.getImageData(0,0,side,side).data));
      } catch { resolve(FALLBACK); }
    };
    image.onerror=()=>resolve(FALLBACK);
    image.src=url;
  });
}
function canvasRenderer(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return null;
  const sw = 64, sh = 40;
  canvas.width = sw; canvas.height = sh;
  return {
    resize() {},
    draw(seconds, trioA, trioB, mixK) {
      const deep = mixK > .001 ? mix(trioA.deep, trioB.deep, mixK) : trioA.deep;
      const prim = mixK > .001 ? mix(trioA.prim, trioB.prim, mixK) : trioA.prim;
      const acc = mixK > .001 ? mix(trioA.acc, trioB.acc, mixK) : trioA.acc;
      context.fillStyle = cssRgb(deep, 1);
      context.fillRect(0, 0, sw, sh);
      for (let i = 0; i < GRID * GRID; i++) {
        const col = i % GRID, row = Math.floor(i / GRID);
        const cx = ((col + .5) / GRID + .12 * Math.sin(seconds * .024 + i)) * sw;
        const cy = ((row + .5) / GRID + .12 * Math.cos(seconds * .019 + i)) * sh;
        const tint = (col + row) % 2 === 0 ? prim : acc;
        const radial = context.createRadialGradient(cx, cy, 0, cx, cy, .7 * Math.max(sw, sh));
        radial.addColorStop(0, cssRgb(tint, .85));
        radial.addColorStop(1, cssRgb(tint, 0));
        context.fillStyle = radial;
        context.fillRect(0, 0, sw, sh);
      }
    },
  };
}
function compile(gl,type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null;}
  return shader;
}
function createRenderer(canvas){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
  if(!gl)return null;
  const vertex=compile(gl,gl.VERTEX_SHADER,VERTEX),fragment=compile(gl,gl.FRAGMENT_SHADER,FRAGMENT);
  if(!vertex||!fragment)return null;
  const program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const u={res:gl.getUniformLocation(program,'uRes'),time:gl.getUniformLocation(program,'uTime'),deep:gl.getUniformLocation(program,'uDeep'),prim:gl.getUniformLocation(program,'uPrim'),acc:gl.getUniformLocation(program,'uAcc'),orbit:gl.getUniformLocation(program,'uOrbit'),rot:gl.getUniformLocation(program,'uRot')};
  let width=1280,height=720;
  const resize=(w,h)=>{
    const cap=1440/Math.max(w,h,1440),scale=Math.min(window.devicePixelRatio||1,1)*cap;
    width=Math.max(1,Math.round(w*scale));height=Math.max(1,Math.round(h*scale));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);
  };
  return {
    resize,
    draw(seconds,a,b,k){
      const d=k>.001?mix(a.deep,b.deep,k):a.deep,p=k>.001?mix(a.prim,b.prim,k):a.prim,c=k>.001?mix(a.acc,b.acc,k):a.acc;
      const angle=-.26+.14*Math.sin(seconds*.022);
      gl.uniform2f(u.res,width,height);gl.uniform1f(u.time,seconds);
      gl.uniform3f(u.deep,...d);gl.uniform3f(u.prim,...p);gl.uniform3f(u.acc,...c);
      gl.uniform4f(u.orbit,-.42+.18*Math.sin(seconds*.024),-.18+.14*Math.cos(seconds*.019),.44+.16*Math.cos(seconds*.021),.16+.15*Math.sin(seconds*.017));
      gl.uniform2f(u.rot,Math.cos(angle),Math.sin(angle));gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
}

export class BitChordMeshBackdrop {
  constructor(host) {
    this.host=host;this.canvas=document.createElement('canvas');this.canvas.className='mesh-canvas';
    this.renderer=createRenderer(this.canvas)||canvasRenderer(this.canvas);this.url=null;this.seconds=0;this.playing=false;this.frame=0;this.timer=0;
    this.trioA=FALLBACK;this.trioB=FALLBACK;this.fadeStart=-Infinity;this.last=performance.now();this.disposed=false;
    this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.onMotion=()=>{this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;this.wake();};
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',this.onMotion);
    this.host.append(this.canvas);
    this.resize();
    this.resizeObserver=new ResizeObserver(()=>this.resize());
    this.resizeObserver.observe(this.host);
    document.addEventListener('visibilitychange',this.onVisibility=()=>{if(!document.hidden)this.wake();});
    this.wake();
  }
  resize(){
    const w=this.host.clientWidth||window.innerWidth,h=this.host.clientHeight||window.innerHeight;
    if(this.renderer)this.renderer.resize(w,h);
    this.draw();
  }
  async setArtwork(url){
    const requestedUrl=String(url||'');
    const previousUrl=this.url;
    if(previousUrl===requestedUrl)return;
    this.url=requestedUrl;
    const next=await sampleArtwork(requestedUrl);
    if(this.disposed||this.url!==requestedUrl)return;
    const hadArtwork=Boolean(previousUrl);
    this.trioA=hadArtwork?this.trioB:next;
    this.trioB=next;
    this.fadeStart=hadArtwork?performance.now():-Infinity;
    this.host.style.background=gradient(next);
    this.wake();
  }
  setPlaying(value){this.playing=Boolean(value);this.wake();}
  draw(){
    if(this.renderer){const k=this.fadeStart===-Infinity?0:clamp((performance.now()-this.fadeStart)/1400,0,1);this.renderer.draw(this.seconds,this.trioA,this.trioB,1-Math.pow(1-k,3));}
    else this.host.style.background=gradient(this.trioB);
  }
  wake(){
    if(this.disposed||this.frame||this.timer||document.hidden)return;
    this.last=performance.now();
    this.frame=requestAnimationFrame(this.tick=(now)=>{
      this.frame=0;
      if(document.hidden)return;
      if(this.playing&&!this.reduced)this.seconds+=Math.min(now-this.last,100)/1000;
      this.last=now;this.draw();
      const fading=this.fadeStart!==-Infinity&&(now-this.fadeStart)<1400;
      if((this.playing&&!this.reduced)||fading){
        this.timer=setTimeout(()=>{this.timer=0;if(!document.hidden)this.wake();},Math.max(0,1000/30-4));
      }
    });
  }
  dispose(){
    this.disposed=true;cancelAnimationFrame(this.frame);clearTimeout(this.timer);
    this.resizeObserver?.disconnect();document.removeEventListener('visibilitychange',this.onVisibility);
    window.matchMedia('(prefers-reduced-motion: reduce)').removeEventListener?.('change',this.onMotion);
    this.canvas.remove();
  }
}
