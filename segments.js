// On supported players, keep the original, already supplied MSE bytes.
// No player controls, network interception or access to account data.
(()=>{
  'use strict';
  if(typeof MediaSource!=='function')return;
  const yt=/(^|\.)youtube(?:-nocookie)?\.com$/.test(location.hostname);
  const feeds=new Map(),locked=new WeakSet(),MB=1024*1024;
  let enabled=true,total=0;
  const fail=(feed,reason)=>{
    if(feed.blocked)return;
    feed.blocked=reason;
    total-=feed.bytes;feed.bytes=0;
    for(const t of feed.buffers.values()){t.parts.length=0;t.before.length=0;t.init=null;}
  };
  const release=feed=>{
    clearTimeout(feed.expiry);
    fail(feed,'gone');
    if(feeds.get(feed.url)===feed)feeds.delete(feed.url);
  };
  function room(feed,size){
    const now=performance.now(),max=feed.pin>now?256*MB:96*MB;
    if(size+feed.bytes>max)return false;
    if(total+size>max){
      for(const old of feeds.values()){
        if(old===feed||old.pin>now)continue;
        release(old);if(total+size<=max)break;
      }
    }
    return total+size<=max;
  }
  const src=v=>v.currentSrc||v.src;
  const watchId=()=>yt&&location.pathname==='/watch'&&new URL(location.href).searchParams.get('v');
  const ad=v=>v.closest('.ad-showing,.ad-interrupting,.video-ads,.ytp-ad-player-overlay');
  function identity(v){
    try{
      if(yt)return v.closest('#movie_player,.html5-video-player')?.getVideoData?.()?.video_id||'';
      return v.closest('[data-note-id]')?.dataset.noteId||v.closest('[data-aweme-id]')?.dataset.awemeId||'';
    }catch{return '';}
  }
  document.addEventListener('encrypted',e=>{
    const v=e.target;
    if(!(v instanceof HTMLVideoElement))return;
    locked.add(v);
    const feed=feeds.get(src(v));if(feed)fail(feed,'protected');
  },true);
  document.addEventListener('suizhen:buffer-setting',e=>{
    enabled=e.detail!=='off';
    if(!enabled)for(const f of feeds.values())release(f);
  },true);
  function header(data){
    const part=new Uint8Array(data.buffer||data,data.byteOffset||0,Math.min(12,data.byteLength));
    return (part[0]===26&&part[1]===69&&part[2]===223&&part[3]===163)||
      (part[4]===102&&part[5]===116&&part[6]===121&&part[7]===112);
  }
  function append(f,t,data){
    if(!enabled||f.blocked||!data?.byteLength)return;
    let v=f.video;
    if(!v||src(v)!==f.url){
      v=[...document.querySelectorAll('video')].find(el=>src(el)===f.url);
      f.video=v;
    }
    if(v){
      if(v.mediaKeys||locked.has(v))return fail(f,'protected');
      if(ad(v))return fail(f,'ad');
      const current=identity(v);
      if(f.id&&current&&current!==f.id)return fail(f,'different');
      if(!f.id)f.id=current;
      if(yt&&f.id&&f.id===watchId()){
        for(const old of feeds.values())if(old.closed&&old.id!==f.id)release(old);
        if(v.duration>0&&Number.isFinite(v.duration))f.full=v.duration;
      }
    }
    // Keep the earlier video fragments when adaptive playback changes resolution.
    if(header(data)){
      const bytes=data.byteLength<=98304?new Uint8Array(data.buffer||data,data.byteOffset||0,data.byteLength):null;
      // Players may append an identical init block at a normal fragment boundary.
      if(bytes&&t.init?.length===bytes.length&&bytes.every((x,i)=>x===t.init[i]))return;
      t.init=bytes?.slice();
      if(t.parts.length){
        if(yt&&t.mime.startsWith('video/')&&(t.parts.length>1||t.bytes>98304)&&t.before.length<8){
          t.before.push(new Blob(t.parts,{type:t.mime}));
        }else{
          total-=t.bytes;f.bytes-=t.bytes;
        }
        t.bytes=0;t.parts.length=0;t.changed=true;
      }
    }
    if(!room(f,data.byteLength)||t.parts.length>=16000)return fail(f,'limit');
    const bytes=new Blob([data]);
    t.parts.push(bytes);t.bytes+=bytes.size;f.bytes+=bytes.size;total+=bytes.size;
  }
  function observe(f,buffer,mime){
    if(!/^(?:audio|video)\/(?:webm|mp4)(?:\s*;|$)/i.test(mime)||f.buffers.size>=6)return;
    const t={mime:mime.split(';')[0].trim().toLowerCase(),bytes:0,parts:[],before:[],end:0};
    f.buffers.set(buffer,t);
    const native=buffer.appendBuffer;
    Object.defineProperty(buffer,'appendBuffer',{configurable:true,writable:true,value:function appendBuffer(data){
      const result=Reflect.apply(native,this,arguments);
      if(this===buffer&&!f.blocked)try{append(f,t,data)}catch{fail(f,'unsupported')}
      return result;
    }});
    buffer.addEventListener('error',()=>fail(f,'broken'));
    // Browsers evict played ranges. Remember only a continuous prefix already
    // retained in our bounded cache. The final muxer independently checks times.
    buffer.addEventListener('updateend',()=>{
      if(f.blocked)return;
      try{const r=buffer.buffered;
        for(let i=0;i<r.length;i++)if(r.start(i)<=t.end+(t.end ? .14 : .24))t.end=Math.max(t.end,r.end(i));
      }catch{}
    });
    buffer.addEventListener('abort',()=>{t.interrupted=true});
  }
  function add(source,url){
    if(!enabled||source.addSourceBuffer!==MediaSource.prototype.addSourceBuffer)return;
    while(feeds.size>=6){
      const old=[...feeds.values()].find(f=>f.pin<performance.now());
      if(!old)return;
      release(old);
    }
    const f={url,source,bytes:0,pin:0,buffers:new Map()};
    feeds.set(url,f);
    const native=source.addSourceBuffer;
    Object.defineProperty(source,'addSourceBuffer',{configurable:true,writable:true,value:function addSourceBuffer(mime){
      const buffer=Reflect.apply(native,this,arguments);
      if(this===source&&!f.blocked)try{observe(f,buffer,mime)}catch{fail(f,'unsupported')}
      return buffer;
    }});
    // A manual quality change on /watch can replace the whole MediaSource.
    // Retain its bounded prefix briefly, never across works or protected media.
    source.addEventListener('sourceclose',()=>{
      if(!enabled||f.blocked||!f.id||f.id!==watchId()||!f.video||!f.bytes||!f.full||
         f.video.mediaKeys||locked.has(f.video)||ad(f.video))return release(f);
      f.closed=true;
      f.expiry=setTimeout(()=>release(f),120000);
    },{once:true});
  }
  const create=URL.createObjectURL;
  URL.createObjectURL=function createObjectURL(object){
    const url=Reflect.apply(create,this,arguments);
    if(object instanceof MediaSource)try{add(object,url)}catch{}
    return url;
  };
  function answer(v,expected,statusOnly=false){
    const f=feeds.get(src(v));
    if(!enabled||!f||!v.isConnected||f.video&&f.video!==v)return {reason:'missing'};
    if(f.blocked)return {reason:f.blocked};
    if(locked.has(v)||v.mediaKeys)return {reason:'protected'};
    if(ad(v))return {reason:'ad'};
    const key=identity(v);
    if(expected&&((key&&key!==expected)||(f.id&&f.id!==expected)))return {reason:'different'};
    const full=v.duration;
    if(!Number.isFinite(full)||!(full>0))return {reason:'unknown'};
    const list=Array.from(f.source.activeSourceBuffers);
    const active=list.length?list:Array.from(f.source.sourceBuffers);
    const tracks=active.map(b=>({b,t:f.buffers.get(b)}));
    if(!tracks.length||tracks.some(({t})=>!t)||tracks.length>2)return {reason:'unsupported'};
    tracks.sort((a,b)=>Number(a.t.mime.startsWith('audio'))-Number(b.t.mime.startsWith('audio')));
    if(!tracks[0].t.mime.startsWith('video')||tracks[1]&&!tracks[1].t.mime.startsWith('audio'))return {reason:'unsupported'};
    f.pin=performance.now()+2500;
    let end=full,waiting=false,gap=false;
    const previous=new Map();
    for(const {b,t} of tracks){
      const ranges=b.buffered;
      waiting||=b.updating||!t.bytes;
      if(!ranges.length){end=0;continue;}
      if(ranges.start(0)>Math.max(.24,t.end+.14)){
        if(!key||expected!==key||key!==watchId()||key!==f.id||tracks.length!==2)return {reason:'start'};
        const type=t.mime.split('/')[0];
        let best;
        for(const old of feeds.values()){
          if(old.blocked||old.id!==key||!old.full||Math.abs(old.full-full)>.3||
             (old!==f&&!old.closed)||!old.video||locked.has(old.video)||old.video.mediaKeys)continue;
          for(const prev of old.buffers.values()){
            if(prev===t||!prev.parts.length||!prev.mime.startsWith(type+'/')||prev.end+.14<ranges.start(0))continue;
            if(!best||prev.end>best.t.end)best={t:prev,old};
          }
        }
        if(!best)return {reason:'start'};
        best.old.pin=performance.now()+2500;
        previous.set(type,best.t);
      }
      let last=Math.max(t.end,ranges.end(0));
      for(let i=1;i<ranges.length;i++){
        if(ranges.start(i)>last+.14){gap=true;break;}
        last=Math.max(last,ranges.end(i));
      }
      end=Math.min(last,end);
    }
    if(gap)return {reason:'gap'};
    if(waiting||end===0||end<full-Math.min(.19,full*.03)){
      return {reason:'loading',end,full,bytes:f.bytes,ended:f.source.readyState==='ended'};
    }
    if(statusOnly)return {reason:'ready',verified:!!expected&&key===expected&&f.id===expected};
    // Blob events transfer references only, with no global media URL or storage.
    const blobs=tracks.map(({t})=>new Blob(t.parts,{type:t.mime}));
    if(yt&&tracks.length===2&&expected&&key===expected){
      const video=previous.get('video'),audio=previous.get('audio');
      if(video)blobs.push(...video.before,new Blob(video.parts,{type:video.mime}));
      blobs.push(...tracks[0].t.before);
      if(audio){
        const prefix=new Blob(audio.parts,{type:audio.mime});
        if(audio.end>=full-.1)blobs[1]=prefix;
        else blobs.push(prefix);
      }
    }
    if(blobs.length>12)return {reason:'limit'};
    for(const detail of blobs)v.dispatchEvent(new CustomEvent('suizhen:buffer-track',{detail}));
    return {reason:'ready',count:blobs.length,bytes:blobs.reduce((n,b)=>n+b.size,0),changed:!!previous.size||tracks.some(r=>r.t.changed||r.t.interrupted)};
  }
  function onQuery(e){
    const v=e.target;
    if(!(v instanceof HTMLVideoElement)||typeof e.detail!=='string'||e.detail.length>96)return;
    let info;
    try{info=answer(v,e.detail,e.type==='suizhen:check-buffer')}catch{info={reason:'unsupported'}}
    v.dispatchEvent(new CustomEvent('suizhen:buffer-state',{detail:JSON.stringify(info)}));
  }
  document.addEventListener('suizhen:query-buffer',onQuery,true);
  document.addEventListener('suizhen:check-buffer',onQuery,true);
  window.addEventListener('pagehide',()=>{for(const f of feeds.values())release(f)});
})();
