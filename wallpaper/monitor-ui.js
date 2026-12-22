'use strict';
const hud=(()=>{
  const canvases=['cAdv','contextPlot','trend','threads','heat'].map(el);
  const number=new Intl.NumberFormat('en-US'),timeFormat=new Intl.DateTimeFormat('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const num=v=>Number.isFinite(v)?number.format(v):'—';
  const pct=v=>Number.isFinite(v)?v.toFixed(1)+'%':'—';
  const time=v=>v?timeFormat.format(v):'—';
  const speed=v=>v>1048576?(v/1048576).toFixed(1)+' MB/s':v>1024?(v/1024).toFixed(1)+' KB/s':num(v)+' B/s';
  function text(node,value){
    if(typeof node==='string')node=el(node);
    if(node.textContent!==value)node.textContent=value;
  }
  function rows(id,labels,kind){
    return labels.map(label=>{
      const r=document.createElement('div');r.className='cx-row';
      for(const tag of kind)r.append(document.createElement(tag));
      r.firstChild.textContent=label;el(id).append(r);
      if(id==='routes')r.children[1].append(document.createElement('i'));
      return r;
    });
  }
  const usage=rows('code',['输入总量','其中缓存','非缓存输入','输出总量','其中推理','近 60 秒用量'],['span','b']);
  const system=rows('routes',['CPU','内存','GPU','下行','上行'],['span','i','b']);
  const feed=rows('feed',Array(6).fill(''),['span','b','i','b','b']);
  const status={running:'执行中',ok:'完成',cancel:'中断',fail:'失败',done:'结束'};
  const buf=new Float32Array(60*3),stamps=new Float64Array(60),output=new Float64Array(60);
  let n=0,cores,sec=0,frame=null,received=0,totalRows=0,charts=0,rate=0,load=0;
  let colors,off=false;
  const particles=new Float32Array(3*320);
  let flowGL;
  function record(f){
    const values=f.cpu.cores;
    if(n!==values.length){n=values.length;cores=new Float32Array(60*n);stamps.fill(0)}
    sec=Math.floor(f.ts/1000);
    const i=sec%60;
    stamps[i]=sec;buf[i*3]=f.cpu.total;buf[i*3+1]=f.mem.pct;buf[i*3+2]=f.gpu.ok?f.gpu.util:NaN;
    cores.set(values,i*n);
    output[i]=f.codex.readErrors?NaN:f.codex.output60;
    ringFeed.update(f,sec,stamps,buf,output,cores);
  }
  function ingest(f){
    if(!f?.codex||!Array.isArray(f.cpu?.cores)||!f.mem||!f.gpu||!f.net||!f.proc||!Number.isFinite(f.ts)||Math.abs(Date.now()-f.ts)>6500)return false;
    if(frame?.ts===f.ts)return false;
    const c=f.codex,last=frame?.codex;
    if(last&&c.day===last.day&&c.updates>last.updates&&ready&&visualLink)layerEnv[0]=1;
    frame=f;received++;off=false;record(f);
    rate=clamp(Math.log1p(c.output60/250)/4,0,1);
    load=clamp((f.cpu.total*.45+f.mem.pct*.2+(f.gpu.util||0)*.35)/100,0,1);
    if(showUI)paint();
    return true;
  }
  function offline(){
    if(off)return;
    frame=null;load=rate=0;off=true;
    ringFeed.update(null);
    if(showUI)paint();
  }
  function paint(){
    const f=frame,c=f?.codex;
    text('cx-state',!c?'离线':c.readErrors?'日志缺失':!c.running?'未运行':c.active?'活跃':'待机');
    el('cx-state').toggleAttribute('data-off',!c||!!c.readErrors);
    text('subtitle',c?(c.model||'CODEX')+' · '+(c.lastAt?time(c.lastAt):c.day):'HALOFLUX / LOCAL');
    const kpi=c?[num(c.total),num(c.output),pct(c.input?100*c.cached/c.input:null),(c.output60/60).toFixed(1)+' t/s',c.active+' / '+c.sessions]:[];
    for(let i=0;i<5;i++)text('k'+i,kpi[i]??'—');
    text('chkK',c?'CODEX / OUTPUT · 60 S':'CODEX / LOCAL');
    text('chkV',c?num(c.output60)+' tok   ·   '+kpi[3]:'等待本机采集器');
    text('stBig',c?'CPU '+pct(f.cpu.total)+'  /  RAM '+pct(f.mem.pct)+'  /  GPU '+pct(f.gpu.ok?f.gpu.util:null):'HALOFLUX · OFFLINE');
    text('stSmall',c?'LOCAL  ·  '+time(f.ts)+'  /  '+c.day:'Ryder191 / Modified');
    const nums=c?[c.input,c.cached,c.input-c.cached,c.output,c.reasoning,c.tokens60]:[];
    usage.forEach((r,i)=>text(r.lastChild,num(nums[i])));
    const metrics=f?[f.cpu.total,f.mem.pct,f.gpu.ok?f.gpu.util:null,f.net.down,f.net.up]:[];
    system.forEach((r,i)=>{
      const v=metrics[i];text(r.lastChild,v==null?'—':i<3?pct(v):speed(v));
      const scale=v==null?0:clamp(i<3?v/100:Math.log1p(v/1024)/12,0,1);
      r.children[1].firstChild.style.transform='scaleX('+scale.toFixed(3)+')';
    });
    text('net',f?f.proc.count+' 个进程　·　'+n+' 逻辑处理器　·　采样 '+Math.round(f.sampleMs)+' ms':'—');
    text('proc',f&&n?'最高负载  '+pct(Math.max(...f.cpu.cores))+'　/　平均  '+pct(f.cpu.total):'—');
    timeline(c);
    const chips=el('advBtns').children;
    text(chips[1],c?num(c.output60)+' tok':'—');text(chips[2],!c?'离线':rate>.6?'高输出':rate?'有输出':'无输出');
    chips[2].classList.toggle('on',rate>0);chips[2].classList.toggle('high',rate>.6);
    chartsOnly();
  }
  function duration(ms){
    if(!Number.isFinite(ms))return '—';
    if(ms<1000)return ms+' ms';
    if(ms<60000)return (ms/1000).toFixed(1)+' s';
    if(ms<3600000)return Math.floor(ms/60000)+'m '+Math.floor(ms%60000/1000)+'s';
    return (ms/3600000).toFixed(1)+' h';
  }
  function timeline(c){
    // For completed records 'at' is the exit time. For live ones it is the start.
    const runs=(c?.terminal||[]).slice(0,6).filter(e=>Number.isFinite(e.at)).map(e=>{
      const live=e.status==='running';
      const ms=live?Math.max(0,frame.ts-e.at):Number.isFinite(e.ms)?Math.max(0,e.ms):null;
      const start=live?e.at:e.at-(ms||0);
      return {e,start,end:start+(ms||0),ms};
    });
    totalRows=runs.length;
    // Anchor at the last recorded endpoint, so idle time never squeezes old
    // operations into one pixel. Instantaneous records are points, not bars.
    const end=Math.max(...runs.map(t=>t.end)),span=Math.max(1,end-Math.min(...runs.map(t=>t.start)));
    let peak=0;
    feed.forEach((row,i)=>{
      const run=runs[i],fields=row.children;
      row.hidden=!run&&i>0;
      if(!run){
        row.dataset.state='empty';row.removeAttribute('title');
        for(const v of fields)text(v,'');
        if(!i)text(fields[1],c?'暂无操作':'等待数据');
        return;
      }
      const {e,start,ms}=run;
      const concurrent=runs.filter(t=>t.start<=start&&t.end>start).length;
      peak=Math.max(peak,concurrent);
      const label=String(e.label||'终端').slice(0,72);
      row.dataset.state=e.status;
      text(fields[0],time(start));text(fields[1],label);
      fields[2].style.setProperty('--start',(100*(1-(end-start)/span)).toFixed(5)+'%');
      fields[2].style.setProperty('--length',(100*(ms||0)/span).toFixed(5)+'%');
      text(fields[3],duration(ms));
      text(fields[4],e.status==='fail'&&e.code!=null?'退出 '+e.code:status[e.status]||'—');
      row.title=label+'  ·  '+time(start)+' → '+time(run.end)+'  ·  '+duration(ms)+'  ·  '+fields[4].textContent;
    });
    text('spanTime',totalRows?time(end-span)+' → '+time(end):'');
    text('feedNote',totalRows?'最近 '+totalRows+' 条　·　跨度 '+duration(end-Math.min(...runs.map(t=>t.start)))+(peak?'　·　峰值并行 '+peak:'')+'　·　◆ 结束':'');
  }
  const detail=el('ctxDialog'),more=el('ctxMore');
  function showDetail(open){
    detail.hidden=!open;more.setAttribute('aria-expanded',String(open));
    if(open){
      if(!panel.hidden)toggleConsole(false);
      drawContext(canvases[1],frame?.codex,true);
      el('ctxClose').focus({preventScroll:true});
    }
  }
  more.onclick=el('contextPlot').onclick=()=>{if(!more.disabled)showDetail(true)};
  el('ctxClose').onclick=()=>showDetail(false);
  document.addEventListener('pointerdown',e=>{if(!detail.hidden&&!detail.contains(e.target))showDetail(false)});
  document.addEventListener('keydown',e=>{
    if(!detail.hidden&&['Escape','c','C','f','F'].includes(e.key))showDetail(false);
  });
  function drawContext(plot,c,force=false){
    const {x,w,h}=plot;
    if(!x||!w||!h)return;
    const used=c?.lastInput,limit=c?.context,estimate=c?.contextDetail,parts=estimate?.parts;
    const key=JSON.stringify([day,c?.lastAt,used,limit,estimate,!!c]);
    if(!force&&plot.plotKey===key)return;
    plot.plotKey=key;
    x.clearRect(0,0,w+1,h+1);
    const valid=Number.isFinite(used)&&used>=0&&Number.isFinite(limit)&&limit>0;
    more.disabled=!valid;
    plot.style.cursor=valid?'pointer':'default';
    if(!valid){
      showDetail(false);
      text('ctxNote',c?'等待带窗口大小的请求记录':'等待本机采集器');
      plot.setAttribute('aria-label',el('ctxNote').textContent);
      x.fillStyle=colors[3];x.fillRect(0,h*.48,w,4);
      x.fillStyle=colors[4];x.font='12px '+FONT;x.textBaseline='middle';
      x.fillText('—  /  —',0,h*.48-14);
      return;
    }
    const pctOf=v=>v>0&&v/limit<.0005?'<0.1%':pct(v/limit*100);
    const short=v=>v>=1000000?(v/1e6).toFixed(2)+'M':v>=1000?(v/1000).toFixed(1)+'K':num(v);
    const gap=Math.max(0,limit-used);
    const [mint,pink,white,line,dim]=colors;
    const violet=day?'#6440b2':'#bcadf5',blue=day?'#275d9d':'#8bbfea',gold=day?'#865500':'#e8c78b';
    const rows=[],tools=[];
    const add=(name,v,color)=>{if(v)rows.push({name,v,color})};
    const split=parts&&Object.values(parts).every(v=>Number.isSafeInteger(v)&&v>=0)
      &&Object.values(parts).reduce((a,b)=>a+b,0)===used;
    if(split){
      add('对话消息',parts.messages,mint);
      const groups=[['tool:','工具调用',pink],['mcp:','MCP 调用',violet]];
      for(const [prefix,label,color] of groups){
        let sum=0;
        for(const [k,v] of Object.entries(parts))if(k.startsWith(prefix)&&v){
          const name=k.slice(prefix.length);
          tools.push({name:(prefix==='mcp:'?'MCP / ':'')+(name==='other'?'其他工具':name),v,color});
          sum+=v;
        }
        add(label,sum,color);
      }
      add('可见指令',parts.instructions,blue);
      add('技能说明',parts.skills,gold);
      add('记忆片段',parts.memory,day?'#3e695a':'#b7d5ab');
      add('未归因',used-rows.reduce((n,r)=>n+r.v,0),dim);
      tools.sort((a,b)=>b.v-a.v);
    }else add('输入总量',used,mint);
    rows.push({name:'剩余空间',v:gap,color:line});
    const density=hudScale*DPR,snap=v=>Math.round(v*density)/density;
    const small=w<440||h<110,size=small?10:Math.min(12,h*.09);
    const d=Math.min(h*.49,w*.139),cx=d+1,cy=h*.5;
    const left=2*d+Math.min(22,w*.04),rw=w-left;
    const top=2*size,base=top+size*.95;
    function label(value,a,b,color,px=size,align='left',bold=false,space=w){
      const weight=bold?'800 ':'400 ';
      x.fillStyle=color;x.font=weight+snap(px)+'px '+FONT;
      // Keep the glyph proportions, even on a narrow panel with long values.
      if(space<px*value.length){
        const width=x.measureText(value).width;
        if(width>space)x.font=weight+(snap(px)*space/width)+'px '+FONT;
      }
      x.textAlign=align;x.textBaseline='middle';x.fillText(value,snap(a),snap(b));
    }
    let offset=0;
    const start=Math.PI*.73,arc=Math.PI*1.54;
    x.save();
    for(const r of rows){
      const fraction=Math.min(r.v/limit,Math.max(0,1-offset));
      x.strokeStyle=x.fillStyle=r.color;
      x.beginPath();x.lineWidth=d*.105;
      if(fraction*arc>.016){
        x.arc(cx,cy,d*.79,start+offset*arc,start+(offset+fraction)*arc-.015);
        x.stroke();
      }
      if(fraction>0)x.fillRect(left+rw*offset,top,Math.max(.6,rw*fraction-1),Math.max(4,size*.45));
      offset+=fraction;
    }
    for(let i=0;i<=60;i++){
      const a=start+arc*i/60,u=Math.cos(a),v=Math.sin(a);
      x.lineWidth=i%6?.7:1.2;x.strokeStyle=i/60<=used/limit?white:dim;
      x.beginPath();x.moveTo(cx+u*d*.91,cy+v*d*.91);
      x.lineTo(cx+u*d*(i%6?.95:1),cy+v*d*(i%6?.95:1));x.stroke();
    }
    label(pctOf(used),cx,cy-d*.035,white,d*.34,'center',true,d*1.32);
    label('INPUT',cx,cy+d*.36,mint,Math.max(8,d*.145),'center');
    label(time(c.lastAt),cx,cy+d*.79,dim,Math.max(8,d*.14),'center',false,d*1.24);
    label('最近输入',left,size*.85,dim,size);
    label(short(used)+' / '+short(limit),w-1,size*.85,white,size*1.16,'right',true,rw*.66);
    const cols=rw>=215?2:1;
    const maxRows=Math.max(2,Math.min(6,Math.floor((h-base)/(size*1.25))));
    let list=rows;
    if(rows.length>maxRows*cols){
      const kept=rows.slice(0,-1).sort((a,b)=>b.v-a.v).slice(0,maxRows*cols-2);
      list=[...kept,{name:'其余输入',v:used-kept.reduce((n,v)=>n+v.v,0),color:dim},rows.at(-1)];
    }
    const n=Math.ceil(list.length/cols),pitch=(h-base)/Math.max(n,3);
    const colWidth=rw/cols;
    // Reserve six monospace digits per numeric field so the type stays
    // the same size as the readings change.
    const gutter=cols>1?Math.min(1.6*size,colWidth*.075):1;
    const smallFont=Math.min(size,(colWidth-gutter)/13.4);
    const digits=3.6*smallFont,valueEnd=Math.max(4.2*smallFont,colWidth*.19);
    list.forEach((r,i)=>{
      const a=left+Math.floor(i/n)*colWidth,b=base+(i%n+.5)*pitch;
      const end=a+colWidth-(cols>1&&i<n?gutter:1);
      x.fillStyle=r.color;x.fillRect(snap(a),snap(b-smallFont*.3),snap(smallFont*.6),snap(smallFont*.6));
      label(r.name,a+smallFont,b,white,smallFont,'left',false,end-a-valueEnd-digits-1.4*smallFont);
      label(short(r.v),end-valueEnd,b,dim,smallFont,'right',false,digits);
      label(pctOf(r.v),end,b,white,smallFont,'right',true,digits);
    });
    x.restore();
    const note=split?'分项估算 / 占整个窗口'+(estimate.scaled?' · 已折算':''):'仅有输入总量';
    text('ctxNote',note+(tools.length?'　·　'+tools[0].name+' ≈ '+short(tools[0].v)+'  '+pctOf(tools[0].v):''));
    plot.setAttribute('aria-label','最近输入 '+num(used)+' / '+num(limit)+'，'+note+'，'+rows.map(r=>r.name+' '+pctOf(r.v)).join('，'));
    if(detail.hidden)return;
    const total=el('ctxTotal'),bar=el('ctxBar'),box=el('ctxDetails'),scroll=box.scrollTop;
    function node(parent,tag,value){
      const child=document.createElement(tag);if(value)child.textContent=value;parent.append(child);return child;
    }
    total.replaceChildren();bar.replaceChildren();box.replaceChildren();
    node(total,'span',pctOf(used)+' 已输入');node(total,'span',num(used)+' / '+num(limit));
    function entry({name,v,color},nested=false){
      const row=node(box,'div');
      if(nested)row.className='tool';
      node(row,'i').style.background=color;node(row,'label',name);
      node(row,'span',num(v));node(row,'b',pctOf(v));
    }
    node(box,'h4',note+' · '+time(c.lastAt));
    for(const r of rows){
      const segment=node(bar,'i');segment.style.width=(100*r.v/limit)+'%';segment.style.background=r.color;
      entry(r);
    }
    if(tools.length){
      node(box,'h4','工具明细 · 已计入上方分项');
      for(const t of tools)entry(t,true);
    }
    box.scrollTop=scroll;
  }
  function fit(){
    if(!showUI){
      for(const c of canvases)c.width=c.height=1;
      return;
    }
    for(const c of canvases){
      const r=c.getBoundingClientRect();
      // At fractional HUD zoom Chromium snaps each edge independently.
      // Rounding the length instead can resample the entire text layer.
      const w=Math.max(1,Math.round(r.right*DPR)-Math.round(r.left*DPR));
      const h=Math.max(1,Math.round(r.bottom*DPR)-Math.round(r.top*DPR));
      c.plotKey='';
      if(c.width!==w)c.width=w;
      if(c.height!==h)c.height=h;
      c.w=w/(hudScale*DPR);c.h=h/(hudScale*DPR);
      if(c===canvases[0]){
        if(flowGL===undefined)flowGL=setupFlow(c);
        if(flowGL){
          for(let i=0;i<particles.length;i+=3){
            particles[i]=rnd()*c.w;particles[i+1]=rnd()*c.h;particles[i+2]=rnd()*4;
          }
          continue;
        }
      }
      c.x=c.getContext('2d');
      c.x.setTransform(hudScale*DPR,0,0,hudScale*DPR,0,0);
      if(c===canvases[0])for(let i=0;i<particles.length;i+=3){
        particles[i]=rnd()*c.w;particles[i+1]=rnd()*c.h;particles[i+2]=rnd()*4;
      }
    }
    repaint();
  }
  function repaint(){
    const style=getComputedStyle(document.documentElement.querySelector('body'));
    colors=['teal','pink','white','line','dim'].map(k=>style.getPropertyValue('--'+k).trim());
    if(showUI)paint();
  }
  function chartsOnly(){
    if(!canvases[1].x)return;
    charts++;
    drawContext(canvases[1],frame?.codex);
    for(let i=2;i<5;i++){
      const c=canvases[i],x=c.x,w=c.w,h=c.h;x.clearRect(0,0,w+1,h+1);
      if(!frame||!n||!h)continue;
      x.lineWidth=1.2;x.font='10px '+FONT;x.textBaseline='middle';
      if(i===2){
        x.fillStyle=colors[3];for(let j=0;j<5;j++)x.fillRect(0,(h-1)*j/4,w,.6);
        for(let k=0;k<3;k++){
          x.strokeStyle=colors[k];x.beginPath();let join=false;
          for(let j=0;j<60;j++){
            const t=sec-59+j,b=t%60,v=buf[b*3+k];
            if(stamps[b]!==t||!Number.isFinite(v)){join=false;continue}
            const xx=(w-2)*j/59,yy=1+(h-2)*(1-v/100);
            if(join)x.lineTo(xx,yy);else x.moveTo(xx,yy);
            if(j===59){x.fillStyle=colors[k];x.fillRect(xx-2,yy-1.5,3,3)}
            join=true;
          }
          x.stroke();
        }
      }else if(i===3){
        const cols=Math.min(8,Math.ceil(n/Math.max(1,Math.floor(h/13)))),rows=Math.ceil(n/cols),dx=w/cols,dy=h/rows;
        const labels=dy>8&&dx>50;
        for(let j=0;j<n;j++){
          const v=frame.cpu.cores[j],xx=Math.floor(j/rows)*dx,yy=(j%rows+.5)*dy;
          if(labels){x.fillStyle=colors[4];x.fillText(String(j).padStart(2,'0'),xx,yy)}
          const left=xx+(labels?18:0),bw=(dx-(labels?26:4))/12;
          for(let m=0;m<12;m++){
            x.fillStyle=colors[m+.5<=v*.12?(v>=80?1:0):3];
            x.fillRect(left+bw*m,yy-dy*.25,Math.max(.35,bw-1),dy*.5);
          }
        }
      }else{
        const dx=w/60,dy=h/n;
        x.fillStyle=colors[3];x.fillRect(0,0,w,h);
        for(let j=0;j<60;j++){
          const t=sec-59+j,b=t%60;
          if(stamps[b]!==t)continue;
          for(let k=0;k<n;k++){
            const v=cores[b*n+k];
            x.fillStyle=colors[v>80?1:0];x.globalAlpha=.08+.92*v/100;
            x.fillRect(j*dx,k*dy,dx-.65,Math.max(.3,dy-.6));
          }
        }
        x.globalAlpha=1;
      }
    }
  }
  // A single instanced draw replaces hundreds of Canvas path operations.
  // Persist only this small panel's trail buffer, never the 4K stage.
  function setupFlow(c){
    if(typeof createHaloGPU!=='function'||!c.width||!c.height)return null;
    const g=c.getContext('webgl2',{antialias:false,depth:false,stencil:false,
      preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true});
    if(!g)return null;
    function build(){
      const program=g.createProgram();
      const shader=(type,code)=>{
        const s=g.createShader(type);
        g.shaderSource(s,'#version 300 es\nprecision highp float;\n'+code);
        g.compileShader(s);g.attachShader(program,s);g.deleteShader(s);
      };
      shader(g.VERTEX_SHADER,`
        layout(location=0) in vec4 path;
        uniform vec4 view;
        out vec2 uv;
        void main(){
          vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
          uv=(q-.5)*vec2(view.z+2.,2.82);
          vec2 p=path.xy+mat2(path.zw,vec2(-path.w,path.z))*(uv+vec2(view.z*.5,0.));
          gl_Position=vec4((view.z<0.?q:p*view.xy)*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        }`);
      shader(g.FRAGMENT_SHADER,`
        in vec2 uv;
        out vec4 pixel;
        uniform vec4 view;
        uniform vec3 tint;
        void main(){
          vec2 edge=(vec2(.5*view.z,.41)-abs(uv))*view.w+.5;
          float alpha=.76*clamp(edge.x,0.,1.)*clamp(edge.y,0.,min(1.,view.w*.82));
          pixel=view.z<0.?vec4(0.,0.,0.,view.w):vec4(tint,1.)*alpha;
        }`);
      g.linkProgram(program);
      if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
      g.useProgram(program);g.enable(g.BLEND);
      const view=g.getUniformLocation(program,'view'),ink=g.getUniformLocation(program,'tint');
      g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER,paths.byteLength,g.STREAM_DRAW);
      g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,16,0);g.vertexAttribDivisor(0,1);
      let last='';
      return (dt,distance,color)=>{
        if(lost)return;
        g.viewport(0,0,c.width,c.height);
        g.bufferSubData(g.ARRAY_BUFFER,0,paths);
        g.blendFunc(g.ZERO,g.ONE_MINUS_SRC_ALPHA);
        g.uniform4f(view,0,0,-1,1-Math.exp(-dt*10));
        g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,1);
        if(last!==color){
          last=color;
          const rgb=parseInt(color.slice(1),16);
          g.uniform3f(ink,(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255);
        }
        g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
        g.uniform4f(view,1/c.w,1/c.h,distance+2,c.width/c.w);
        g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,particles.length/3);
      };
    }
    let lost=false;
    function fallback(){
      const copy=c.cloneNode(false);c.replaceWith(copy);canvases[0]=copy;
      flowGL=null;fit();
    }
    try{
      c.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
      c.addEventListener('webglcontextrestored',()=>{
        try{flowGL=build();lost=false}catch{fallback()}
      });
      return build();
    }catch{queueMicrotask(fallback);return ()=>{}}
  }
  const paths=new Float32Array(particles.length/3*4);
  let currentRate=0;
  function flow(dt){
    const {x,w,h}=canvases[0];if(!(x||flowGL)||!showUI||!w||!h)return;
    currentRate+=(rate-currentRate)*(1-Math.exp(-dt*2));
    // Ryder191's vector field, with real output speed and time-based trails.
    const color=colors[currentRate>.6?1:currentRate>.02?0:2];
    const distance=(18+currentRate*68)*dt,p=particles;
    if(!flowGL){
      x.globalCompositeOperation='destination-out';x.globalAlpha=1-Math.exp(-dt*10);
      x.fillRect(0,0,w+1,h+1);
      x.globalCompositeOperation='source-over';x.globalAlpha=.76;
      x.strokeStyle=color;x.lineWidth=.82;x.beginPath();
    }
    for(let i=0,j=0;i<p.length;i+=3){
      const a=p[i],b=p[i+1];
      const theta=Math.sin(a*.035+T*.6)*Math.cos(b*.05-T*.4)*Math.PI+Math.sin((a+b)*.01+T*.2);
      const u=Math.cos(theta),v=Math.sin(theta);
      if(flowGL){paths[j++]=a;paths[j++]=b;paths[j++]=u;paths[j++]=v}
      else{x.moveTo(a,b);x.lineTo(a+u*(distance+2),b+v*(distance+2))}
      p[i]+=u*distance;p[i+1]+=v*distance;p[i+2]-=dt;
      if(p[i+2]<0||p[i]<0||p[i+1]<0||p[i]>w||p[i+1]>h){
        p[i]=rnd()*w;p[i+1]=rnd()*h;p[i+2]=1+rnd()*3;
      }
    }
    if(flowGL)flowGL(dt,distance,color);else{x.stroke();x.globalAlpha=1}
  }
  // Smooth one shared multiplier. Every frame starts from the user's base values,
  // even after an edit or preset switch. Never feed boosted values back into them.
  const links=[['ringSpeed',.65,3],['beamBright',.35,2.5],['webSpin',.90,5],
    ['runnerSpeed',.95,4],['dataFlicker',.44,4],['rimBright',.16,2]];
  const demo=el('linkDemo'),readout=el('linkRead');
  let gain=0,previewUntil=0,nextRead=0;
  function applyGain(){
    for(let i=0;i<links.length;i++){
      const link=links[i],key=link[0];
      C[key]=Math.min(link[2],tuning[key]*(1+gain*link[1]));
    }
  }
  function delta(key){
    const base=tuning[key];
    return base?'+'+Math.round(100*(C[key]/base-1))+'%':'关';
  }
  function describeLink(){
    if(panel.hidden)return;
    const active=previewUntil>0||visualLink&&!!frame;
    readout.classList.toggle('on',active);
    text(readout,active?'圆环 '+delta('ringSpeed')+'　亮线 '+delta('runnerSpeed')+'　光束 '+delta('beamBright'):
      visualLink?'等待本机采集器 · 使用手动参数':'加快圆环和亮线，提亮光束');
    nextRead=T+.2;
  }
  function syncLink(preview=false){
    previewUntil=preview?performance.now()+4000:0;
    demo.setAttribute('aria-pressed',String(preview));
    text(demo,preview?'停止预览':'高负载预览 4 秒');
    if(!visualLink||!frame){gain=0;applyGain()}
    describeLink();
  }
  demo.onclick=()=>syncLink(!previewUntil);
  function modulate(dt){
    if(previewUntil&&performance.now()>=previewUntil)syncLink();
    if(!visualLink&&!previewUntil)return;
    const target=previewUntil?1:rate*.7+load*.3;
    gain+=(target-gain)*(1-Math.exp(-dt*3));
    if(Math.abs(target-gain)<.0001)gain=target;
    applyGain();
    if(!panel.hidden&&T>=nextRead)describeLink();
  }
  return {ingest,offline,repaint,fit,flow,modulate,syncLink,busy:()=>!!frame?.codex.active,
    stats:()=>({received,charts,totalRows,active:frame?.codex.active??0,ts:frame?.ts,rate})};
})();
