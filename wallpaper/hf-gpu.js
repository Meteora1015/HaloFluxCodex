/* HALOFLUX by Ryder191 — local noncommercial modification. See LICENSE.
 * Instanced WebGL2 renderer for the original stage. Animation state, path
 * generation and the ring's micro-typography stay in the original script. */
'use strict';
function createHaloGPU(){
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {antialias:false, alpha:false, depth:false,
    stencil:false, preserveDrawingBuffer:false, failIfMajorPerformanceCaveat:true});
  if(!gl) return null;
  const G=gl;
  const max=G.getParameter(G.MAX_TEXTURE_SIZE);
  if(max<4096) return null;
  const header='#version 300 es\nprecision highp float;\n';
  function program(v,f,names){
    const p=G.createProgram();
    for(const [type,source] of [[G.VERTEX_SHADER,v],[G.FRAGMENT_SHADER,f]]){
      const sh=G.createShader(type);
      G.shaderSource(sh,header+source);
      G.compileShader(sh);
      G.attachShader(p,sh); G.deleteShader(sh);
    }
    G.linkProgram(p);
    if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p)||'GL shader link');
    const result={p};
    for(const n of names.split(' ')) result[n]=G.getUniformLocation(p,n);
    return result;
  }
  // Framebuffers and image textures use top-left logical coordinates.
  const quad=`
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0,1);
    }`;
  const fill=program(quad,`
    out vec4 pixel;
    uniform vec4 value;
    void main(){pixel=value;}`, 'value');
  // The inner trails use exactly two inks. Store their two contributions
  // separately. Linear filtering, decay and source-over commute with this
  // two-colour basis, including where the paths overlap.
  const samples=`
    uniform sampler2D trails,lanes;
    uniform vec2 laneRange;
    vec3 trailColor(vec2 st){
      vec2 weights=texture(trails,vec2(st.x,1.-st.y)).rg;
      return (weights.x*vec3(240,166,198)+weights.y*vec3(250,251,255))/255.;
    }
    vec3 laneColor(vec2 st){
      return texture(lanes,vec2(st.x*laneRange.x+laneRange.y,st.y)).rgb;
    }`;
  const scene=program(quad,samples+`
    in vec2 uv;
    out vec4 pixel;
    uniform vec2 size,viewport,center,eye,spin,webEye;
    uniform float zoom,webZoom,side,dim,shadow,atmos,trailGain;
    uniform vec3 radii,weight;
    uniform sampler2D base,p0,p1,p2,farLayer;
    void main(){
      vec2 pos=uv*viewport-size*.5;
      vec2 world=pos/zoom+eye, d=world-center;
      float r=length(d), edge=max(fwidth(r),.001);
      vec3 color=vec3(8,9,11)/255.;
      vec2 b=pos/webZoom+webEye-center;
      if(dot(b,b)<side*side*.25){
        vec2 st=vec2(dot(b,spin),dot(b,vec2(-spin.y,spin.x)))/side+.5;
        vec4 bg=texture(base,st);
        color=color*(1.-bg.a)+bg.rgb+texture(p0,st).rgb*weight.x+
          texture(p1,st).rgb*weight.y+texture(p2,st).rgb*weight.z+
          trailColor(st)*trailGain;
      }
      if(shadow>0. && r<radii.x) color=mix(color,vec3(4,5,6)/255.,clamp((r-radii.x+110.)/110.,0.,1.)*shadow);
      if(r>radii.y-2.){
        color+=laneColor(world/size)+dim*texture(farLayer,vec2(uv.x,1.-uv.y)).rgb;
        if(atmos>0. && r>=radii.y){
          float t=clamp((r-radii.y)/(radii.z-radii.y)/.7,0.,1.);
          color+=t<.4 ? mix(vec3(190,180,240)*min(1.,.07*atmos),vec3(150,145,210)*min(1.,.028*atmos),t/.4)/255. :
             vec3(150,145,210)*min(1.,.028*atmos)*(1.-t)/153.;
        }
      }
      float band=clamp(.5+min(r-radii.x,radii.y-r)/edge,0.,1.);
      pixel=vec4(mix(color,vec3(4,5,6)/255.,band),1.);
    }`, 'size viewport center eye spin webEye zoom webZoom side dim shadow atmos radii weight base p0 p1 p2 trails lanes farLayer trailGain laneRange');
  // Common flat stage: all layers share one camera. Interpolate the affine
  // coordinates, and only sample the layers visible at this radius.
  const simple=program(`
    out vec2 uv,d,st,laneUV;
    uniform vec2 size,viewport,center,eye,spin;
    uniform float zoom,side;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0,1);
      vec2 world=(uv*viewport-size*.5)/zoom+eye;
      d=world-center;
      laneUV=world/size;
      st=vec2(dot(d,spin),dot(d,vec2(-spin.y,spin.x)))/side+.5;
    }`,samples+`
    in vec2 uv,d,st,laneUV;
    uniform vec3 radii,weight;
    uniform float dim,trailGain;
    uniform sampler2D base,p0,p1,p2,farLayer;
    out vec4 pixel;
    void main(){
      float r=length(d),edge=max(fwidth(r),.001);
      float band=clamp(.5+min(r-radii.x,radii.y-r)/edge,0.,1.);
      vec3 c=vec3(8,9,11)/255.;
      if(r<radii.x+2.){
        vec4 bg=texture(base,st);
        c=c*(1.-bg.a)+bg.rgb+texture(p0,st).rgb*weight.x+
          texture(p1,st).rgb*weight.y+texture(p2,st).rgb*weight.z+
          trailColor(st)*trailGain;
      }else if(r>radii.y-2.){
        c+=laneColor(laneUV)+dim*texture(farLayer,vec2(uv.x,1.-uv.y)).rgb;
      }
      pixel=vec4(mix(c,vec3(4,5,6)/255.,band),1.);
    }`, 'size viewport center eye spin zoom side dim radii weight base p0 p1 p2 trails lanes farLayer trailGain laneRange');
  // A segment is one instance, expanded to a screen-aligned antialiased stroke.
  // The four data fields after its endpoints are width, opacity, palette and cap.
  const stroke=program(`
    layout(location=0) in vec4 ends;
    layout(location=1) in vec4 ink;
    uniform vec2 scale,pan;
    uniform vec2 rimTurn;
    uniform vec3 rimInk;
    uniform float k;
    out vec2 pos;
    flat out vec4 style;
    flat out float len;
    out float radius;
    uniform vec2 center;
    void main(){
      vec4 pts=ends;
      if(rimInk.x>0.){
        mat2 rot=mat2(rimTurn,vec2(-rimTurn.y,rimTurn.x));
        pts=vec4(rot*ends.xy,rot*ends.zw);
      }
      vec2 delta=pts.zw-pts.xy;
      float l=max(length(delta),.00001);
      vec2 axis=delta/l;
      len=l*k; style=vec4(ink.x*k,ink.yzw);
      if(rimInk.x>0.)style=vec4(rimInk.x*k,rimInk.yz,0.);
      float outer=style.x*.5+.51;
      vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
      pos=mix(vec2(-outer),vec2(len+outer,outer),corner);
      vec2 point=pts.xy*k+mat2(axis,vec2(-axis.y,axis.x))*pos;
      gl_Position=vec4((point+pan)*scale+vec2(-1.,1.),0.,1.);
      radius=style.z<3.?length(point/k-center):0.;
    }`,`
    in vec2 pos;
    in float radius;
    flat in float len;
    flat in vec4 style;
    uniform vec2 radial;
    uniform float inkGain;
    out vec4 pixel;
    vec4 beam(int id){
      float a=clamp((radius-radial.x)*radial.y,0.,1.);
      vec4 lo,mid,hi;
      float split=.3;
      if(id==0){lo=vec4(248,248,255,1);mid=vec4(228,226,242,.8);hi=vec4(190,190,214,.3);split=.35;}
      else if(id==1){lo=vec4(240,236,255,1);mid=vec4(196,182,244,.82);hi=vec4(160,140,228,.3);}
      else{lo=vec4(225,245,242,1);mid=vec4(176,214,210,.8);hi=vec4(140,180,186,.3);}
      return a<split?mix(lo,mid,a/split):mix(mid,hi,(a-split)/(1.-split));
    }
    void main(){
      float hw=style.x*.5;
      float ends=max(-pos.x,pos.x-len);
      float perp=abs(pos.y);
      float a=style.w>.5 ? clamp(hw+.5-length(vec2(max(0.,ends),perp)),0.,min(1.,style.x)) :
        clamp(.5-ends,0.,1.)*clamp(hw+.5-perp,0.,min(1.,style.x));
      int id=int(style.z);
      vec4 c=vec4(255,255,255,1);
      if(id<3)c=beam(id);
      else if(id==4)c.rgb=vec3(232,235,242);
      else if(id==5)c.rgb=vec3(240,242,248);
      else if(id==6)c.rgb=vec3(230,233,240);
      else if(id==7)c.rgb=vec3(255,0,0);
      else if(id==8)c.rgb=vec3(0,255,0);
      else if(id==9)c.rgb=vec3(200,190,250);
      else if(id==10)c.rgb=vec3(102,228,203);
      else if(id==11)c.rgb=vec3(220,226,232);
      else if(id==12)c.rgb=vec3(188,179,236);
      else if(id==13)c.rgb=vec3(155,222,214);
      else if(id==14)c.rgb=vec3(237,171,197);
      pixel=vec4(c.rgb*(inkGain/255.),1.)*(style.y*a*c.a);
    }`,'scale pan k center radial inkGain rimTurn rimInk');
  const cardsGL=program(`
    layout(location=0) in vec4 turn;
    layout(location=1) in vec4 subrect;
    uniform vec2 size,origin;
    uniform vec3 band;
    out vec2 uv;
    out float flash;
    void main(){
      vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
      vec2 p=vec2(band.x+corner.x*band.y,(corner.y-.5)*turn.z);
      p=origin+band.z*mat2(turn.xy,vec2(-turn.y,turn.x))*p;
      gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      uv=subrect.xy+corner*subrect.zw;
      flash=turn.w;
    }`,`
    in vec2 uv;
    in float flash;
    out vec4 pixel;
    uniform sampler2D atlas;
    void main(){
      vec4 c=texture(atlas,uv);
      pixel=vec4(c.rgb*(1.+flash),c.a);
    }`,'size origin band atlas');
  // Keep exact circular edges independent of tessellation or camera zoom.
  // Only rasterize two narrow annuli. Expand the outer polygon to cover the
  // exact circle between vertices. The fragment shader still computes the edge.
  const rims=program(`
    uniform vec2 size,origin;
    uniform vec3 band;
    uniform float zoom;
    uniform bool merged;
    void main(){
      float angle=float(gl_VertexID>>1)*(6.28318530718/192.);
      vec2 limits=gl_InstanceID==0 ? vec2(band.x-4.,band.x+band.z+6.) :
                                    vec2(band.y-band.z-6.,band.y+5.);
      if(merged)limits.y=band.y+5.;
      float r=(gl_VertexID&1)==0 ? max(0.,limits.x*zoom-2.) : (limits.y*zoom+2.)*1.00014;
      vec2 p=origin+r*vec2(cos(angle),sin(angle));
      gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`,`
    uniform vec2 size,origin;
    uniform vec3 band;
    uniform float zoom;
    out vec4 pixel;
    float line(float t,float w){return clamp((w*.5-abs(t))*zoom+.5,0.,min(1.,w*zoom));}
    void main(){
      float r=length(vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)-origin)/zoom;
      if(r<band.x-3.||r>band.y+4.)discard;
      float a=line(r-band.x,1.5)+.6*line(r-band.x-band.z-3.,.6)+.55*line(r-band.y+band.z+3.,.6);
      float b=.95*line(r-band.y,1.3);
      float h=.1*line(r-band.y,3.5);
      pixel=vec4((a+b+h*(1.-b))*vec3(232,235,242)/255.,a+b);
    }`,'size origin band zoom merged');
  function batch(p,capacity=4096){
    const vao=G.createVertexArray(),vbo=G.createBuffer();
    G.bindVertexArray(vao); G.bindBuffer(G.ARRAY_BUFFER,vbo);
    for(let i=0;i<2;i++){
      G.enableVertexAttribArray(i);
      G.vertexAttribPointer(i,4,G.FLOAT,false,32,i*16);
      G.vertexAttribDivisor(i,1);
    }
    G.bindVertexArray(null);
    let floats=new Float32Array(capacity*8),n=0,bytes=0;
    function add(x,y,a,b,w,alpha,id,cap=0){
      if(n===floats.length){
        const grow=new Float32Array(2*n);grow.set(floats);floats=grow;
      }
      floats[n++]=x;floats[n++]=y;floats[n++]=a;floats[n++]=b;
      floats[n++]=w;floats[n++]=alpha;floats[n++]=id;floats[n++]=cap;
    }
    function flush(){
      if(!n)return;
      G.useProgram(p.p);G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,vbo);
      if(bytes<floats.byteLength){
        bytes=floats.byteLength;
        G.bufferData(G.ARRAY_BUFFER,bytes,G.STREAM_DRAW);
      }
      G.bufferSubData(G.ARRAY_BUFFER,0,floats,0,n);
      G.drawArraysInstanced(G.TRIANGLE_STRIP,0,4,n/8);
      G.bindVertexArray(null);n=0;
    }
    return {add,flush};
  }
  const lines=batch(stroke),cards=batch(cardsGL,256);
  let textures=[],targets=[],lastWeb,lastSlots,trail,far,atlas,cellW,cols,aw,ah,glow;
  const bloom=program(quad,`
    in vec2 uv;
    uniform sampler2D source;
    uniform float gain;
    out vec4 pixel;
    void main(){pixel=texture(source,vec2(uv.x,1.-uv.y))*gain;}
  `,'source gain');
  const softLines=batch(stroke,256);
  let hasLight=false;
  const trailFormat=G.getExtension('EXT_color_buffer_float') ? G.RG16F : G.RGBA8;
  let trailGain=1;
  function texture(w,h,src,format=G.RGBA8){
    const t=G.createTexture();
    textures.push(t);G.bindTexture(G.TEXTURE_2D,t);
    G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR);
    G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.LINEAR);
    G.texParameteri(G.TEXTURE_2D,G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);
    G.texParameteri(G.TEXTURE_2D,G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
    G.texStorage2D(G.TEXTURE_2D,1,format,w,h);
    if(src) upload(src,0,0);
    return {t,w,h};
  }
  function upload(src,x,y){
    G.texSubImage2D(G.TEXTURE_2D,0,x,y,G.RGBA,G.UNSIGNED_BYTE,src);
  }
  function target(w,h,format){
    const t=texture(w,h,null,format);
    t.fb=G.createFramebuffer();targets.push(t.fb);
    G.bindFramebuffer(G.FRAMEBUFFER,t.fb);
    G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,t.t,0);
    if(G.checkFramebufferStatus(G.FRAMEBUFFER)!==G.FRAMEBUFFER_COMPLETE)throw Error('Incomplete target');
    return t;
  }
  function dispose(){
    for(const t of textures)G.deleteTexture(t);
    for(const f of targets)G.deleteFramebuffer(f);
    textures=[];targets=[];lastWeb=lastSlots=glow=bokehImage=null;
  }
  function reset(){
    dispose();
    ensureStaticLayers();
    canvas.width=W*DPR;canvas.height=H*DPR;
    G.activeTexture(G.TEXTURE0);
    G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    for(const c of [webBase,...webLayers])texture(c.width,c.height,c);
    // Half-float keeps small fading values from sticking permanently at high FPS.
    trail=target(webBase.width,webBase.height,trailFormat);
    trailGain=1;
    // Outside the radial lines there are only transparent columns. Keep a
    // border for bilinear filtering and preserve the original texel centres.
    const start=Math.max(0,Math.floor((cx+(RO+4)*Math.cos(thS))*DPR)-4);
    const end=Math.min(laneC.width,Math.ceil((cx+Math.max(RO+60,RMAX*.8))*DPR)+4);
    const width=end-start;
    texture(width,laneC.height);
    G.pixelStorei(G.UNPACK_SKIP_PIXELS,start);
    G.texSubImage2D(G.TEXTURE_2D,0,0,0,width,laneC.height,G.RGBA,G.UNSIGNED_BYTE,laneC);
    G.pixelStorei(G.UNPACK_SKIP_PIXELS,0);
    far=target(Math.ceil(W*FS),Math.ceil(H*FS));
    cellW=Math.ceil((RO-R)*RING_SC)+2;
    cols=Math.min(ringTiles.length,Math.floor(Math.min(4096,max)/cellW));
    // Pack by height so short strips do not reserve a full-height cell.
    if(!cols)throw Error('Atlas width exceeds GPU limit');
    aw=cellW*cols;ah=0;
    const order=ringTiles.slice().sort((a,b)=>b.hpx-a.hpx);
    for(let i=0;i<order.length;i+=cols){
      for(let j=0;j<cols&&i+j<order.length;j++){
        const s=order[i+j];s.u=j*cellW+1;s.v=ah+1;s.upload=true;
        if(s.c)s.c.width=s.c.height=1;
        s.c=null;
      }
      ah+=Math.ceil((order[i].hpx+2)*RING_SC/8)*8+2;
    }
    if(!cols||ah>max)throw Error('Atlas exceeds GPU limit');
    atlas=texture(aw,ah);
    for(const layer of [scene,simple]){
      G.useProgram(layer.p);
      G.uniform2f(layer.laneRange,laneC.width/width,-start/width);
      ['base','p0','p1','p2','trails','lanes','farLayer'].forEach((key,i)=>G.uniform1i(layer[key],i));
    }
    G.useProgram(cardsGL.p);G.uniform1i(cardsGL.atlas,7);
    textures.forEach((t,i)=>{G.activeTexture(G.TEXTURE0+i);G.bindTexture(G.TEXTURE_2D,t);});
    G.clearColor(0,0,0,0);
    G.bindFramebuffer(G.FRAMEBUFFER,trail.fb);G.clear(G.COLOR_BUFFER_BIT);
    if(G.getError()!==G.NO_ERROR)throw Error('Stage texture allocation');
    lastWeb=webBase;lastSlots=slots;
    releaseStaticLayers();
  }
  function updateWeb(){
    // Brightness and blur change only the web, not the trails or card atlas.
    [webBase,...webLayers].forEach((c,i)=>{
      G.activeTexture(G.TEXTURE0+i);
      G.bindTexture(G.TEXTURE_2D,textures[i]);
      upload(c,0,0);
    });
    if(G.getError()!==G.NO_ERROR)throw Error('Web texture update');
    lastWeb=webBase;
    releaseStaticLayers();
  }
  function viewport(target){
    G.bindFramebuffer(G.FRAMEBUFFER,target?target.fb:null);
    G.viewport(0,0,target?target.w:canvas.width,target?target.h:canvas.height);
  }
  let left,top,right,bottom;
  function transform(w,h,k,x,y,gain=1){
    // Add two device pixels plus the actual stroke width before rejecting a
    // complete segment. This also covers the downsampled far buffer's edges.
    left=(-x-2)/k;right=(w-x+2)/k;top=(-y-2)/k;bottom=(h-y+2)/k;
    G.useProgram(stroke.p);
    G.uniform2f(stroke.scale,2/w,-2/h);
    G.uniform2f(stroke.pan,x,y);
    G.uniform1f(stroke.k,k);
    G.uniform1f(stroke.inkGain,gain);
    G.uniform2f(stroke.center,cx,cy);
    G.uniform2f(stroke.radial,RO,1/Math.max(1,RMAX*.95-RO));
  }
  function over(){G.enable(G.BLEND);G.blendFunc(G.ONE,G.ONE_MINUS_SRC_ALPHA);}
  function plus(){G.enable(G.BLEND);G.blendFunc(G.ONE,G.ONE);}
  function fullscreen(p){G.useProgram(p.p);G.drawArrays(G.TRIANGLES,0,3);}
  function line(x,y,a,b,w,alpha,id,cap=0){
    if((x<left-w&&a<left-w)||(y<top-w&&b<top-w)||
       (x>right+w&&a>right+w)||(y>bottom+w&&b>bottom+w))return;
    lines.add(x,y,a,b,w,alpha,id,cap);
  }
  const path={
    pen:new Float32Array(4096),n:0,globalAlpha:1,lineWidth:1,strokeStyle:null,
    beginPath(){this.n=0;},
    moveTo(x,y){
      if(this.n===this.pen.length){const grow=new Float32Array(this.n*2);grow.set(this.pen);this.pen=grow;}
      this.pen[this.n++]=x;this.pen[this.n++]=y;
    },
    lineTo(x,y){this.moveTo(x,y);},
    stroke(){
      const p=this.pen,id=this.strokeStyle===GR.s0?0:this.strokeStyle===GR.s1?1:this.strokeStyle===GR.s2?2:3;
      for(let i=0;i<this.n;i+=4)line(p[i],p[i+1],p[i+2],p[i+3],this.lineWidth,this.globalAlpha,id);
    },
    fillRect(x,y,w,h){line(x,y+h*.5,x+w,y+h*.5,h,this.globalAlpha,3);},
    line
  };
  // Reuse a small number of CPU drawing surfaces. The atlas retains pixels
  // until its metric or the layout changes.
  const pool=new Map();
  const bank={
    takeCard(w,h){
      const c=pool.get(h);
      if(c){pool.delete(h);return c}
      return document.createElement('canvas');
    }
  };
  function drawSprites(dt){
    G.activeTexture(G.TEXTURE0+7);
    visitCards(dt,(slot,A,ca,sa)=>{
      const s=slot.tile;
      if(s.upload){
        const c=s.c;
        upload(c,s.u,s.v);s.upload=false;
        s.du=c.width/aw;s.dv=Math.ceil((s.hpx+2)*RING_SC)/ah;
        if(pool.has(c.height))c.width=c.height=1;
        else pool.set(c.height,c);
        s.c=null;
      }
      cards.add(ca,sa,s.hpx+2,slot.flash>.02?slot.flash:0,s.u/aw,s.v/ah,s.du,s.dv);
      drawReadings(s,ca,sa,lines.add);
    },bank);
    const k=DPR*cam.z,x=DPR*W/2+(cx-cam.x)*k,y=DPR*H/2+(cy-cam.y)*k;
    over();G.useProgram(cardsGL.p);
    G.uniform2f(cardsGL.size,canvas.width,canvas.height);G.uniform2f(cardsGL.origin,x,y);
    G.uniform3f(cardsGL.band,R,RO-R,k);cards.flush();
    transform(canvas.width,canvas.height,k,x,y);
    lines.flush();
    const RB=rimW(),bright=C.rimBright*soundFX.rim;
    drawTicks(RB,bright);
    G.useProgram(rims.p);G.uniform2f(rims.size,canvas.width,canvas.height);G.uniform2f(rims.origin,x,y);
    G.uniform3f(rims.band,R,RO,RB);G.uniform1f(rims.zoom,k);
    const merge=(RO-R-2*RB-12)*k<=6+RO*k*.00014;
    G.uniform1i(rims.merged,merge?1:0);
    G.drawArraysInstanced(G.TRIANGLE_STRIP,0,386,merge?1:2);
    for(const deg of [1,.25]){
      const d=deg*Math.PI/180;
      const min=Math.floor((-thV-.05-ringRot)/d),max=Math.ceil((thV+.05-ringRot)/d);
      for(let n=min;n<=max;n++){
        const a=n*d+ringRot,c=Math.cos(a),s=Math.sin(a);
        const r=deg===1?R-2:RO+2,l=deg===1?-3:n%20===0?9:n%5===0?5:2.5;
        line(c*r,s*r,c*(r+l),s*(r+l),.6,.5,6);
      }
    }
    if(audioPeak>.001)audioRulers(gpuRuler);
    lines.flush();
  }
  function gpuRuler(ca,sa,base,r,power,n){
    line(ca*base,sa*base,ca*r,sa*r,n%5===0?2:1.4,Math.min(.88,power*2.7),10);
    if(r-base>3)line(ca*(r-3),sa*(r-3),ca*r,sa*r,2.2,Math.min(1,power*4),10);
  }
  // All three rim layers share the same static segments. Only the angle and
  // ink change each frame. Upload a new span after crossing the spare arc.
  const tickArray=G.createVertexArray(),tickVbo=G.createBuffer();
  G.bindVertexArray(tickArray);G.bindBuffer(G.ARRAY_BUFFER,tickVbo);
  G.enableVertexAttribArray(0);G.vertexAttribPointer(0,4,G.FLOAT,false,16,0);
  G.vertexAttribDivisor(0,1);G.bindVertexArray(null);
  let savedStep,savedBand,savedSlots,origin=0,first,count;
  function strokeTicks(w,a,id,instances){
    G.uniform3f(stroke.rimInk,w,a,id);
    G.drawArraysInstanced(G.TRIANGLE_STRIP,0,4,instances);
  }
  function drawTicks(rb,bright){
    if(!bright)return;
    const step=.14/C.rimDensity*Math.PI/180;
    const lo=Math.floor((-thV-.05-ringRot)/step),hi=Math.ceil((thV+.05-ringRot)/step);
    if(savedStep!==step||savedBand!==rb||savedSlots!==slots||lo<first||hi>=first+count){
      savedStep=step;savedBand=rb;savedSlots=slots;origin=ringRot;
      const margin=Math.ceil(.6/step);first=lo-margin;count=hi-lo+1+margin*2;
      const data=new Float32Array(count*8),ri=R+1.5,ro=RO-1.5;
      for(let n=first,j=0;n<first+count;n++){
        const a=n*step+origin,c=Math.cos(a),s=Math.sin(a);
        const li=n%6===0?rb:rb*(.5+.35*hash(n)),le=n%6===0?rb:rb*(.5+.35*hash(n+77));
        data[j++]=c*ri;data[j++]=s*ri;data[j++]=c*(ri+li);data[j++]=s*(ri+li);
        data[j++]=c*ro;data[j++]=s*ro;data[j++]=c*(ro-le);data[j++]=s*(ro-le);
      }
      G.bindBuffer(G.ARRAY_BUFFER,tickVbo);G.bufferData(G.ARRAY_BUFFER,data,G.STATIC_DRAW);
    }
    const angle=ringRot-origin,n=(hi-lo+1)*2,off=(lo-first)*32;
    G.bindVertexArray(tickArray);G.bindBuffer(G.ARRAY_BUFFER,tickVbo);
    G.vertexAttribPointer(0,4,G.FLOAT,false,16,off);
    G.uniform2f(stroke.rimTurn,Math.cos(angle),Math.sin(angle));
    plus();strokeTicks(1.2+2.4*bright,Math.min(1,.035*bright*bright),4,n);
    strokeTicks(1.4,Math.min(1,.08*bright),4,n);
    over();strokeTicks(.55,Math.min(1,.88*bright),5,n);
    G.uniform3f(stroke.rimInk,0,0,0);G.bindVertexArray(null);
  }
  let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity;
  function softSegment(x,y,a,b,width,alpha,color,cap){
    xMin=Math.min(xMin,x,a);xMax=Math.max(xMax,x,a);
    yMin=Math.min(yMin,y,b);yMax=Math.max(yMax,y,b);
    softLines.add(x,y,a,b,width,alpha,color,cap);
  }
  function soft(c,a,b,steps,rotation,width,alpha){
    hasLight=true;
    comet(c,a,b,steps,rotation,width,alpha,softSegment);
  }
  function compositeLight(){
    if(!hasLight)return;
    hasLight=false;
    if(!glow){
      G.activeTexture(G.TEXTURE0+8);
      glow=target(Math.ceil(W/GS),Math.ceil(H/GS));
    }
    viewport(glow);G.clear(G.COLOR_BUFFER_BIT);plus();
    transform(glow.w,glow.h,cam.z/GS,(W*.5-cam.x*cam.z)/GS,(H*.5-cam.y*cam.z)/GS);
    softLines.flush();
    viewport(null);G.useProgram(bloom.p);
    // Restrict the additive pass to the visible comet heads with room for
    // stroke caps, interpolation, and rounding of the low resolution target.
    const pad=2*cam.z+4*GS;
    const l=Math.max(0,Math.floor(((xMin-cam.x)*cam.z+W*.5-pad)*DPR));
    const r=Math.min(canvas.width,Math.ceil(((xMax-cam.x)*cam.z+W*.5+pad)*DPR));
    const t=Math.max(0,Math.floor(((yMin-cam.y)*cam.z+H*.5-pad)*DPR));
    const b=Math.min(canvas.height,Math.ceil(((yMax-cam.y)*cam.z+H*.5+pad)*DPR));
    xMin=yMin=Infinity;xMax=yMax=-Infinity;
    if(r>l&&b>t){
      G.enable(G.SCISSOR_TEST);G.scissor(l,canvas.height-b,r-l,b-t);
      G.uniform1i(bloom.source,8);G.uniform1f(bloom.gain,Math.min(1,C.glow*.9));fullscreen(bloom);
      G.disable(G.SCISSOR_TEST);
    }
    over();
  }
  function comet(c,a,b,steps,rotation,width,alpha,emit=line){
    const co=Math.cos(rotation),si=Math.sin(rotation);
    for(const l of c.lines){
      let prevX,prevY;
      for(let j=0;j<=steps;j++){
        const p=cpt(l,a+(b-a)*j/steps,motionPoint);
        const x=cx+co*p.x-si*p.y,y=cy+si*p.x+co*p.y;
        if(j)emit(prevX,prevY,x,y,width,alpha,c.tint?9:3,1);
        prevX=x;prevY=y;
      }
    }
  }
  // Keep the original sprite, motion and parallax. Submit only visible lights.
  let bokehImage=null,specks=null,instances=null,shade=null;
  function speck(x,y,rx,ry,a){
    if(a<=0||x+rx<=0||x-rx>=W||y+ry<=0||y-ry>=H)return;
    instances.add(x,y,rx,ry,a,0,0,0);
  }
  function foreground(dt){
    if(C.bokeh>0){
      if(!specks){
        specks=program(`
          layout(location=0) in vec4 shape;
          layout(location=1) in vec4 data;
          uniform vec2 scale;
          out vec2 uv;
          flat out float opacity;
          void main(){
            uv=vec2(gl_VertexID&1,gl_VertexID>>1);
            opacity=data.x;
            vec2 pos=shape.xy+(uv*2.-1.)*shape.zw;
            gl_Position=vec4(pos*scale+vec2(-1.,1.),0.,1.);
          }`,`
          in vec2 uv;
          flat in float opacity;
          uniform sampler2D imageTex;
          out vec4 pixel;
          void main(){pixel=texture(imageTex,uv)*opacity;}`,'scale imageTex');
        instances=batch(specks,80);
      }
      drawBokeh(dt,speck);
      if(!bokehImage){
        G.activeTexture(G.TEXTURE0+9);
        bokehImage=texture(bokehSpr.width,bokehSpr.height,bokehSpr);
      }
      if(C.bokehBright>0){
        plus();G.useProgram(specks.p);
        G.uniform1i(specks.imageTex,9);
        G.uniform2f(specks.scale,2*DPR/canvas.width,-2*DPR/canvas.height);
        instances.flush();over();
      }
    }else if(bokehs.length)bokehs.length=0;
    if(C.vignette>0){
      if(!shade)shade=program(quad,`
        in vec2 uv;
        uniform vec2 viewport,origin;
        uniform vec3 falloff;
        out vec4 pixel;
        void main(){
          float r=length(uv*viewport-origin);
          float a=clamp((r-falloff.x)*falloff.y,0.,1.)*falloff.z;
          pixel=vec4(0.,0.,0.,a);
        }`,'viewport origin falloff');
      const start=Math.min(W,H)*.35;
      over();G.useProgram(shade.p);
      G.uniform2f(shade.viewport,canvas.width/DPR,canvas.height/DPR);
      G.uniform2f(shade.origin,W*.45,H*.5);
      G.uniform3f(shade.falloff,start,1/(Math.hypot(W,H)*.62-start),Math.min(1,.75*C.vignette));
      fullscreen(shade);
    }
  }
  function render(dt){
    if(lastSlots!==slots)reset();
    else if(lastWeb!==webBase) updateWeb();
    viewport(trail);over();
    // Stored RGB is scaled by 1/trailGain. Source alpha stays physical, so
    // source-over is unchanged. Fold the scale back only before it gets large.
    // Normalized RGBA8 targets cannot store scaled RGB and use the old path.
    trailGain*=1-frameAlpha(runnerDecay(),dt);
    if(trailGain<1/256 || trailFormat===G.RGBA8){
      G.useProgram(fill.p);G.uniform4f(fill.value,0,0,0,1-trailGain);fullscreen(fill);
      trailGain=1;
    }
    const ds=Math.min(DPR,1920/(2*R+4));
    transform(trail.w,trail.h,ds,ds*(R+2),ds*(R+2),1/trailGain);
    runTrails(dt,line);lines.flush();
    viewport(far);G.clear(G.COLOR_BUFFER_BIT);plus();
    const x=W*.5-cam.x*cam.z,y=H*.5-cam.y*cam.z;
    transform(far.w,far.h,FS*cam.z,FS*x,FS*y);
    S=path;
    try{drawOuterFar();}finally{S=S_MAIN;}
    lines.flush();
    viewport(null);G.disable(G.BLEND);
    composite(!C.parallax&&!C.ringShadow&&!C.atmos ? simple : scene);
    plus();transform(canvas.width,canvas.height,DPR*cam.z,DPR*x,DPR*y);
    visitComets(dt,comet,C.glow>0?soft:null);
    S=path;
    try{drawOuterNear();}finally{S=S_MAIN;}
    lines.flush();drawSprites(dt);compositeLight();
    if(C.bokeh||C.vignette||bokehs.length)foreground(dt);
    transform(canvas.width,canvas.height,DPR,0,0);drawCallout(line);lines.flush();
  }
  function composite(scene){
    G.useProgram(scene.p);
    const par=1-.1*C.parallax;
    G.uniform2f(scene.size,W,H);G.uniform2f(scene.viewport,canvas.width/DPR,canvas.height/DPR);
    G.uniform2f(scene.center,cx,cy);
    G.uniform2f(scene.eye,cam.x,cam.y);G.uniform2f(scene.spin,Math.cos(webRot),Math.sin(webRot));
    G.uniform1f(scene.zoom,cam.z);
    if(scene!==simple){
      G.uniform1f(scene.webZoom,1+(cam.z-1)*par);
      G.uniform2f(scene.webEye,W*.5+(cam.x-W*.5)*par,H*.5+(cam.y-H*.5)*par);
      G.uniform1f(scene.shadow,Math.min(1,.8*C.ringShadow));G.uniform1f(scene.atmos,C.atmos);
    }
    G.uniform1f(scene.side,2*R+4);G.uniform1f(scene.dim,Math.min(1,C.depthDim));
    G.uniform1f(scene.trailGain,trailGain);
    G.uniform3f(scene.radii,R,RO,RMAX);
    G.uniform3f(scene.weight,pulseWeight(0),pulseWeight(1),pulseWeight(2));
    fullscreen(scene);
  }
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:none';
  canvas.id='stageGPU';
  stage.before(canvas);
  function show(on){
    if(on===(canvas.style.display==='block'))return;
    canvas.style.display=on?'block':'none';
    stage.style.visibility=on?'hidden':'';
    if(!on){dispose();canvas.width=canvas.height=1;}
  }
  function remove(){dispose();canvas.remove();}
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();show(false);window.hfGpu=null;
  });
  canvas.addEventListener('webglcontextrestored',()=>{remove();triedGL=false;});
  return {render,show,remove};
}
