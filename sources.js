(() => {
  const {id}=SZsite;
  const cdn={
    bili:/(^|\.)(bilivideo\.(com|cn)|bilibili\.com|bilivideo\.net|hdslb\.com)$/i,
    dy:/(^|\.)(douyinvod|douyin|iesdouyin|douyinpic|bytecdn|bytedance|byteimg|bytedvod|zjcdn|douyinstatic|amemv|snssdk|bytegoofy)\.com$/i,
    ks:/(^|\.)(kuaishou|kwai|kwai-pro|kwai-procdn|kwai-video|gifshow|ksapisrv|yximgs|kwaicdn|ksyuncdn)\.(com|cn|net)$/i,
    tt:/(^|\.)(tiktok(v|cdn|cdn-us|cdn-eu)?|byteoversea|muscdn|ibytedtos|tiktokcdn-eu|tiktokcdn-us|ttwstatic|tiktokv-us)\.com$/i,
    red:/(^|\.)(xhscdn|xiaohongshu|rednote)\.com$/i,
    yt:/(^|\.)(googlevideo|youtube|youtube-nocookie)\.com$/i,
    wx:/(^|\.)(qq\.com|wechat\.com|qpic\.cn|weixin\.com)$/i,
    ig:/(^|\.)(cdninstagram\.com|instagram\.com|fbcdn\.net)$/i,
    fb:/(^|\.)(facebook\.com|fbcdn\.net)$/i,
    x:/(^|\.)(twimg|x|twitter)\.com$/i
  };
  function allowed(s){
    if(typeof s!=='string' || !s.trim())return '';
    try{
      const u=new URL(s,location.href);
      if(id==='red' && u.protocol==='http:' && /(^|\.)xhscdn\.com$/i.test(u.hostname))u.protocol='https:';
      if(u.protocol!=='https:' || u.username || u.password || u.href.length>12000)return '';
      if(u.origin!==location.origin && !cdn[id]?.test(u.hostname))return '';
      if(id==='bili' && /(^|\.)bilivideo\.(cn|com|net)$/i.test(u.hostname) && /\/\d+(?:_[\w-]+)?-\d+-\d+\.m4s$/i.test(u.pathname) && !/[?&]range=/i.test(u.search))return u.href;
      if(/\.(?:m4s|cmfv|ts|html?|json|js|css|zip|vtt|jpg|png|exe)$/i.test(u.pathname) ||
         /[?&](?:range|bytestart|byteend|startbyte|endbyte)=/i.test(u.search))return '';
      return u.href;
    }catch{return '';}
  }
  // Meta gives the selected player an inline DASH description, not a URL for the manifest.
  // Only resolve complete BaseURL tracks from that exact player. Leave byte-range query
  // strings untouched; they are intentionally excluded by allowed().
  function metaTracks(text){
    if(typeof text!=='string' || !text || text.length>300000 || /<!DOCTYPE/i.test(text))return [];
    const xml=new DOMParser().parseFromString(text,'application/xml');
    if(xml.documentElement.localName!=='MPD' || xml.querySelectorAll('Period').length!==1 ||
       xml.documentElement.getAttribute('type')==='dynamic' || xml.querySelector('SegmentTemplate,SegmentList'))return [];
    if(xml.getElementsByTagNameNS('*','ContentProtection').length) return null;
    const tracks=[...xml.querySelectorAll('Representation')].map(r=>{
      const attr=k=>r.getAttribute(k)||r.parentElement.getAttribute(k)||'';
      return {type:attr('mimeType'),url:allowed(r.querySelector('BaseURL')?.textContent?.trim()||''),
        height:Number(attr('height')),width:Number(attr('width')),rate:Number(attr('bandwidth'))};
    }).sort((a,b)=>b.width*b.height-a.width*a.height||b.rate-a.rate);
    const sounds=tracks.filter(t=>t.type==='audio/mp4');
    const sound=sounds.find(a=>a.url);
    if(!sound && sounds.length)return [];
    return tracks.filter(t=>t.type==='video/mp4' && t.url).slice(0,5).map(t=>({...t,audio:sound?.url}));
  }
  function resolve(v){
    const rows=[],seen=new Set();
    function add(item){
      const url=allowed(item?.url);
      const audio=item?.audio?allowed(item.audio):'';
      if(!item?.url || !url || (item.audio && !audio) || seen.has(url))return;
      seen.add(url);
      const backupAudio=Array.isArray(item.backupAudio)?item.backupAudio.slice(0,3).map(allowed).filter(Boolean):[];
      rows.push({url,audio,backupAudio,size:Math.max(Number(item.size)||0,0),width:+item.width||0,height:+item.height||0,
        associated:true});
    }
    if(id!=='web'){
      const handle=e=>{
        if(typeof e.detail!=='string' || e.detail.length>500000)return;
        try{
          const data=JSON.parse(e.detail);
          if(id==='red')rows.mismatch=data.mismatch;
          if(id==='dy'&&/^\d{8,24}$/.test(data.workId)){
            rows.workId=data.workId;
            if(typeof data.title==='string')rows.title=data.title.slice(0,550);
            if(data.durationHint>0&&Number.isFinite(data.durationHint))rows.duration=data.durationHint;
          }
          if(id==='yt'){
            rows.title=data.title;rows.author=data.author;rows.workId=data.workId;rows.restricted=data.restricted;
            rows.blocked=data.blocked;rows.mismatch=data.mismatch;
            if(data.durationHint>0)rows.duration=data.durationHint;
          }
          if(id==='ks' && data.workId && location.pathname.split('/')[2]===data.workId &&
              data.durationHint>0 && Number.isFinite(data.durationHint)){
            rows.duration=data.durationHint;
            rows.workId=data.workId;
          }
          if(id==='ig'||id==='fb'){
            const tracks=metaTracks(data.dash);
            if(!tracks){rows.protected=true;return;}
            for(const r of tracks)add(r);
          }
          if(Array.isArray(data.rows))for(const r of data.rows.slice(0,id==='dy'?48:24))add(r);
        }catch{}
      };
      v.addEventListener('suizhen:media',handle);
      try{v.dispatchEvent(new CustomEvent('suizhen:query-media'));}
      finally{v.removeEventListener('suizhen:media',handle);}
    }
    for(const node of [v,v.closest('.xgplayer,[data-e2e="player-container"],[data-video-url]')]){
      if(!node || (node!==v && node.querySelectorAll('video').length!==1))continue;
      for(const attr of ['data-video-url','data-play-url','data-src','data-hls-url','data-mpd-url']){
        const url=node.getAttribute(attr);
        if(url && !url.startsWith('blob:'))add({url});
      }
    }
    return rows;
  }
  // The page's resource list may also include other posts. Never select the last URL blindly.
  const recent=new Map();
  function remember(entry){
    if(!cdn[id] || !['video','fetch','xmlhttprequest','other'].includes(entry.initiatorType))return;
    if(!entry.name.startsWith('https:'))return;
    const url=allowed(entry.name);
    if(!url)return;
    const u=new URL(url);
    const type=entry.contentType||'';
    if(/^audio\//i.test(type)|| /audio|\/music\//i.test(u.searchParams.get('mime_type')||u.pathname))return;
    const isList=/\.(m3u8|mpd)$/i.test(u.pathname);
    if(!isList && !(/^video\/(mp4|webm)/i.test(type)||/\.(mp4|webm|mov)$/i.test(u.pathname)||/^(video_mp4|video\/mp4)$/i.test(u.searchParams.get('mime_type'))))return;
    if(!isList && ['yt','ig','fb','x'].includes(id))return; // commonly individual tracks or short fragments
    recent.delete(url);
    recent.set(url,{url,isList});
    if(recent.size>48) recent.delete(recent.keys().next().value);
  }
  if(cdn[id]){
    const observer=new PerformanceObserver(list=>list.getEntries().forEach(remember));
    observer.observe({type:'resource',buffered:true});
  }
  const compatible=(v,w,h,duration,strict=false,extra=0)=>{
    if(!w || !h || !Number.isFinite(duration) || duration<=0)return false;
    const tolerance=strict?.22:Math.min(1.5,Math.max(.48,v.duration*.003));
    if(Number.isFinite(v.duration) && v.duration>0 && (duration<v.duration-tolerance || duration>v.duration+tolerance+extra))return false;
    if(v.videoWidth && v.videoHeight && Math.abs((w/h)/(v.videoWidth/v.videoHeight)-1)>.035)return false;
    return true;
  };
  // Probe only metadata in a detached element. The current player is never played, paused or moved.
  async function probe(url,v,signal,strict=false,extra=0){
    signal.throwIfAborted();
    const probe=document.createElement('video');
    probe.preload='metadata';
    probe.muted=true;
    return await new Promise(resolve=>{
      const stop=()=>{
        clearTimeout(timeout);
        signal.removeEventListener('abort',stop);
        const ok=compatible(v,probe.videoWidth,probe.videoHeight,probe.duration,strict,extra);
        probe.onloadedmetadata=probe.onerror=null;
        probe.removeAttribute('src');probe.load();resolve(ok);
      };
      const timeout=setTimeout(stop,strict?3700:8000);
      signal.addEventListener('abort',stop,{once:true});
      probe.onloadedmetadata=probe.onerror=stop;
      probe.src=url;
    });
  }
  async function discover(v,signal,exclude){
    if(!cdn[id] || !v.videoWidth || !Number.isFinite(v.duration))return [];
    performance.getEntriesByType('resource').forEach(remember);
    const pool=[...recent.values()].reverse().filter(s=>!exclude.has(s.url));
    if(id==='x'){
      const media=SZalbum.inspect(v).mediaKey;
      if(!media)return [];
      return pool.filter(s=>s.isList && new URL(s.url).pathname.includes('/'+media+'/pl/') &&
        !/\/pl\/(avc1|mp4a)\//.test(s.url)).slice(0,1).map(s=>({...s,associated:true,discovered:true}));
    }
    const single=document.querySelectorAll('video').length===1;
    const stableKey=v.closest('[data-aweme-id],[data-video-id]')?.dataset;
    const key=stableKey?.awemeId||stableKey?.videoId||location.pathname.match(/\/(?:video|explore|short-video|item)\/([\w-]{8,})/)?.[1];
    const exact=pool.filter(c=>key && c.url.includes(key));
    const lists=(exact.length?exact:single?pool:[]).filter(s=>s.isList);
    if(lists.length===1)return [{...lists[0],associated:true,discovered:true}];
    const files=(exact.length?exact:pool).filter(s=>!s.isList).slice(0,6);
    const found=[];
    for(let n=0;n<files.length;n+=2){
      const group=files.slice(n,n+2);
      const ok=await Promise.all(group.map(s=>probe(s.url,v,signal,true)));
      signal.throwIfAborted();
      found.push(...group.filter((_,j)=>ok[j]));
    }
    const identities=new Set(found.map(row=>new URL(row.url).pathname));
    if(identities.size!==1)return [];
    return found.map(s=>({...s,discovered:true,associated:true}));
  }
  globalThis.SZsources={resolve,probe,discover,compatible,allowed,cdn};
})();
