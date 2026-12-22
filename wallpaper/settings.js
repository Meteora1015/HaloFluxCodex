'use strict';
const el=id=>document.getElementById(id);
const panel=el('cpanel'),LS_KEY='paperlab.cfg.v2',MINE_KEY='paperlab.mine.v2',paceKey='haloflux.pace.v1';
const prefsKey='haloflux.desktop.v1';
function lsGet(key=LS_KEY){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function storeValue(key,v){
  try{localStorage.setItem(key,JSON.stringify(v));return true}
  catch{el('cStorage').hidden=false;return false}
}
function valuesFrom(src,base){
  const out={...base};
  for(const [key,,low,high,step] of PARAMS){
    if(!Number.isFinite(src?.[key]))continue;
    out[key]=clamp(step===1?Math.round(src[key]):src[key],low,high);
  }
  return out;
}
const initialCfg=lsGet(),savedMine=lsGet(MINE_KEY),desk=lsGet(prefsKey)||{};
const presetNames=['MINE','A','B'];
const forced=(new URLSearchParams(location.search).get('preset')||'').toUpperCase();
const hasForced=presetNames.includes(forced);
PRESETS.MINE=valuesFrom(savedMine,PRESETS.MINE||BASE);
let curPreset=hasForced?forced:presetNames.includes(initialCfg?.preset)?initialCfg.preset:'MINE';
const tuning=valuesFrom(hasForced?null:initialCfg?.values,PRESETS[curPreset]);
let visualLink=initialCfg?.visualLink??!savedMine;
let pace=[0,2,3].includes(lsGet(paceKey))?lsGet(paceKey):1,divisor=pace||1,skip=0;
let lastBusy=performance.now();
let ready=false,T=0,hudScale=1,showUI=true,day=!!desk.day;
let rebuildTimer;
const pending=new Set(), widgets=new Map();
function rebuild(){
  if(!ready)return;
  if(pending.has('resize')&&resizeAll()){pending.clear();return}
  if(pending.has('web'))buildWeb(true);
  if(pending.has('slots'))for(const tile of ringTiles)tile.dirty=true;
  if(pending.has('flyers'))initFlyers();
  pending.clear();
}
function restoreTuning(){
  for(const [k,,,,,,action] of PARAMS){
    if(C[k]!==tuning[k]&&action&&ready)pending.add(action);
    C[k]=tuning[k];
  }
  document.body.classList.toggle('noscan',!C.scan);
  if(pending.size){clearTimeout(rebuildTimer);rebuildTimer=setTimeout(rebuild,190)}
}
function persist(asMine=false){
  // Only the manual values go into the preset. The switch is a desktop preference.
  const next={preset:asMine?'MINE':curPreset,values:tuning,visualLink};
  let before;
  try{
    before=localStorage.getItem(LS_KEY);
    localStorage.setItem(LS_KEY,JSON.stringify(next));
    if(asMine){
      try{localStorage.setItem(MINE_KEY,JSON.stringify(tuning))}
      catch(err){
        if(before===null)localStorage.removeItem(LS_KEY);
        else localStorage.setItem(LS_KEY,before);
        throw err;
      }
    }
    el('cStorage').hidden=true;return true;
  }catch{el('cStorage').hidden=false;return false}
}
function syncPanel(){
  for(const [k,w] of widgets){
    w.range.value=tuning[k];w.num.value=+tuning[k].toFixed(5);
    w.row.classList.toggle('chg',tuning[k]!==PRESETS[curPreset][k]);
  }
  for(const b of panel.querySelectorAll('[data-p]'))b.classList.toggle('on',b.dataset.p===curPreset);
  el('cLink').checked=visualLink;
}
function loadPreset(name,values){
  curPreset=name;
  Object.assign(tuning,valuesFrom(values,PRESETS[name]));
  restoreTuning();syncPanel();persist();
}
function initWidgets(){
  const groups=new Map();
  for(const [key,label,min,max,step,section] of PARAMS){
    if(!groups.has(section)){
      const d=document.createElement('details'),title=document.createElement('summary');
      title.textContent=section;d.append(title);d.open=groups.size===0;groups.set(section,d);el('groups').append(d);
    }
    const row=document.createElement('label'),desc=document.createElement('span');
    row.className='row';row.dataset.k=key;desc.title=desc.textContent=label;
    function input(type){
      const n=document.createElement('input');Object.assign(n,{min,max,step,type});
      n.setAttribute('aria-label',label);return n;
    }
    const range=input('range'),num=input('number');
    row.append(desc,range,num);groups.get(section).append(row);
    widgets.set(key,{range,num,row});
    function edit(e){
      const value=e.target.valueAsNumber;
      if(!Number.isFinite(value))return;
      tuning[key]=clamp(step===1?Math.round(value):value,min,max);
      if(e.target===range)num.value=tuning[key];else range.value=tuning[key];
      row.classList.toggle('chg',tuning[key]!==PRESETS[curPreset][key]);
      restoreTuning();el('notice').textContent='';
    }
    range.oninput=num.oninput=edit;
    range.onchange=num.onchange=()=>{num.value=+tuning[key].toFixed(5);persist()};
  }
}
function toggleConsole(open=panel.hidden){
  if(open){
    if(!widgets.size)initWidgets();
    syncPanel();el('notice').textContent='';
  }else if(!panel.hidden)persist();
  panel.hidden=!open;
  hud.syncLink();
}
el('consoleToggle').onclick=()=>toggleConsole();
el('cClose').onclick=()=>toggleConsole(false);
el('hf-pace').value=pace;
el('autoHint').hidden=pace!==0;
el('hf-pace').onchange=e=>{
  pace=+e.target.value;divisor=pace||1;skip=0;lastBusy=performance.now();
  el('autoHint').hidden=pace!==0;storeValue(paceKey,pace);
};
el('cLink').onchange=e=>{
  visualLink=e.target.checked;el('notice').textContent='';
  hud.syncLink();persist();
};
panel.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>loadPreset(b.dataset.p));
el('reset').onclick=()=>loadPreset(curPreset);
el('save').onclick=()=>{
  el('notice').textContent='';
  if(!persist(true))return;
  curPreset='MINE';PRESETS.MINE={...tuning};
  syncPanel();el('notice').textContent='已保存为默认 · 负载联动'+(visualLink?'已开启':'已关闭');
};
function transfer(text){
  const ta=el('transfer');ta.value=text;ta.hidden=el('apply').hidden=false;ta.focus();ta.select();
}
el('export').onclick=()=>{
  const text=JSON.stringify({preset:curPreset,values:tuning},null,2);
  transfer(text);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  a.download='HaloFluxCodex-'+curPreset+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
el('import').onclick=()=>transfer('');
el('apply').onclick=()=>{
  try{
    const obj=JSON.parse(el('transfer').value),src=obj.values??obj;
    if(!PARAMS.some(([key])=>Number.isFinite(src[key])))throw Error();
    loadPreset(presetNames.includes(obj.preset)?obj.preset:curPreset,src);
    el('transfer').hidden=el('apply').hidden=true;el('notice').textContent='已导入';
  }catch{el('notice').textContent='请粘贴包含有效参数的 JSON'}
};
function setDay(v){
  day=!!v;document.body.classList.toggle('day',day);el('themeToggle').textContent=day?'深色':'浅色';
  if(ready)hud.repaint();
}
function toggleDay(){setDay(!day);desk.day=day;storeValue(prefsKey,desk)}
el('themeToggle').onclick=toggleDay;
function setScale(v){
  const percent=clamp(Math.round(Number(v)||175),100,250);
  // Keep a usable stage on smaller screens and at non-native DPI.
  hudScale=Math.min(percent/100,Math.max(.70,innerWidth/1360),Math.max(.70,innerHeight/760));
  document.documentElement.style.setProperty('--cz',hudScale);
  el('zoom').value=percent;el('zoomRead').textContent=Math.round(hudScale*100)+'%';
}
el('zoom').oninput=e=>{desk.zoom=+e.target.value;setScale(desk.zoom)};
el('zoom').onchange=()=>storeValue(prefsKey,desk);
function full(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else document.documentElement.requestFullscreen?.().catch(()=>{});
}
el('stageWrap').ondblclick=e=>{if(!e.target.closest('button'))full()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden){toggleConsole(false);return}
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,select,textarea'))return;
  switch(e.key.toLowerCase()){
    case 'c':toggleConsole();break;
    case 't':toggleDay();break;
    case 'h':showUI=!showUI;document.body.classList.toggle('clean',!showUI);resizeSoon();break;
    case 's':persist();break;
    case 'p':if(!el('hf-demo').disabled)el('hf-demo').click();break;
    case 'f':full();break;
  }
});
restoreTuning();setScale(desk.zoom);setDay(day);syncPanel();
