(()=>{
  if(globalThis.SZaccount||location.hostname!=='www.bilibili.com')return;
  globalThis.SZaccount=true;
  const first=(scope,list)=>[...scope.querySelectorAll(list)].find(n=>n.offsetWidth&&n.offsetHeight&&getComputedStyle(n).visibility!=='hidden');
  const name=t=>typeof t==='string'&&!/^(登录|立即登录|个人中心|头像|用户头像|个人头像|未登录|会员|更多|设置|用户中心|我的)$/.test(t.trim())?t.trim().replace(/\s+/g,' ').slice(0,55):'';
  const logout='.header-avatar-unlogin-wrap,.header-avatar-unlogin-entry';
  const accountZone='.bili-header .header-avatar-wrap,.header-avatar-wrap,.mini-header__user,.bili-header .header-avatar,.bili-header__bar .header-avatar-entry';
  const areas=accountZone+','+logout;
  function inspect(){
    if(first(document,logout))return {state:'out'};
    const zone=first(document,accountZone);
    if(!zone)return {state:'unknown'};
    const pic=zone.querySelector('img.bili-avatar-img,img[class*="avatar"],.bili-avatar img,[class*="avatar"] img,img');
    let image=pic?.currentSrc||pic?.src||'';
    if(!image){
      const e=zone.querySelector('[class*="avatar"]')||zone;
      image=getComputedStyle(e).backgroundImage.match(/^url\(["']?([^"')]+)["']?\)$/)?.[1]||'';
    }
    if(!/^https:\/\/(?:(?:[\w-]+\.)*(?:hdslb\.com|bilibili\.com))\//i.test(image)||/default[-_]?avatar|no_face|unlogin|noface/i.test(image))image='';
    const label=zone.querySelector('.nickname-item,.header-avatar-name,.nickname,[class*="nickname"],[class*="user-name"],[class*="__name"],[class*="userName"]');
    const display=name(label?.textContent)||name(pic?.alt)||name(pic?.title)||name(zone.getAttribute('title'))||name(zone.getAttribute('aria-label'));
    const user=zone.querySelector('a[href*="space.bilibili.com/"]')?.href?.match(/space\.bilibili\.com\/(\d+)/)?.[1];
    const vip=!!zone.querySelector('.vip-type:not(.disabled),.bili-avatar-icon.vip,.big-vip,.vip-text');
    if(!display&&!user&&!image)return {state:'unknown'};
    return {state:'in',display:display||(user?'UID '+user:''),vip,image};
  }
  let previous='',timer;
  function sync(force=false){
    if(!chrome.runtime?.id){observer.disconnect();return}
    const account=inspect(),key=JSON.stringify(account);
    if(force||key!==previous){previous=key;chrome.runtime.sendMessage({type:'sz-site-ready',account}).catch(()=>{previous=''})}
    return account;
  }
  function flush(){clearTimeout(timer);timer=0;sync()}
  function schedule(records){
    if(records.some(r=>(r.target.nodeType===1?r.target:r.target.parentElement)?.closest(areas)||
      [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(areas)||n.querySelector(areas)))))return flush();
    if(!timer&&!document.hidden)timer=setTimeout(flush,350);
  }
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['src','alt','class','style','hidden','title','aria-label','aria-hidden']});
  window.addEventListener('pageshow',()=>sync(true));
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>document.hidden?flush():sync(true));
  chrome.runtime.onMessage.addListener((q,s,reply)=>{
    if(s.id===chrome.runtime.id&&q?.type==='sz-show-account'&&q.site==='bili')reply(sync());
  });
  sync(true);
})();
