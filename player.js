// Page-world reader. It only reads the selected player's published media fields on demand.
// No network hooks, persistent page changes or access to account/session data.
(() => {
  'use strict';
  const site=location.hostname;
  const dy=/(^|\.)(?:ies)?douyin\.com$/.test(site);
  const yt=/(^|\.)youtube(?:-nocookie)?\.com$/.test(site);
  const meta=/(^|\.)(?:instagram|facebook)\.com$/.test(site);
  const tiktok=/(^|\.)tiktok\.com$/.test(site);
  const xSite=/(^|\.)(twitter|x)\.com$/.test(site);
  const ks=/(^|\.)(kuaishou|gifshow)\.com$/.test(site);
  const red=/(^|\.)(xiaohongshu|rednote)\.com$/.test(site);
  const wx=/(^|\.)(channels\.(weixin\.qq|wechat)|finder\.video\.qq)\.com$/.test(site);
  const isPostId=x=>typeof x==='string' && /^[\w-]{6,64}$/.test(x);
  function read(v) {
    const rows=[], visited=new WeakSet();
    let bestId='', matched=false, dash='',durationHint=0,title='',author='',restricted=false,blocked='',mismatch=false;
    const ksId=ks && location.pathname.match(/^\/short-video\/([\w-]{6,})\/?$/)?.[1];
    const redId=red && (v.closest('[data-note-id]')?.getAttribute('data-note-id') ||
      location.pathname.match(/^\/(?:explore|discovery\/item|search_result)\/([\w-]{6,})\/?$/)?.[1]);
    const active=v.closest('[data-e2e="feed-active-video"],[data-e2e="video-detail"]');
    const linked=active && active.querySelectorAll('video').length===1 ?
      active.querySelector('a[href*="/video/"]')?.pathname?.match(/\/video\/(\d+)/)?.[1]:'';
    const route=dy?(new URL(location.href).searchParams.get('modal_id')||location.pathname.match(/\/video\/(\d+)/)?.[1]):'';
    const expected=v.closest('[data-aweme-id]')?.getAttribute('data-aweme-id') ||
      (v.closest('[data-e2e="video-detail"]') ? route : linked || route) || '';
    const list=x=>Array.isArray(x)?x:(x?[x]:[]);
    function urls(data,depth=0){
      if(!data || depth>4) return [];
      if(typeof data==='string')return /^(https?:)?\/\//i.test(data)?[data]:[];
      if(Array.isArray(data))return data.slice(0,6).flatMap(x=>urls(x,depth+1));
      return urls(data.src||data.url||data.urlList||data.url_list||data.UrlList||data.mainUrl||data.masterUrl,depth+1);
    }
    function add(source,settings={},audio){
      const audioUrls=urls(audio),audioUrl=audioUrls[0]||'';
      for(const url of urls(source).slice(0,3)){
        if(rows.length>=100 || url.length>12000 || rows.some(x=>x.url===url && x.audio===audioUrl))continue;
        rows.push({url,audio:audioUrl,backupAudio:audioUrls.slice(1,4),width:Number(settings.width)||0,height:Number(settings.height)||0,
          size:Number(settings.dataSize||settings.data_size||settings.contentLength)||0,
          rate:Number(settings.bitRate||settings.bitrate||settings.BitRate||settings.Bitrate)||0,
          hevc:!!(settings.isH265||settings.is_h265||/hevc|h265/i.test(settings.codecType||settings.CodecType||'')),
          source:settings.source||'player',level:settings.level||1});
      }
    }
    function info(post){
      if(!post || typeof post!=='object' || visited.has(post))return;
      visited.add(post);
      const key=post.awemeId||post.aweme_id||post.itemId||post.noteId||post.photoId||post.id;
      if(isPostId(key) && (bestId && bestId!==key || dy && expected && key!==expected ||
        ksId && key!==ksId || redId && key!==redId))return;
      const obj=post.video || post.videoInfo || post;
      if(typeof obj!=='object' || !obj || obj.isDrm || obj.is_drm || obj.encrypted || obj.drmType)return;
      const before=rows.length;
      if(ks){
        const data=obj.videoResource?.json||obj.videoResource;
        for(const [manifest,hevc] of [[obj.manifest,false],[data?.h264,false],[obj.manifestH265,true],[data?.hevc,true]]){
          for(const set of list(manifest?.adaptationSet).slice(0,5)){
            if(set?.contentProtection || /audio/i.test(set?.contentType||set?.mimeType||''))continue;
            for(const r of list(set?.representation).slice(0,14)){
              if(!r?.url || r.encrypted || r.drmType || /audio/i.test(r.mimeType||''))continue;
              add([r.url,r.backupUrl],{...r,isH265:hevc,bitrate:r.avgBitrate||r.maxBitrate,source:'ksManifest',level:3});
            }
          }
        }
        add(obj.mainMvUrls,{source:'mainMvUrls',level:2});
        if(key===ksId && obj.duration>0)durationHint=Number(obj.duration)/1000;
      }
      if(wx){
        const clips=list(obj.objectDesc?.media);
        const r=clips.length===1 && clips[0];
        if(r && !r.encrypted && !r.decodeKey && !r.drmType && !r.key && !r.urlToken && r.url)
          add(r.url,{width:r.width,height:r.height,source:'wxMedia',level:3});
      }
      const audios=list(obj.bitRateAudioList||obj.bit_rate_audio_list||obj.bitrateAudioInfo||
        (tiktok && (obj.player?.audioBitrateList||obj.videoSource?.audioBitrateList)));
      const variants=list(obj.bitRateList||obj.bit_rate||obj.bitRate||obj.bitrateInfo||obj.BitrateInfo);
      for(const item of variants.slice(0,30)){
        if(!item || item.isDrm || item.is_drm || item.encrypted)continue;
        const src=item.playAddr||item.play_addr||item.PlayAddr||item.src;
        const audioId=item.audioFileId||item.audio_file_id||item.AudioFileId;
        const split=audioId || /dash/i.test(item.format||item.Format||item.videoFormat||'');
        let audio=split && audios.find(a=>audioId && (a.fileId||a.file_id||a.FileId)===audioId);
        if(split && tiktok && !audioId){
          audio=audios.filter(a=>a && (a.url||a.PlayAddr||a.UrlList||a.urlList)).sort((a,b)=>
            (b.bitrate||b.Bitrate||0)-(a.bitrate||a.Bitrate||0))[0];
        }
        const sound=audio?.PlayAddr||audio?.playAddr||audio;
        if(split && !urls(sound).length) continue;
        add(src,{...item,width:item.width||item.Width||src?.width||src?.Width,
          height:item.height||item.Height||src?.height||src?.Height,dataSize:item.dataSize||src?.DataSize||src?.data_size,
          source:'variant',level:3},sound);
      }
      const base={width:obj.width,height:obj.height,source:'playAddr',level:3,
        dataSize:obj.playAddrSize||obj.play_addr?.data_size||0};
      add(obj.playAddr||obj.play_addr||obj.PlayAddr,base);
      add(obj.playAddrH265||obj.play_addr_h265,{...base,hevc:true,dataSize:obj.playAddrH265Size||0});
      add(obj.playApi,{...base,level:1});
      for(const k of ['playUrl','play_url','videoUrl','video_url','browser_native_hd_url','browser_native_sd_url','playable_url_quality_hd','playable_url','hlsUrl','dashUrl','photoUrl','mainMvUrl','masterUrl','photoH265Url']){
        if(obj[k])add(obj[k],{level:2,source:k});
      }
      for(const version of list(obj.video_versions||obj.videoVersions||obj.video_info?.variants||obj.videoInfo?.variants||(xSite&&obj.variants))){
        if(!version || /audio\//i.test(version.content_type||version.type||''))continue;
        if(xSite){
          const path=version.src||version.url||'';
          if(typeof path!=='string' || !/^https:\/\/video\.twimg\.com\//i.test(path))continue;
          const poster=v.poster?.match(/\/(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\/([\w-]{6,})[/.]/)?.[1];
          if(poster && !path.includes('/'+poster+'/') && !path.includes('/'+poster+'.'))continue;
          if(/\/(aud|pl\/(avc1|mp4a)|vid\/[^/]+\/\d+\/\d+)\//.test(path))continue;
          const dim=path.match(/\/(\d{2,5})x(\d{2,5})\//);
          add(path,{...version,source:'variants',level:/\.mp4(?:\?|$)/i.test(path)?3:1,width:dim?.[1],height:dim?.[2]});
        }else add(version,{...version,level:2});
      }
      const stream=obj.media?.stream||obj.stream;
      for(const codec of red?Object.keys(stream||{}).slice(0,12):['h264','h265','av1']){
        for(const r of list(stream?.[codec]).slice(0,16)){
          if(!r || r.encrypted || r.drmType || r.isDrm || r.contentProtection)continue;
          add([r.masterUrl||r.master_url,r.backupUrls||r.backup_urls],{...r,level:3,hevc:codec==='h265'});
        }
      }
      if(rows.length>before){
        matched=true;
        if(isPostId(key))bestId=key;
        if(dy&&isPostId(key)){
          if(typeof post.desc==='string')title=post.desc.trim();
          const ms=Number(obj.duration||post.duration);
          if(ms>0)durationHint=ms/1000;
        }
      }
    }
    function props(p){
      if(!p || typeof p!=='object')return;
      if(meta){
        const xml=p.manifest||p.dashInfo?.videoDashManifest||p.videoDashManifest||p.dashManifest;
        if(!dash && typeof xml==='string' && xml.length<300000 && /<MPD[\s>]/.test(xml))dash=xml;
        add(p.hdSrc,{source:'hdSrc',level:3});
        add(p.sdSrc,{source:'sdSrc',level:2});
        add(p.manifestUrl,{source:'manifestUrl',level:1});
      }
      for(const obj of [p.awemeInfo,p.aweme,p.awemeDetail,p.videoDetail,p.itemInfo?.itemStruct,
        p.itemStruct,p.videoData,p.note,p.photo,ks && p.videoInfo,wx && p.feed,wx && p.feedInfo,
        p.item,p.media,p.data?.awemeInfo,p.data?.videoDetail,p.data,p]){
        info(obj);
        if(matched)break;
      }
    }
    const movie=yt && v.closest('#movie_player,.html5-video-player,ytd-player');
    if(yt){
      try{
        const watch=location.pathname==='/watch'?new URL(location.href).searchParams.get('v'):
          location.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1];
        const reel=v.closest('ytd-reel-video-renderer,ytm-reel-video-renderer');
        const parent=v.closest('ytd-player')||reel?.querySelector('ytd-player');
        const read=fn=>{try{return fn();}catch{return null;}};
        const getApi=read(()=>parent?.getPlayer?.());
        const responses=[read(()=>movie?.getPlayerResponse?.()),read(()=>getApi?.getPlayerResponse?.()),
          read(()=>parent?.getPlayerResponse?.()),reel?.data?.playerResponse,reel?.data?.playerResponse?.playerResponse,
          parent?.playerResponse,parent?.data?.playerResponse,
          watch && window.ytInitialPlayerResponse,watch && window.ytplayer?.config?.args?.player_response,
          watch && document.querySelector('ytd-watch-flexy')?.playerData];
        const current=read(()=>movie?.getVideoData?.())||read(()=>getApi?.getVideoData?.());
        const chosen=watch||current?.video_id;
        if(current?.video_id && current.video_id===chosen){
          bestId=chosen;title=current.title||'';author=current.author||'';
        }else if(current?.video_id&&watch)mismatch=true;
        if(!chosen || !current?.video_id || current.video_id===chosen)for(let res of responses){
          if(typeof res==='string' && res.length<6000000)res=read(()=>JSON.parse(res));
          const detail=res?.videoDetails;
          if(!detail){
            if(res?.playabilityStatus?.status==='LOGIN_REQUIRED'&&!bestId)blocked='login';
            continue;
          }
          if(chosen && detail.videoId!==chosen){if(!bestId)mismatch=true;continue;}
          bestId=detail.videoId;mismatch=false;
          title=detail.title||title;author=detail.author||author;
          durationHint=Number(detail.lengthSeconds)||durationHint;
          const playback=res.streamingData;
          if(detail.isLive){blocked='live';break;}
          if(playback?.drmFamilies?.length||playback?.licenseInfos?.length){blocked='protected';break;}
          const status=res.playabilityStatus?.status;
          if(status==='LOGIN_REQUIRED'){blocked='login';break;}
          if(status&&status!=='OK'){restricted=true;continue;}
          if(!playback)continue;
          restricted=false;
          const usable=r=>r?.url && !r.drmFamilies?.length && !r.signatureCipher && !r.cipher && !r.licenseInfos?.length && !r.encrypted;
          const formats=list(playback.adaptiveFormats).filter(usable);
          const sounds=formats.filter(r=>/^audio\/(?:mp4|webm)/.test(r.mimeType)).sort((a,b)=>
            (+!!b.audioTrack?.audioIsDefault)-(+!!a.audioTrack?.audioIsDefault)||
            Number(b.mimeType.startsWith('audio/mp4'))-Number(a.mimeType.startsWith('audio/mp4'))||b.bitrate-a.bitrate);
          for(const r of formats)if(sounds.length&&/^video\/(?:mp4|webm)/.test(r.mimeType)){
            const matches=sounds.filter(a=>a.audioTrack?.id===sounds[0].audioTrack?.id);
            add(r.url,{...r,level:3},matches.map(a=>a.url));
          }
          for(const r of list(playback.formats))if(usable(r))add(r.url,{...r,level:3});
          add(playback.hlsManifestUrl);add(playback.dashManifestUrl);
          if(rows.length)break;
        }
      }catch{}
    }
    const seen=new WeakSet();
    for(let n=v,i=0;n && n!==document.body && i<17;n=n.parentElement,i++){
      if(n!==v && n.querySelectorAll('video').length>1)break;
      for(const player of [n.player,n.xgplayer,n._player,n.__player]){
        if(!player || (player.video && player.video!==v)) continue;
        add(player.config?.url||player.config?.src||player.src||player.url,{source:'config',level:2});
      }
      if(!matched){
        const keys=Object.keys(n);
        props(n[keys.find(k=>k.startsWith('__reactProps$'))]);
        props(n.__vueParentComponent?.props);
        props(n.__vue__?.$props);
        const fiber=n[keys.find(k=>k.startsWith('__reactFiber$'))];
        for(let f=fiber,k=0;f && k<28 && !matched && !seen.has(f);f=f.return,k++){
          seen.add(f);
          if(f.stateNode instanceof Element && f.stateNode!==v && f.stateNode.querySelectorAll('video').length>1)break;
          props(f.memoizedProps);
          if(!matched)props(f.alternate?.memoizedProps);
        }
      }
      if(matched)break;
    }
    // Site-exported JSON blocks are accepted only with a matching work ID.
    if(!matched && redId && (v.closest('[data-note-id]') || document.querySelectorAll('video').length===1)){
      const state=window.__INITIAL_STATE__;
      const note=state?.note?.noteDetailMap?.[redId]?.note||state?.noteData?.data?.noteData;
      const noteId=note?.noteId||note?.note_id||note?.id;
      if(noteId===redId)info(note);
      else if(noteId&&state?.note?.noteDetailMap?.[redId]?.note)mismatch=true;
    }
    if(!matched && ksId && document.querySelectorAll('video').length===1){
      const client=(window.__APOLLO_STATE__||window.APOLLO_STATE)?.defaultClient;
      const photo=Object.values(client||{}).slice(0,1500).find(o=>o?.__typename==='VisionVideoDetailPhoto' && (o.id===ksId || o.photoId===ksId));
      if(photo)info(photo);
    }
    const pathname=location.pathname;
    const key=expected||bestId||pathname.match(/\/(?:video|explore|short-video|item)\/([\w-]{6,})/)?.[1];
    if(!matched && key){
      for(const tag of document.querySelectorAll('script#RENDER_DATA,script#__NEXT_DATA__,script#__UNIVERSAL_DATA_FOR_REHYDRATION__,script#SIGI_STATE,script[type="application/json"][data-e2e]')){
        try{
          const s=tag.textContent.trim();
          if(!s || s.length>6000000 || !s.includes(key)) continue;
          const q=[JSON.parse(s.startsWith('%')?decodeURIComponent(s):s)];
          for(let i=0;i<q.length && i<9000 && !matched;i++){
            const r=q[i];if(!r || typeof r!=='object')continue;
            if([r.awemeId,r.aweme_id,r.itemId,r.noteId,r.photoId,r.id].includes(key))info(r);
            if(q.length<9000)for(const val of Object.values(r))if(val && typeof val==='object' && q.length<9000)q.push(val);
          }
        }catch{}
      }
    }
    rows.sort((a,b)=>b.level-a.level || b.width*b.height-a.width*a.height ||
      Number(!!a.audio)-Number(!!b.audio) || Number(a.hevc)-Number(b.hevc) || b.rate-a.rate);
    return {rows:rows.slice(0,dy?48:24),workId:bestId||expected,dash,durationHint,title,author,restricted,blocked,mismatch};
  }
  document.addEventListener('suizhen:query-media',e=>{
    const video=e.target;
    if(!(video instanceof HTMLVideoElement) || !video.isConnected || video.mediaKeys) return;
    try{
      const result=read(video);
      video.dispatchEvent(new CustomEvent('suizhen:media',{detail:JSON.stringify(result)}));
    }catch{}
  },true);
})();
