const $=s=>document.getElementById(s);
let state,tab,delay,patternSelection=[0,0];
for(const id of ['dy','red','ks','bili','wx','tt','ig','yt','fb','x']){
  const [name,color]=SZappearance.platforms[id];
  const li=document.createElement('li'),logo=SZappearance.mark(id);
  logo.removeAttribute('role');logo.removeAttribute('aria-label');logo.setAttribute('aria-hidden','true');
  logo.style.setProperty('--mark',color);
  if(id==='ig'){
    const svg=tag=>document.createElementNS(logo.namespaceURI,tag);
    const gradient=svg('linearGradient');
    gradient.id='instagramInk';gradient.setAttribute('y1','100%');gradient.setAttribute('y2','0%');
    for(const [offset,ink] of [['0%','#ff9717'],['45%','#f32561'],['100%','#8732dc']]){
      const stop=svg('stop');stop.setAttribute('offset',offset);stop.setAttribute('stop-color',ink);gradient.append(stop);
    }
    logo.prepend(gradient);logo.querySelector('path').setAttribute('fill','url(#instagramInk)');
  }
  if(id==='wx'){
    const copy=logo.cloneNode(true);
    $('wxTab').prepend(copy);
  }
  li.title=name;li.append(logo,document.createTextNode(name));$('supported').append(li);
}
const reduceMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const fadeIn=(node,y=3,duration=180)=>{
  node.getAnimations().filter(a=>a.id==='enter').forEach(a=>a.cancel());
  return node.animate([{opacity:.25,transform:reduceMotion()?'none':'translateY('+y+'px)'},{opacity:1,transform:'none'}],
    {id:'enter',duration:reduceMotion()?150:duration,easing:'linear'});
};
fadeIn(document.body,-4,240);
// Snapshot the rendered frame before replacing an in-flight transition.
const transitions=new WeakMap();
function showPanel(next,direction){
  const box=next.parentElement,old=box.querySelector(':scope > :not([hidden]):not([inert])');
  if(!old||old===next)return;
  const reduced=reduceMotion(),time=reduced?150:320;
  const frame=node=>{
    const css=getComputedStyle(node);
    return {opacity:css.opacity,transform:reduced?'none':css.transform};
  };
  const height=box.getBoundingClientRect().height,out=frame(old);
  const move=x=>reduced?'none':'translateX('+x+')';
  const start=next.hidden?{opacity:0,transform:move(12*direction+'px')}:frame(next);
  transitions.get(box)?.();
  old.inert=true;
  old.classList.add('leaving');
  next.hidden=false;next.inert=false;
  box.classList.add('changing');
  const exit={opacity:0,transform:move(-12*direction+'px')};
  const animations=[];
  const animate=(el,frames,duration,delay=0)=>{
    const a=el.animate(frames,{duration,delay,easing:'linear',fill:'both'});
    animations.push(a);
    return a;
  };
  animate(old,[out,exit],reduced?time:160);
  animate(next,[start,{opacity:1,transform:'none'}],reduced?time:280,!reduced&&start.opacity===0?40:0);
  const fit=()=>animate(box,[{height:box.getBoundingClientRect().height+'px'},{height:next.offsetHeight+'px'}],time);
  box.style.height=height+'px';
  let sizing=reduced?null:fit();
  let target=next.offsetHeight;
  const resize=new ResizeObserver(()=>{
    if(reduced||target===next.offsetHeight||transitions.get(box)!==finish)return;
    target=next.offsetHeight;
    const previous=sizing;
    sizing=fit();previous.onfinish=null;previous.cancel();
    sizing.onfinish=finish;
  });
  if(reduced)box.style.height='';
  else resize.observe(next);
  function finish(){
    if(transitions.get(box)!==finish)return;
    transitions.delete(box);resize.disconnect();
    old.hidden=true;old.inert=false;old.classList.remove('leaving');
    box.classList.remove('changing');box.style.height='';
    animations.forEach(a=>{a.onfinish=null;a.cancel()});
  }
  transitions.set(box,finish);
  (sizing||animations[1]).onfinish=finish;
}
const keys=['dlTab','wxTab','appTab'];
let current=0;
function switchTo(n){
  if(n===current)return;
  const next=$(keys[n]);
  showPanel($(next.getAttribute('aria-controls')),Math.sign(n-current));
  current=n;
  $('tabs').dataset.current=String(n);
  for(const [i,key] of keys.entries()){
    $(key).setAttribute('aria-selected',String(i===n));
    $(key).tabIndex=i===n?0:-1;
  }
  document.dispatchEvent(new CustomEvent('tab-switch',{detail:next.id}));
}
for(const [i,k] of keys.entries()){
  $(k).onclick=e=>{
    switchTo(i);
    if(k==='wxTab'&&e.detail)$('link').focus({preventScroll:true});
  };
  $(k).onkeydown=e=>{
    const j={ArrowLeft:(i+keys.length-1)%keys.length,ArrowRight:(i+1)%keys.length,Home:0,End:keys.length-1}[e.key];
    if(Number.isInteger(j)){e.preventDefault();switchTo(j);$(keys[j]).focus({preventScroll:true});}
  };
}
// Keep pointer dragging independent of native click and keyboard activation.
function draggable(control,commit){
  let start,ignoreClick=false;
  control.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||control.disabled)return;
    ignoreClick=false;
    start={id:e.pointerId,x:e.clientX};
  });
  control.addEventListener('pointermove',e=>{
    if(start?.id===e.pointerId&&Math.abs(e.clientX-start.x)>5)control.setPointerCapture(e.pointerId);
  });
  control.addEventListener('pointercancel',()=>start=null);
  control.addEventListener('lostpointercapture',()=>start=null);
  control.addEventListener('pointerup',e=>{
    if(start?.id!==e.pointerId)return;
    const dx=e.clientX-start.x;start=null;
    if(Math.abs(dx)<6)return;
    ignoreClick=true;
    commit(e.clientX,dx);
  });
  control.addEventListener('click',e=>{
    if(ignoreClick&&e.detail){
      e.preventDefault();e.stopImmediatePropagation();
    }
    ignoreClick=false;
  },true);
}
draggable($('tabs'),x=>{
  const r=$('tabs').getBoundingClientRect();
  switchTo(Math.max(0,Math.min(keys.length-1,Math.floor((x-r.left)*keys.length/r.width))));
  $(keys[current]).focus({preventScroll:true});
});
for(const id of ['enabled','floating']){
  const toggle=$(id);
  draggable(toggle,(_,dx)=>{
    if(toggle.checked===(dx>0))return;
    toggle.checked=dx>0;
    toggle.dispatchEvent(new Event('change',{bubbles:true}));
  });
}

