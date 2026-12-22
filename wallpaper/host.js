'use strict';
let paused=false,leaving=false,port=8791,source=null,retry=0,watch=0,backoff=1000,scalePropertyReceived=false;
let raf=0,frames=0,errors=0,previous=0,lastReport=0,stageKey='',resizeTimer=0,booted=false;
const chkEl=el('chk');
function drawCallout(line){
  if(!showUI)return;
  const angle=-thS*.32,r=RO+30,z=hudScale;
  const x=(cx+Math.cos(angle)*r-cam.x)*cam.z+W/2,y=(cy+Math.sin(angle)*r-cam.y)*cam.z+H/2;
  const bx=clamp(x+120*cam.z,8,W-212*z),by=clamp(y-40*cam.z,50*z,H-56*z);
  const px=Math.round(bx*4)/4,py=Math.round(by*4)/4;
  if(chkEl.px!==px||chkEl.py!==py||chkEl.z!==z){
    chkEl.px=px;chkEl.py=py;chkEl.z=z;chkEl.style.transform='translate('+px+'px,'+py+'px) scale('+z+')';
  }
  if(line){line(x,y,bx,by+12*z,.8,.55,6);line(x-1.5,y,x+1.5,y,3,1,3);return}
  S.strokeStyle='rgba(230,233,238,.55)';S.lineWidth=.8;S.beginPath();S.moveTo(x,y);S.lineTo(bx,by+12*z);S.stroke();
  S.fillStyle='#fff';S.fillRect(x-1.5,y-1.5,3,3);
}
const stopped=()=>paused||document.hidden||leaving;
function queue(){if(!raf&&ready&&!stopped())raf=requestAnimationFrame(animate)}
function animate(now){
  raf=0;if(stopped()||!ready)return;
  if(!pace){
    if(!panel.hidden||hud.busy()||audioPeak>.015)lastBusy=now;
    divisor=now-lastBusy>=12000?2:1;
    if(divisor===1)skip=0;
  }
  if(skip>0){skip--;queue();return}
  skip=divisor-1;
  const dt=previous?clamp((now-previous)*.001,0,.05*divisor):1/60;
  previous=now;T+=dt;
  HFMusic.tick(dt,performance.now());hud.modulate(dt);
  drawStage(dt);if(showUI)hud.flow(dt);
  frames++;queue();
}
function resizeAll(){
  if(!booted||stopped())return false;
  const r=stage.getBoundingClientRect();
  if(r.width<20||r.height<20){ready=false;return false}
  DPR=Math.min(devicePixelRatio||1,2,3840/r.width,2160/r.height);
  const key=[r.width,r.height,DPR,C.ringWidth,hudScale,showUI].join('/');
  if(ready&&key===stageKey)return false;
  stageKey=key;resizeStage();hud.fit();ready=true;previous=0;
  pending.clear();queue();return true;
}
function resizeSoon(){
  clearTimeout(resizeTimer);resizeTimer=setTimeout(resizeAll,125);
}
new ResizeObserver(resizeSoon).observe(el('stageWrap'));
addEventListener('resize',()=>{setScale(desk.zoom);resizeSoon()});
function report(){
  const now=Date.now();
  if(now-lastReport<15000||!ready)return;
  lastReport=now;
  const a=HFMusic.stats(),m=hud.stats();
  const values=[innerWidth,innerHeight,Math.round(hudScale*100),frames,errors,+showUI,+scalePropertyReceived,+!!m.received,m.active,m.totalRows,+a.registered,a.callbacks,a.signals,
    ['','关闭','等待声音','背景音乐','系统音频','动效预览'].indexOf(a.source)];
  fetch('http://127.0.0.1:'+port+'/api/health?hud='+values.map(v=>clamp(v|0,0,999999999)).join(','),{cache:'no-store',credentials:'omit'}).catch(()=>{});
}
function disconnect(){
  clearTimeout(retry);clearTimeout(watch);retry=watch=0;
  if(source){source.close();source=null}
}
function lost(){
  disconnect();hud.offline();
  if(!stopped()){
    retry=setTimeout(connect,backoff);backoff=Math.min(backoff*2,15000);
  }
}
function connect(){
  // pageshow can precede the host's initial port setting.
  if(!booted||source||stopped())return;
  clearTimeout(retry);retry=0;
  const s=source=new EventSource('http://127.0.0.1:'+port+'/api/stream');
  watch=setTimeout(lost,6500);
  s.onmessage=e=>{
    if(source!==s)return;
    let data;
    try{data=JSON.parse(e.data)}catch{return}
    if(data.type!=='frame'||!hud.ingest(data.frame))return;
    clearTimeout(watch);watch=setTimeout(lost,Math.max(1,6500+data.frame.ts-Date.now()));
    backoff=1000;report();
  };
  s.onerror=()=>{if(s===source)lost()};
}
function resume(){
  previous=skip=0;lastBusy=performance.now();
  if(stopped()){
    cancelAnimationFrame(raf);raf=0;disconnect();return;
  }
  if(Date.now()-hud.stats().ts>6500)hud.offline();
  connect();resizeAll();queue();
}
document.addEventListener('visibilitychange',resume);
addEventListener('pagehide',()=>{leaving=true;resume()});
addEventListener('pageshow',()=>{leaving=false;resume()});
addEventListener('error',()=>errors++);
addEventListener('unhandledrejection',()=>errors++);
const keys={tempo:'tempo',ringspeed:'ringSpeed',camera:'camera',camzoom:'camZoom',beamglow:'beamGlow',glow:'glow',scanlines:'scan'};
const seen=desk.host||(desk.host={});
const defaults={preset:'MINE',tempo:.6,ringspeed:.6,camera:true,camzoom:1,glow:1.1,beamglow:2.6,scanlines:true};
function applyUserProperties(p){
  HFMusic.applyHost(p);
  let save=false,changed=false;
  function update(k,hasLocal){
    if(p[k]?.value==null)return false;
    const v=p[k].value;
    if(v===seen[k])return false;
    const take=Object.prototype.hasOwnProperty.call(seen,k)||!hasLocal;
    seen[k]=v;save=true;
    return take;
  }
  if(p.uiscale)scalePropertyReceived=true;
  if(update('uiscale',desk.zoom!=null)){desk.zoom=+seen.uiscale;setScale(desk.zoom);resizeSoon()}
  if(update('daytheme',desk.day!=null)){desk.day=!!seen.daytheme;setDay(desk.day)}
  if(p.showui&&showUI!==!!p.showui.value){
    showUI=!!p.showui.value;document.body.classList.toggle('clean',!showUI);resizeSoon();
  }
  if(p.apiport){
    const v=+p.apiport.value;
    if(Number.isInteger(v)&&v>=1&&v<=65535&&v!==port){
      disconnect();port=v;hud.offline();backoff=1000;connect();
    }
  }
  const preserve=!!initialCfg||!!savedMine||hasForced;
  if(update('preset',preserve)&&presetNames.includes(seen.preset)&&!hasForced){
    curPreset=seen.preset;Object.assign(tuning,PRESETS[curPreset]);changed=true;
  }
  for(const [key,name] of Object.entries(keys)){
    const initial=!Object.prototype.hasOwnProperty.call(seen,key);
    if(!update(key,preserve)||hasForced||initial&&seen[key]===defaults[key]&&curPreset!=='MINE')continue;
    tuning[name]=valuesFrom({[name]:+seen[key]},tuning)[name];changed=true;
  }
  if(changed){restoreTuning();syncPanel();persist()}
  if(save)storeValue(prefsKey,desk);
  if(scalePropertyReceived)start();
  HFMusic.register();
}
window.wallpaperPropertyListener={
  applyUserProperties,
  setPaused(v){paused=!!v;HFMusic.setPaused(paused);resume()},
  setAudioMuted(v){HFMusic.setMuted(!!v)}
};
function start(){
  if(booted)return;booted=true;resizeSoon();connect();
}
(document.fonts?.ready||Promise.resolve()).then(()=>{if(scalePropertyReceived)start();else setTimeout(start,350)});
window.hfStats=()=>({...hud.stats(),frames,errors,scale:Math.round(hudScale*100),divisor,ready,paused,
  gpu:!!window.hfGpu&&el('stageGPU')?.style.display==='block',backing:[stage.width,stage.height],
  size:[el('stageGPU')?.width,el('stageGPU')?.height],connected:source?.readyState===1,visualLink,audio:HFMusic.stats()});
