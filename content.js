(() => {
  if(globalThis.SZcontroller){globalThis.SZcontroller();return;}
  const site=SZsite, media=SZmedia, ui=SZui;
  const items=new Map(), results=new Map();
  let enabled=true,overlay=false,raf=0,timer=0,periodic,disposed=false;
  const life=new AbortController();
  const key='hide:'+location.hostname;
  const observe={signal:life.signal,capture:true,passive:true};
  function errorText(err){return err?.display?err.message:'操作失败，请刷新页面后重试';}
  function cancel(item){
    item.abort?.abort();
    ui.hide();
  }
  function receipt(item,msg){
    if(!enabled||item.token!==msg.token||item.abort)return;
    clearTimeout(item.reset);item.token=null;
    if(![...items.values()].some(it=>it.abort))ui.notify(msg.result);
    if(msg.complete){
      item.btn.paint('done');
      item.reset=setTimeout(()=>{if(!item.abort)item.btn.paint('idle')},1500);
    }else item.btn.paint('idle');
  }
  async function run(item,invert=false,live=false){
    const v=item.v;
    const anchorRect=item.btn.host.getBoundingClientRect();
    if(!enabled)return;
    if(item.abort){cancel(item);return;}
    const selected=!live&&item.card?item.snapshot:null;
    if(!v?.isConnected&&!selected)return;
    if(!selected&&v.localName==='video'&&!site.usable(v)) return ui.notify('请先让这一条视频开始播放');
    item.keep=!!item.card||site.isPreview(v)||v.localName!=='video';
    const token=crypto.randomUUID(), c=new AbortController();
    item.abort=c;item.token=token;
    clearTimeout(item.reset);
    // Most pages can open the picker in a frame. Do not flash a cancel
    // glyph or a progress toast for that short metadata lookup.
    let progress='正在解析当前作品',updateMsg,showing=false;
    const showProgress=()=>{
      if(c.signal.aborted||item.abort!==c)return;
      showing=true;
      item.btn.paint('busy',progress);
      updateMsg=ui.notify(progress,'取消',()=>cancel(item),0);
    };
    item.btn.paint('preparing');
    const pending=setTimeout(showProgress,180);
    const update=s=>{
      progress=s;
      if(showing){updateMsg?.(s);item.btn.paint('busy',s)}
    };
    let ok=false,dismissed=false;
    try{
      const choose=async meta=>{
        clearTimeout(pending);showing=false;
        ui.hide();item.btn.paint('choosing');
        const choice=await SZpicker.choose({...meta,anchorRect},item.btn.host,c.signal);
        if(!choice){dismissed=true;c.abort();c.signal.throwIfAborted();}
        progress='正在准备文件';showProgress();
        return choice;
      };
      const result=await media.download(item.root?v:SZalbum.activeVideo(v)||v,token,c.signal,update,{choose,invert,selected});
      c.signal.throwIfAborted();
      ok=true;
      ui.notify(result);
    }catch(err){
      if(c.signal.aborted){if(enabled&&!dismissed) ui.notify('已取消下载');}
      else if(site.id==='dy'&&/^\d{8,24}$/.test(err.detailId))
        ui.notify(errorText(err),'打开作品',()=>window.open('https://www.douyin.com/video/'+err.detailId,'_blank','noopener,noreferrer'),9000);
      else ui.notify(errorText(err),null,null,5800);
    } finally{
      clearTimeout(pending);
      item.abort=null;
      if(ok){
        item.btn.paint('submitted');
        item.reset=setTimeout(()=>{if(!item.abort&&item.token===token)item.btn.paint('idle')},1800);
      }else{item.token=null;item.btn.paint('idle')}
      if(results.has(token)){receipt(item,results.get(token));results.delete(token);}
      schedule();
    }
  }
  function rect(v){
    if((v.localName==='video'&&!site.usable(v)) || (document.fullscreenElement && !document.fullscreenElement.contains(v))) return null;
    const r=v.getBoundingClientRect();
    if(r.width<128 || r.height<80 || r.bottom<40 || r.top>innerHeight-40 || r.right<50 || r.left>innerWidth-50) return null;
    if(!v.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})){
      // TikTok paints some recommendations on a separate surface. Only the
      // loaded video itself is transparent. Reject hidden/offscreen slides.
      const player=site.id==='tt'&&v.localName==='video'&&v.readyState>=2&&v.videoWidth&&
        v.closest('.tiktok-web-player,.xgplayer-container');
      if(!player||getComputedStyle(v).opacity!=='0'||!v.checkVisibility({checkVisibilityCSS:true})||
         !v.parentElement.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||
         Math.min(innerHeight,r.bottom)-Math.max(0,r.top)<Math.min(120,r.height*.55))return null;
    }
    const modal=document.querySelector('dialog[open]:modal,[role="dialog"][aria-modal="true"]');
    if(modal && modal.getBoundingClientRect().width>100 && modal.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && !modal.contains(v)) return null;
    return r;
  }
  // Resolve the selected media at click time. Never keep the previous note's player
  // as the download target when a framework replaces or hides it.
  function currentRedMedia(root){
    if(!root.isConnected)return null;
    const container=root.getBoundingClientRect();
    let selected=null,area=0;
    for(const n of root.querySelectorAll('video,.swiper-slide img,.note-slider-img,.media-container img,.img-container img')){
      if(n.closest(site.redRoot)!==root||n.closest('.comment-item,.comments-container,.note-item,.avatar,.swiper-slide-duplicate:not(.swiper-slide-active),[aria-hidden=true]'))continue;
      const slide=n.closest('.swiper-slide');
      if(slide&&!slide.matches('.swiper-slide-active')&&slide.parentElement?.querySelector('.swiper-slide-active'))continue;
      const r=rect(n);
      if(!r)continue;
      const w=Math.min(container.right,r.right,innerWidth)-Math.max(container.left,r.left,0);
      const h=Math.min(container.bottom,r.bottom,innerHeight)-Math.max(container.top,r.top,0);
      if(w<100||h<70)continue;
      const score=w*h*(n.localName==='video'?2:1);
      if(score>area){area=score;selected=n}
    }
    return selected;
  }
  function useRedDetail(item,invert){
    if(!enabled||disposed||!item.root.isConnected)return;
    if(item.abort)return cancel(item);
    const selected=currentRedMedia(item.root);
    if(!selected)return ui.notify('笔记内容正在加载，请稍后点击下载');
    item.v=selected;
    return run(item,invert);
  }
  let point;
  function overCard(root){
    if(!point)return root.matches(':hover');
    const target=document.elementFromPoint(point.x,point.y);
    return !!target&&root.contains(target);
  }
  const cardSelector='[data-e2e="search-result-card"],[data-aweme-id],[data-e2e="search-card"],[data-e2e="explore-item"],[data-e2e="user-post-item"],article,li';
  function cardKey(root){
    const card=root.closest(cardSelector)||root;
    const link=root.closest('a[href]')||card.querySelector('a[href*="/video/"],a[href*="/note/"]');
    return [card.dataset.awemeId,link?.pathname||location.pathname].join('|');
  }
  // Douyin recycles the player independently of its search result. Only a
  // loaded player with a matching source can arm a new download button.
  function readyPreview(v){
    if(!v.isConnected||v.error||v.readyState<1||!v.videoWidth||!v.videoHeight||media.locked(v))return null;
    if(!v.srcObject){
      const snapshot=media.preview(v);
      return snapshot?{snapshot}:null;
    }
    // A mirrored stream is usable only with the matching on-demand file.
    const rows=SZsources.resolve(v);
    if(!rows.length||!rows.duration||!rows.workId||rows.protected||rows.mismatch)return null;
    const data=SZalbum.inspect(v);
    return !data.protected&&(!data.workId||data.workId===rows.workId)?{snapshot:null}:null;
  }
  function retainedPreview(item){
    if(!item.snapshot||!item.key||item.key==='|'+location.pathname||media.locked(item.v))return false;
    if(item.v.isConnected||item.root.querySelector('video'))return false;
    return !item.src||!media.raw(item.v)||item.src===media.raw(item.v);
  }
  function useCard(item,invert){
    if(!item.root.isConnected||disposed||!enabled)return;
    if(item.abort)return cancel(item);
    if(item.key!==cardKey(item.root))return ui.notify('作品已切换，请重新点击下载');
    const v=item.v;
    const attached=v.isConnected&&item.root.contains(v)&&site.usable(v);
    if(site.id==='dy'){
      if(attached&&item.src===media.raw(v)){
        const ready=readyPreview(v);
        if(ready){
          item.snapshot=ready.snapshot;
          return run(item,invert,!item.snapshot);
        }
      }else if(retainedPreview(item))return run(item,invert);
      remove(item);schedule(30);
      return;
    }
    if(attached){
      if(item.src!==media.raw(v))return ui.notify('正在切换预览，请稍后点击下载');
      item.snapshot=media.preview(v);
      return run(item,invert,!item.snapshot);
    }
    if(!item.snapshot)return ui.notify('请先将鼠标移到视频上加载预览');
    return run(item,invert);
  }
  function remove(item){
    item.btn.host.remove();
    clearTimeout(item.reset);
    items.delete(item.root||item.v);
  }
  function layout(){
    raf=0;
    if(!enabled || disposed) return;
    for(const item of items.values()){
      if(item.root){
        if(!item.root.isConnected){if(!item.keep)item.abort?.abort();remove(item)}
        else if(item.card)item.btn.pin(item.slot);
        continue;
      }
      if(!item.v.isConnected){if(!item.keep)item.abort?.abort();remove(item);continue;}
      const r=rect(item.v);
      if(!r){item.btn.host.remove();continue;}
      if(!item.slot && item.btn.host.isConnected) item.btn.position(r);
    }
  }
  function moved(){
    if(!raf && items.size) raf=requestAnimationFrame(layout);
    schedule(150);
  }
  function scan(){
    clearTimeout(timer);timer=0;
    if(disposed || !document.body) return;
    if(!chrome.runtime?.id) return dispose();
    if(!enabled) return;
    const photos=SZalbum.targets();
    const photoCards=new Set(site.id==='dy'?photos.map(v=>v.closest(cardSelector)).filter(Boolean):[]);
    const anchors=new Set(photos.filter(el=>el.localName!=='img').map(el=>el.closest('.note-item,[data-note-id]')).filter(Boolean));
    const videos=Array.from(document.querySelectorAll('video')).filter(v=>!anchors.size||!anchors.has(v.closest('.note-item,[data-note-id]')));
    // Some feeds leave a second mirrored stream over their real file player.
    if(site.id==='dy'||site.id==='tt'){
      const files=videos.filter(v=>!v.srcObject&&v.readyState&&rect(v));
      for(let i=videos.length-1;i>=0;i--){
        const mirror=videos[i];
        if(!mirror.srcObject)continue;
        const box=mirror.getBoundingClientRect();
        if(files.some(v=>{
          const r=v.getBoundingClientRect();
          const area=Math.max(0,Math.min(r.right,box.right)-Math.max(r.left,box.left))*Math.max(0,Math.min(r.bottom,box.bottom)-Math.max(r.top,box.top));
          return area>.75*box.width*box.height;
        }))videos.splice(i,1);
      }
    }
    videos.push(...photos);
    const seen=new Set(),bars=new Set();
    const details=new Set();
    if(site.id==='red'&&!overlay&&!document.fullscreenElement){
      for(const root of document.querySelectorAll(site.redRoot)){
        if(!root.getClientRects().length||!root.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
        const slot=site.redSlot(root);
        if(!slot||bars.has(slot.bar))continue;
        const r=slot.sample.getBoundingClientRect();
        if(r.bottom<=0||r.right<=0||r.left>=innerWidth||r.top>=innerHeight)continue;
        const {bar,child}=slot;
        details.add(root);bars.add(bar);seen.add(root);
        let item=items.get(root);
        if(!item){
          if(!root.querySelector('video,.swiper-slide img,.note-slider-img,.media-container img,.img-container img'))continue;
          item={root,v:null,btn:ui.createButton(invert=>useRedDetail(item,invert))};
          items.set(root,item);
        }
        const {btn}=item;
        for(const n of bar.querySelectorAll(':scope > [data-suizhen=red]'))if(n!==btn.host)n.remove();
        const stamp=JSON.stringify(site.theme(slot));
        if(!item.abort){
          const media=currentRedMedia(root);
          if(media&&media.localName!=='video')btn.host.dataset.album='1';else delete btn.host.dataset.album;
          if(media!==item.v){clearTimeout(item.reset);item.token=null;item.v=media;if(item.stamp)btn.paint('idle')}
        }
        item.slot=slot;
        if(btn.host.parentElement!==bar||btn.host.previousElementSibling!==child||item.stamp!==stamp){
          btn.mount(slot);item.stamp=stamp;
        }
        btn.align(slot);
      }
    }
    for(const v of videos){
      if(details.size&&details.has(v.closest(site.redRoot)))continue;
      const r=rect(v);
      if(!r || document.fullscreenElement===v) continue;
      seen.add(v);
      const dySearch=site.id==='dy'&&site.isPreview(v);
      if(dySearch&&v.localName==='img'&&(!v.complete||!v.naturalWidth||!v.naturalHeight))continue;
      const card=(!overlay||site.id==='dy')&&site.previewSlot(v);
      if(dySearch&&v.localName==='video'&&!card)continue;
      if(card){
        const root=card.bar;
        if(seen.has(root))continue;
        const old=items.get(root);
        const ready=dySearch&&!old?.abort?readyPreview(v):null;
        if(dySearch&&!old?.abort&&!ready)continue;
        const previous=items.get(v);
        if(previous&&!previous.abort)remove(previous);
        seen.add(root);bars.add(root);
        let it=items.get(root);
        if(!it){
          it={root,card:true,btn:ui.createButton(invert=>useCard(it,invert))};
          items.set(root,it);
        }
        if(!it.abort){
          const key=cardKey(root),src=media.raw(v);
          if(it.key!==key||it.v!==v||it.src!==src){
            clearTimeout(it.reset);it.token=null;it.v=v;it.key=key;it.src=src;it.snapshot=null;it.btn.paint('idle');
          }
          // Re-inserting the host during a pointer press loses the click.
          // Keep the initial offset while this preview zooms or is replaced.
          if(ready)it.snapshot=ready.snapshot;
          if(site.id!=='dy'||!it.slot||!overCard(root)||it.slot.sample!==v)it.slot=card;
          const pos=it.slot.x+','+it.slot.y;
          if(it.btn.host.parentElement!==root||it.pos!==pos&&site.id!=='dy'){
            it.btn.mount(it.slot);it.pos=pos;
          }
          it.btn.pin(it.slot);
          // Read metadata only while the pointer is on this one preview.
          if(!dySearch&&overCard(root)&&!it.snapshot)it.snapshot=media.preview(v);
        }
        continue;
      }
      let item=items.get(v);
      if(!item){
        item={v,btn:ui.createButton(invert=>run(item,invert)),slot:null,src:media.raw(v)};
        if(v.localName!=='video')item.btn.host.dataset.album='1';
        items.set(v,item);
      }
      const {btn}=item;
      if(item.src!==media.raw(v)){
        item.src=media.raw(v);
        if(!item.abort){item.token=null;clearTimeout(item.reset);btn.paint('idle');}
        item.rejected=null;
      }
      let slot=overlay?null:site.findSlot(v);
      if(slot && (bars.has(slot.bar) || slot.bar===item.rejected)) slot=null;
      if(slot) bars.add(slot.bar);
      const parent=slot?.bar || document.fullscreenElement || document.body;
      const stamp=slot?JSON.stringify(site.theme(slot)):'float';
      const movedAfter=slot&&site.id==='ig'&&slot.kind==='row'&&btn.host.nextElementSibling;
      if(btn.host.parentElement!==parent || item.stamp!==stamp || item.slot?.sample!==slot?.sample || movedAfter){
        btn.mount(slot);
        item.stamp=stamp;
        if(slot)requestAnimationFrame(()=>{if(item.slot===slot)btn.align(slot)});

      }
      if(slot){
        if(dySearch&&slot.kind==='preview')btn.pin(slot);
        btn.align(slot);
        const b=btn.host.getBoundingClientRect(), a=slot.bar.getBoundingClientRect();
        const wrappedX=site.id==='x'&&slot.kind==='row'&&(
          slot.bar.scrollWidth>slot.bar.clientWidth+1||b.top>=slot.sample.getBoundingClientRect().bottom||
          b.bottom<=slot.sample.getBoundingClientRect().top||b.left<0||b.right>innerWidth);
        const squeezed=site.id==='ig'&&slot.kind==='row'&&(
          b.right>innerWidth||b.left<0||slot.bar.scrollWidth>slot.bar.clientWidth+2||
          [...slot.bar.children].some(n=>{
            if(n===btn.host)return false;
            const box=n.getBoundingClientRect();
            return box.width>0&&box.height>0&&(box.right>b.left+1&&box.left<b.right-1||
              (box.width<90&&box.height<60&&n.scrollHeight>42&&/\d/.test(n.textContent)));
          }));
        const clipped=site.id==='tt'&&(b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight||
          !btn.host.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||
          document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)!==btn.host);
        if(wrappedX||squeezed||clipped||!b.width || !b.height || b.left<a.left-8 || b.right>a.right+8 || b.bottom>a.bottom+14 || b.top<a.top-14 ||
          (slot.kind==='rail' && b.bottom>innerHeight && r.bottom<innerHeight+10)){
          item.rejected=slot.bar;slot=null;item.stamp='float';btn.mount(null);
        }
      }
      item.slot=slot;
      if(!slot) btn.position(r);
    }
    for(const item of items.values()){
      if(seen.has(item.root||item.v)) continue;
      if(item.card&&(!overlay||site.id==='dy')&&item.root.isConnected&&item.key===cardKey(item.root)&&
         (site.id!=='dy'||item.abort||(!photoCards.has(item.root.closest(cardSelector))&&retainedPreview(item)))&&
         !document.fullscreenElement&&(overCard(item.root)||item.btn.host.matches(':focus-within'))&&item.root.getClientRects().length&&
         !new URLSearchParams(location.search).has('modal_id')&&!document.querySelector('[role="dialog"][aria-modal="true"]')){
        if(item.btn.host.parentElement!==item.root)item.btn.mount(item.slot);
        item.btn.pin(item.slot);
        continue;
      }
      if(!(item.root||item.v)?.isConnected&&!item.keep) item.abort?.abort();
      if(!item.abort) remove(item);
      else item.btn.host.remove();
    }
  }
  function schedule(ms=80){
    if(enabled && !disposed && !timer) timer=setTimeout(scan,ms);
  }
  function setPrefs(off,floating){
    enabled=!off;overlay=!!floating;
    globalThis.SZtracks?.enable(enabled);
    if(!enabled){
      for(const item of items.values()){item.abort?.abort();remove(item);}
      ui.hide();
    } else scan();
  }
  const changes=new MutationObserver(records=>{
    if(site.id==='red'&&enabled&&!disposed&&records.some(r=>r.target.closest?.(site.redRoot)&&(
      [...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-suizhen=red],.share-wrapper,.interact-container')||n.querySelector('[data-suizhen=red]')))||
      [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('.interact-container,.share-wrapper')||n.querySelector('.share-wrapper')))
    ))){
      if([...items.values()].some(item=>item.root&&item.root.isConnected&&!item.btn.host.isConnected)){
        clearTimeout(timer);timer=0;schedule(0);return;
      }
    }
    if(records.some(r=>r.type==='attributes' || [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.hasAttribute('data-suizhen'))))schedule(135);
  });
  function dispose(){
    disposed=true;life.abort();changes.disconnect();
    clearInterval(periodic);clearTimeout(timer);
    for(const item of items.values()){item.abort?.abort();remove(item);}
    ui.hide();
  }
  function onStorage(changed,area){
    if(area==='local' && (changed[key] || changed.floating)){
      setPrefs(changed[key]?changed[key].newValue:!enabled,changed.floating?changed.floating.newValue:overlay);
    }
  }
  chrome.storage.onChanged.addListener(onStorage);
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(sender.id!==chrome.runtime.id) return;
    if(msg.type==='sz-result'){
      const item=[...items.values()].find(it=>it.token===msg.token);
      if(item?.abort)results.set(msg.token,msg);
      else if(item)receipt(item,msg);
      return;
    }
    if(msg.type==='sz-inspect')reply({enabled,site:site.name,id:site.id,key,overlay});
  });
  globalThis.SZcontroller=scan;
  chrome.storage.local.get([key,'floating']).then(prefs=>{
    changes.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src','poster','hidden']});
    for(const type of ['loadedmetadata','loadeddata','play','playing','emptied','loadstart','fullscreenchange','visibilitychange','resize','pageshow'])
      window.addEventListener(type,()=>schedule(30),observe);
    if(site.id==='dy')window.addEventListener('load',e=>{
      if(e.target.localName==='img'&&site.isPreview(e.target))schedule(40);
    },observe);
    if(['dy','tt'].includes(site.id)){
      const track=e=>{point={x:e.clientX,y:e.clientY}};
      window.addEventListener('pointermove',track,observe);
      window.addEventListener('pointerover',e=>{
        track(e);
        for(const item of items.values()){
          if(!item.card||item.abort||!item.root.contains(e.target)||!item.root.contains(item.v))continue;
          if(site.id!=='dy'&&!item.snapshot&&item.key===cardKey(item.root)&&item.src===media.raw(item.v)&&site.usable(item.v)){
            item.snapshot=media.preview(item.v)||item.snapshot;
          }
        }
        schedule(50);
      },observe);
      window.addEventListener('pointerout',e=>{
        if(!e.relatedTarget)point=null;
        schedule(85);
      },observe);
    }
    window.addEventListener('scroll',moved,observe);
    window.addEventListener('resize',()=>{for(const item of items.values())item.rejected=null;},observe);
    periodic=setInterval(()=>{if(!document.hidden)schedule(10);},1800);
    setPrefs(prefs[key],prefs.floating);
  });
})();