const info=(message,error=false)=>{
  clearTimeout(delay);$('status').textContent=message;
  $('status').classList.toggle('error',error);
  const status=$('status');
  status.getAnimations().forEach(a=>a.cancel());
  fadeIn(status,3,220);
  if(!error)delay=setTimeout(()=>{
    const end=status.animate([{opacity:1},{opacity:0}],{duration:150,easing:'linear'});
    end.onfinish=()=>{status.textContent=''};
  },1500);
};
const save=async opts=>{
  try{await chrome.storage.local.set(opts);info('已保存');}
  catch{info('保存失败',true);}
};
const example=()=>{
  const stem=SZprefs.filename({pattern:$('pattern').value.trim()||'{标题}'},{title:'夏日散步',platform:state?.site||'抖音',author:'小林',id:'12345'});
  $('example').textContent='示例　'+stem+($('format').value==='m4a'?'.m4a':'.mp4');
};
const fitFolder=()=>{
  const dir=$('dir'),ctx=document.createElement('canvas').getContext('2d');
  ctx.font=getComputedStyle(dir).font;
  dir.style.setProperty('--folder-width',Math.ceil(ctx.measureText(dir.value||dir.placeholder).width+3)+'px');
};
document.addEventListener('prefs-ready',fitFolder);
async function load(){
  $('version').textContent=chrome.runtime.getManifest().version;
  const prefs=await SZprefs.read();
  for(const k of ['mode','quality','format','pattern'])$(k).value=prefs[k];
  $('dir').value=prefs.folder;
  patternSelection=[prefs.pattern.length,prefs.pattern.length];
  $('floating').checked=!!(await chrome.storage.local.get('floating')).floating;
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const valid=/^https?:\/\//.test(tab?.url||'');
  if(valid)state=await chrome.tabs.sendMessage(tab.id,{type:'sz-inspect'},{frameId:0}).catch(()=>null);
  $('site').textContent=state?.site||(valid?new URL(tab.url).hostname+' · 仅本页':'请在网页中打开此设置');
  $('enabled').disabled=!valid;
  $('enabled').hidden=!valid;
  if(!valid){
    $('siteLabel').textContent='本站下载按钮';
    $('site').textContent='请在支持的网页中设置';
  }
  $('enabled').checked=!!state?.enabled;
  example();
  document.dispatchEvent(new Event('prefs-ready'));
}
$('folder').onclick=()=>{$('folder').classList.remove('new');chrome.downloads.showDefaultFolder()};
$('location').onclick=()=>chrome.tabs.create({url:(/Edg\//.test(navigator.userAgent)?'edge':'chrome')+'://settings/downloads'});
$('enabled').onchange=async()=>{
  if(!state){
    try{
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:chrome.runtime.getManifest().content_scripts[0].js});
      state=await chrome.tabs.sendMessage(tab.id,{type:'sz-inspect'},{frameId:0});
    }catch{$('enabled').checked=false;info('本页不支持',true);return;}
  }
  if(state)await save({[state.key]:!$('enabled').checked});
};
$('floating').onchange=()=>save({floating:$('floating').checked});
$('mode').onchange=()=>save({mode:$('mode').value});
$('quality').onchange=()=>save({quality:Number($('quality').value)});
$('format').onchange=()=>{example();save({format:$('format').value});};
$('dir').oninput=()=>{
  fitFolder();
  const v=SZprefs.folder($('dir').value);
  $('dir').parentElement.classList.toggle('invalid',v===null);
  const alert=$('dirError');
  if(v===null&&alert.hidden&&!reduceMotion())$('dir').closest('.row').animate([0,-4,4,-4,4,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:260,easing:'linear'});
  alert.hidden=v!==null;$('dir').setAttribute('aria-invalid',String(v===null));
  if(v!==null)save({folder:v});
};
$('dir').onblur=async()=>{
  if(SZprefs.folder($('dir').value)===null){$('dir').value=(await SZprefs.read()).folder;$('dir').parentElement.classList.remove('invalid');$('dirError').hidden=true;$('dir').removeAttribute('aria-invalid');fitFolder();info('已还原目录');}
};
const title=$('pattern');
function selection(){patternSelection=[title.selectionStart,title.selectionEnd];}
title.onkeyup=title.onmouseup=title.onblur=selection;
title.oninput=()=>{selection();example();save({pattern:title.value.trim()||'{标题}'});};
$('resetName').onclick=()=>{title.value='{标题}';title.oninput()};
$('tokens').onchange=e=>{
  const value=e.target.value;if(!value)return;
  const [a,b]=patternSelection;
  title.setRangeText((a&&!/\s$/.test(title.value.slice(0,a))?' ':'')+'{'+value+'}',a,b,'end');
  e.target.value='';title.focus();title.oninput();
};
const accounts=['bili','yuanbao'];
function paintAccount(key,user,cached=false){
  const el=$(key),online=user?.state==='in',avatar=el.querySelector('.avatar');
  el.classList.toggle('online',online);
  el.querySelector('small').textContent=online||cached?(cached?'上次登录':'已登录')+(user.display?' · '+user.display:''):user?'未登录':'未检测';
  fadeIn(el.querySelector('small'),0,220);
  el.querySelector('em').textContent=online||cached?'查看':user?'去登录':'打开官网';
  const tag=el.querySelector('b');tag.hidden=!user?.vip;tag.textContent=user?.vip?'大会员':'';
  avatar.querySelector('img')?.remove();
  if(online&&user.image){
    const img=new Image();img.referrerPolicy='no-referrer';img.alt='';img.onerror=()=>img.remove();img.src=user.image;
    avatar.append(img);
  }
}
let rerun=false;
async function refresh(){
  const icon=$('refresh');
  if(icon.disabled){rerun=true;return}
  icon.disabled=true;const started=performance.now();
  try{
    const entries=await chrome.storage.session.get(null);
    const flags=await Promise.all(accounts.map(async key=>{

      const ids=Object.keys(entries).filter(k=>k.startsWith('site-')&&entries[k]===key).map(k=>Number(k.slice(5)));
      const host=key==='bili'?'www.bilibili.com':'yuanbao.tencent.com';
      if(tab?.url?.startsWith('https://'+host+'/')&&!ids.includes(tab.id)){
        await chrome.scripting.executeScript({target:{tabId:tab.id},files:['wx.js','account.js']}).catch(()=>{});
        ids.push(tab.id);
      }
      const answers=await Promise.all(ids.slice(-10).reverse().map(id=>chrome.tabs.sendMessage(id,{type:'sz-show-account',site:key},{frameId:0}).catch(()=>null)));
      const user=answers.find(r=>r&&['in','out'].includes(r.state));
      const saved='account-'+key;
      const cache=!user&&!chrome.extension.inIncognitoContext&&(await chrome.storage.local.get(saved))[saved];
      paintAccount(key,user||cache||null,!!cache);
      return !!cache;
    }));
    $('accountHint').textContent=flags.some(Boolean)?'已记住上次登录的账号。打开官网即可确认当前状态。':'登录后自动记住账号。登录有效期由官网决定。';
  }finally{setTimeout(()=>{icon.disabled=false;if(rerun){rerun=false;refresh()}},600-(performance.now()-started)%600);}
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if($('appTab').getAttribute('aria-selected')==='true'&&((area==='local'&&accounts.some(key=>'account-'+key in changes))||
    (area==='session'&&Object.keys(changes).some(k=>k.startsWith('site-')))))refresh();
});
$('refresh').onclick=refresh;
document.addEventListener('tab-switch',e=>{if(e.detail==='appTab')refresh()});
load();
