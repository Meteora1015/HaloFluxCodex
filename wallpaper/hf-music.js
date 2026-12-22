/* HALOFLUX by Ryder191 — local noncommercial modification. See LICENSE. */
(() => {
  'use strict';
  const key='haloflux.sound.v2', saved=lsGet(key), old=lsGet('haloflux.bgm.v1');
  const get=id=>document.getElementById(id), au=get('bgmAudio');
  const defs={music:!!old?.on,volume:old?.vol??55,audioreactive:true,audioamount:35,
    runnerbeat:true,beatsense:35,beatoffset:0};
  const host={...saved?.host}, state={};
  function normalize(k,v){
    if(typeof defs[k]==='boolean')return !!v;
    if(k==='beatoffset')return Number.isFinite(+v)?Math.max(-120,Math.min(200,Math.round(+v/5)*5)):0;
    return Number.isFinite(+v)?Math.min(100,Math.max(0,Math.round(+v))):defs[k];
  }
  for(const k in defs)state[k]=normalize(k,saved?.values?.[k]??defs[k]);
  const query=new URLSearchParams(location.search);
  if(query.has('music'))state.music=query.get('music')==='1';
  let muted=false,paused=false,armed=false,pending=false,epoch=0,fade=0,saveTimer=0,writeNeeded=false;
  const volume=()=>Math.pow(state.volume/100,1.6);
  const allowed=()=>state.music&&!muted&&!paused&&!document.hidden;
  function commit(){
    clearTimeout(saveTimer);
    if(!writeNeeded)return;
    try{
      localStorage.setItem(key,JSON.stringify({values:state,host}));
      writeNeeded=false;get('soundWarning').hidden=true;
    }catch(e){get('soundWarning').hidden=false;}
  }
  function save(immediate){
    writeNeeded=true;clearTimeout(saveTimer);
    if(immediate)commit();else saveTimer=setTimeout(commit,140);
  }
  addEventListener('pagehide',commit);
  function sync(){
    for(const k in defs){
      const el=get('hf-'+k);
      if(el.type==='checkbox')el.checked=state[k];
      else{
        const value=state[k],label=k==='beatoffset'?(value>0?'+':'')+value+' ms':value+'%';
        el.value=value;get('hf-'+k+'-out').textContent=label;
        el.setAttribute('aria-valuetext',label);
      }
    }
    get('hf-demo').disabled=!state.audioreactive||!state.audioamount;
    get('hf-runnerbeat').disabled=get('hf-demo').disabled;
    get('hf-beatsense').disabled=get('hf-beatoffset').disabled=!state.runnerbeat||get('hf-demo').disabled;
    get('hf-play').textContent=au.error?'文件不可用':!state.music?'已关闭':muted?'宿主静音':paused||document.hidden?'已暂停':armed?'点击播放':!state.volume?'静音':au.paused?'就绪':'播放中';
  }
  function tween(to,ms,done){
    cancelAnimationFrame(fade);
    const start=performance.now(),from=au.volume;
    if(!ms||from===to){au.volume=to;done?.();return;}
    function step(t){
      const f=Math.max(0,Math.min(1,(t-start)/ms));
      au.volume=from+(to-from)*f;
      if(f<1)fade=requestAnimationFrame(step);else done?.();
    }
    fade=requestAnimationFrame(step);
  }
  function unlock(e){
    if(armed&&allowed()&&!e.target.closest?.('#hf-play,#hf-music')&&e.key?.toLowerCase()!=='m')play();
  }
  function arm(on){
    if(armed===on)return;
    armed=on;
    for(const event of ['pointerdown','keydown','touchend']){
      if(on)window.addEventListener(event,unlock,true);
      else window.removeEventListener(event,unlock,true);
    }
  }
  function play(){
    if(!allowed()||pending)return;
    arm(false);
    if(!au.paused){tween(volume(),160);sync();return;}
    const id=++epoch;
    pending=true;
    tween(0,0);
    if(!au.src)au.src=au.dataset.src;
    function finished(ok){
      if(id!==epoch)return;
      pending=false;
      if(!allowed())return;
      if(ok)tween(volume(),520);
      else arm(true);
      sync();
    }
    try{Promise.resolve(au.play()).then(()=>finished(true),()=>finished(false));}
    catch(e){finished(false);}
  }
  function reconcile(hard=false){
    if(allowed())play();
    else {
      ++epoch;pending=false;arm(false);
      tween(0,hard?0:220,()=>{au.pause();sync();});
    }
    sync();
  }
  function update(changes,immediate=true){
    const was=state.music,before=state.volume,offset=state.beatoffset;
    for(const k in defs)if(Object.prototype.hasOwnProperty.call(changes,k))state[k]=normalize(k,changes[k]);
    if(was!==state.music)reconcile();
    else if(before!==state.volume&&allowed()&&!pending&&!au.paused)tween(volume(),state.volume?45:0);
    if(!state.audioreactive||!state.audioamount)resetInput();
    else if(!state.runnerbeat)resetBeat();
    else if(offset!==state.beatoffset)reschedule(performance.now());
    sync();save(immediate);
  }
  function applyHost(props){
    const changes={};
    let dirty=false;
    for(const k in defs){
      if(props[k]?.value==null)continue;
      const v=normalize(k,props[k].value);
      if(host[k]===v)continue;
      // Remember host values separately: an identical startup snapshot must
      // preserve a more recent local edit even after the wallpaper restarts.
      if(k in host || !saved?.values || !(k in saved.values))changes[k]=v;
      host[k]=v;dirty=true;
    }
    if(dirty)update(changes);
  }
  for(const k in defs){
    const el=get('hf-'+k),toggle=el.type==='checkbox';
    el.addEventListener(toggle?'change':'input',()=>update({[k]:toggle?el.checked:+el.value},toggle));
    if(!toggle)el.addEventListener('change',commit);
  }
  get('cClose').addEventListener('click',commit);
  get('hf-play').addEventListener('click',()=>{if(armed)play();else update({music:!state.music});});
  document.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    if(e.key.toLowerCase()==='m')update({music:!state.music});
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){commit();resetInput()}reconcile(true);});
  au.addEventListener('error',sync);
  // Short-lived spectral levels only. No device access or waveform storage.
  const meter=get('hf-audio'), lamps=meter.querySelectorAll('i'), signal=get('hf-signal');
  const demo=get('hf-demo'), bins=new Float32Array(33), levels=new Float32Array(64);
  let demoEnd=0,nextMeter=0;
  meter.addEventListener('click',e=>{
    e.stopPropagation();toggleConsole(true);get('soundOptions').open=true;
    panel.querySelector('.body').scrollTop=0;
  });
  meter.addEventListener('dblclick',e=>e.stopPropagation());
  demo.addEventListener('click',()=>{
    resetBeat();
    demoEnd=demoEnd>performance.now()?0:performance.now()+4000;
  });
  const bands=[0,0,0],peak=[.09,.05,.028],floors=[.008,.004,.002];
  const attack=[.048,.095,.07],release=[.26,.40,.24];
  const smooth=[0,0,0],track=window.hfTrack;
  let callbacks=0,signals=0,lastSignal=-Infinity,lastInput=-Infinity,lastLabel='',registered=false;
  // The callback clock measures actual onsets. The frame clock presents the
  // pulse. Never let a delayed (or predicted) pulse change the measured tempo.
  const lamp=get('hf-pulse');
  let lit=false,previousBass=0,average=0,noise=0,edgePeak=0,lastBass=-Infinity;
  let beatSource='',trackIndex=-1,hits=0,hitAt=-Infinity,hitSize=0;
  let onset=-Infinity,phase=0,period=0,confidence=0,accent=0;
  let due=Infinity,anticipate=Infinity,predicted=false;
  function light(on){
    if(lit===on)return;
    lit=on;lamp.classList.toggle('on',on);
  }
  function clearDetector(){
    previousBass=average=noise=edgePeak=period=phase=confidence=accent=0;
    lastBass=onset=-Infinity;due=anticipate=Infinity;predicted=false;
    beatSource='';trackIndex=-1;
  }
  function resetBeat(){
    clearDetector();hitAt=-Infinity;hitSize=0;
    soundFX.follow=soundFX.hit=0;light(false);
  }
  function reschedule(now){
    const shift=state.beatoffset;
    if(due!==Infinity)due=onset+Math.max(0,shift);
    const next=phase+period+shift;
    anticipate=shift<0&&confidence>=3&&!predicted&&next>now?next:Infinity;
  }
  function detect(bass,now,source){
    if(!state.runnerbeat)return;
    if(beatSource!==source||now-lastBass>240){
      clearDetector();beatSource=source;
    }
    const dt=Math.min(.1,(now-lastBass)*.001);
    const s=state.beatsense*.01,gap=now-onset;
    const rise=Math.max(0,bass-previousBass);
    // Keep a decaying reference for the loudest recent attack. A quieter
    // bass fill should not steal the next downbeat's refractory interval.
    edgePeak*=Math.exp(-dt/1.65);
    const err=now-(phase+period),windowMs=Math.max(65,period*.14);
    const aligned=confidence>=3&&Math.abs(err)<=windowMs;
    const early=confidence>=3&&err< -windowMs;
    const relative=(.72-.58*s)*(aligned?.72:early?1.38:1);
    const threshold=Math.max(.185-.135*s,noise*(3.05-1.45*s),average*(.26-.15*s),edgePeak*relative);
    const minGap=early?Math.max(310-100*s,period*(.78-.19*s)):310-100*s;
    if(gap>=minGap&&bass>.34-.23*s&&rise>threshold&&bass>average*(1.16-.09*s)){
      const covered=predicted&&(now-hitAt<220||Math.abs(err)<Math.max(110,period*.28));
      // Require three similar intervals. Reacquire promptly after a tempo
      // change. The phase estimate damps the host callback's time quantization.
      if(gap<280||gap>1100){
        period=confidence=0;phase=now;
      }else if(!period||Math.abs(err)>windowMs){
        period=gap;confidence=1;phase=now;
      }else{
        period+=.36*(gap-period);phase=now-.42*err;
        confidence=Math.min(6,confidence+1);
      }
      onset=now;predicted=false;
      accent=Math.min(1,.50+rise*.62);
      due=covered?Infinity:now+Math.max(0,state.beatoffset);
      reschedule(now);
    }
    edgePeak=Math.max(edgePeak,rise);
    average+=(bass-average)*(1-Math.exp(-dt/.23));
    noise+=(rise-noise)*(1-Math.exp(-dt/.6));
    previousBass=bass<previousBass?bass:previousBass+rise*(1-Math.exp(-dt/.034));
    lastBass=now;
  }
  function beat(now,dt,preview,external,local,off,level){
    if(!state.runnerbeat)return;
    if(preview){
      const pos=(now-demoEnd+4000)%500;
      detect(pos<105?1:0,now,'demo');
    }else if(local&&off!==trackIndex){
      if(off<trackIndex||off>trackIndex+6)beatSource='';
      detect(level*(track[off]||0)/255,now,'music');
      trackIndex=off;
    }
    const source=preview?'demo':external?'system':local?'music':'';
    if(beatSource&&beatSource!==source){
      clearDetector();hitAt=-Infinity;
    }
    // Negative offsets may anticipate just one beat. Only a new real onset
    // arms the next one. A missing callback or source switch cancels it.
    if(now>=due){
      if(now-due<140){hitAt=due;hitSize=accent;hits++}
      due=Infinity;
    }else if(now>=anticipate){
      if(now-lastBass<135&&now-anticipate<90&&(source!=='system'||now-lastSignal<145)){
        predicted=true;hitAt=anticipate;hitSize=accent;hits++;
      }
      anticipate=Infinity;
    }
    const age=Math.max(0,(now-hitAt)*.001);
    const strength=Math.sqrt(state.audioamount*.01);
    // During playback there is only one clock for the solitary lines.
    // Coast through quiet passages, crossfade to idle motion after silence.
    if(source)soundFX.follow=1;
    else soundFX.follow*=Math.exp(-dt/.32);
    if(soundFX.follow<.001)soundFX.follow=0;
    soundFX.hit=age<.56?hitSize*strength*Math.exp(-age/.098):0;
    light(!panel.hidden&&age<.095);
  }
  function resetInput(){
    resetBeat();
    lastInput=lastSignal=-Infinity;
    bands.fill(0);bins.fill(0);demoEnd=0;
    smooth.fill(0);spectrum.fill(0);audioPeak=0;
    soundFX.beam=soundFX.length=soundFX.web=soundFX.rim=1;
    nextMeter=0;
  }
  function receive(data){
    ++callbacks;
    if(!data||data.length<128||!state.audioreactive||!state.audioamount||paused||document.hidden)return;
    let lo=0,mid=0,hi=0;
    for(let i=0;i<64;i++){
      const a=Math.min(2,Math.max(0,+data[i]||0)),b=Math.min(2,Math.max(0,+data[i+64]||0));
      const e=(a*a+b*b)*.5;
      levels[i]=e;
      if(i<6)lo+=e;else if(i<26)mid+=e;else hi+=e;
    }
    const now=performance.now(),decay=Math.exp(-Math.min(5,(now-lastInput)/1000)/1.8);
    lastInput=now;
    bands[0]=Math.sqrt(lo/6);bands[1]=Math.sqrt(mid/20);bands[2]=Math.sqrt(hi/38);
    for(let i=0;i<3;i++){
      const level=Math.max(0,bands[i]-floors[i]);
      peak[i]=Math.max(floors[i]*9,level,peak[i]*decay);
      bands[i]=Math.min(1,level/peak[i]);
    }
    const audible=Math.max(bands[0],bands[1],bands[2])>.012;
    // A silent system callback must not restart the local track detector.
    if(now>=demoEnd&&(audible||beatSource==='system'))detect(bands[0]*.96+bands[1]*.04,now,'system');
    for(let i=0;i<33;i++){
      const k=Math.min(62,Math.floor(62*Math.pow(i/32,1.6))),g=k<6?0:k<26?1:2;
      const l=Math.sqrt((levels[k]+levels[k+1])*.5);
      bins[i]=Math.min(1,Math.max(0,l-floors[g])/peak[g]);
    }
    if(audible){lastSignal=now;++signals;}
  }
  function tick(dt,now){
    const active=state.audioreactive&&state.audioamount>0&&!paused;
    const external=active&&now-lastSignal<340&&now-lastInput<155;
    const local=active&&!external&&track&&allowed()&&!au.paused&&!au.muted&&au.volume>0&&au.readyState>=2;
    const preview=active&&now<demoEnd;
    const source=!active?'关闭':preview?'动效预览':external?'系统音频':local?'背景音乐':'等待声音';
    if(source!==lastLabel){
      signal.textContent=source;lastLabel=source;get('hf-source').textContent=source;
      demo.textContent=preview?'停止预览':'预览 4 秒';
    }
    const cursor=local?au.currentTime*24:0,off=Math.floor(cursor)*3,mix=cursor%1;
    const level=local?Math.min(1,Math.sqrt(au.volume)*1.7):0;
    if(active)beat(now,dt,preview,external,local,off,level);
    for(let i=0;i<3;i++){
      let x=0;
      if(preview){
        const phase=((now-demoEnd+4000+490-i*130)%500)/500;
        x=.06+.94*Math.exp(-phase*5);
      }
      else if(external)x=bands[i];
      else if(local)x=level*((track[off+i]||0)*(1-mix)+(track[off+3+i]||0)*mix)/255;
      x*=state.audioamount*.01;
      const rate=x>smooth[i]?attack[i]:release[i];
      smooth[i]+=(x-smooth[i])*(1-Math.exp(-dt/rate));
      if(smooth[i]<.0001)smooth[i]=0;
    }
    if(now>=nextMeter){
      nextMeter=now+62;
      for(let i=0;i<3;i++){
        const y=Math.round(1+12*Math.min(1,smooth[i]*2.6));
        if(lamps[i].level!==y){lamps[i].level=y;lamps[i].style.transform='scaleY('+(y/13)+')';}
      }
    }
    audioPeak=0;
    for(let i=0;i<33;i++){
      const k=i<9?0:i<21?1:2;
      const band=smooth[k];
      let x=active?band:0;
      if(active&&external&&!preview)x=.30*x+.70*bins[i]*state.audioamount*.01;
      else if(x>0)x*=1.28+.35*Math.cos(i*1.45-now*.006);
      x=Math.min(1,x*1.55);
      spectrum[i]+=(x-spectrum[i])*(1-Math.exp(-dt/(x>spectrum[i] ? .038 : .15)));
      if(spectrum[i]<.0005)spectrum[i]=0;
      audioPeak=Math.max(audioPeak,spectrum[i]);
    }
    soundFX.beam=1+smooth[0]*.44;
    soundFX.length=1+smooth[0]*.038;
    soundFX.web=1+smooth[1]*.64;
    soundFX.rim=1+smooth[2]*.23;
  }
  function register(){
    if(registered||typeof window.wallpaperRegisterAudioListener!=='function')return;
    try{window.wallpaperRegisterAudioListener(receive);registered=true;}
    catch(e){console.warn('HALOFLUX audio listener unavailable',e);}
  }
  window.HFMusic={applyHost,tick,register,
    setPaused(p){if(!!p===paused)return;paused=!!p;resetInput();reconcile(true);},
    setMuted(m){if(!!m===muted)return;muted=!!m;reconcile(true);},
    stats:()=>({...state,registered,callbacks,signals,hits,source:lastLabel,playing:!au.paused,muted,paused,
      bpm:confidence>=3&&performance.now()-onset<period+160?Math.round(60000/period):0})
  };
  window.__bgm={set:on=>update({music:on}),setVol:v=>update({volume:v}),isOn:()=>state.music,kick:play};
  register();
  if(!registered){
    window.addEventListener('load',register,{once:true});
    for(const ms of [250,1000,3000])setTimeout(register,ms);
  }
  au.volume=0;
  sync();
  // Allow the host to supply its settings first, including pause and mute.
  setTimeout(()=>{if(allowed()&&au.paused&&!armed)play();},350);
})();
