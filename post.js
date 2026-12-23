// Read only the current post's presentation fields. No account storage or network requests.
(()=>{
  'use strict';
  const host=location.hostname;
  const site=host.split('.').slice(-2).join('.');
  const x=site==='x.com'||site==='twitter.com',dy=/douyin\.com$/.test(site),tt=site==='tiktok.com';
  const red=site==='xiaohongshu.com'||site==='rednote.com',bili=site==='bilibili.com';
  const list=o=>Array.isArray(o)?o:o?[o]:[];
  const text=s=>typeof s==='string'?s.trim().slice(0,550):'';
  const cleanURLs=(o,d=0)=>{
    if(!o || d>5)return [];
    if(typeof o==='string')return /^(https?:)?\/\//i.test(o)&&o.length<=12000?[o]:[];
    if(Array.isArray(o))return o.slice(0,6).flatMap(v=>cleanURLs(v,d+1)).slice(0,4);
    return cleanURLs(o.urlList||o.url_list||o.UrlList||o.url||o.src||o.masterUrl||o.baseUrl||o.base_url,d+1);
  };
  const mediaKey=s=>String(s||'').match(/\/(?:amplify_video|ext_tw_video|tweet_video)(?:_thumb)?\/([\w-]{6,})[/.?]/)?.[1];
  function collect(el){
    const article=el.closest('article[data-testid=tweet],article,[data-testid="tweet"]');
    const player=el.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="tweetPhoto"]');
    const keys=new Set();
    if(x){
      const key=mediaKey(el.poster);
      if(key)keys.add(key);
      const box=player||article;
      if(!keys.size && box && box.querySelectorAll('video').length<=1)
        for(const e of box.querySelectorAll('img[src],[style*="_video_thumb/"]')){
          const k=mediaKey(e.currentSrc||e.src||e.getAttribute('style'));if(k)keys.add(k);
        }
    }
    const link=el.closest('a[href]')||el.closest('article,li,.note-item,[data-e2e="explore-item"],[data-e2e*="search-card"]')?.querySelector('a[href*="/note/"],a[href*="/explore/"],a[href*="/photo/"],a[href*="/video/"]');
    const status=x && article?.querySelector('time')?.closest('a')?.pathname?.match(/\/status\/(\d+)/)?.[1];
    const keyFrom=s=>s?.match(/\/(?:explore|discovery\/item|search_result|note|short-video|photo|video|shorts)\/([\w-]{6,})/)?.[1];
    const bound=el.closest('[data-aweme-id],[data-note-id]')?.dataset;
    let expected=status||bound?.noteId||bound?.awemeId||keyFrom(link?.pathname)||keyFrom(location.pathname)||'';
    let title='',author='',album=[],rows=[],duration=0,workId='',videoCover=false,protectedNote=false;
    function row(source,settings={},sound=null){
      if(rows.length>=48)return;
      for(const url of cleanURLs(source)){
        if(rows.some(r=>r.url===url))continue;
        const dim=url.match(/\/(\d+)x(\d+)\//);
        rows.push({url,width:+settings.width||+dim?.[1]||0,height:+settings.height||+dim?.[2]||0,
          duration:red&&settings.duration>0?Number(settings.duration)/1000:0,
          audio:cleanURLs(sound)[0]||'',rate:Number(settings.bitrate||settings.bit_rate||settings.bandwidth)||0});
      }
    }
    if(bili && expected && document.querySelectorAll('#bilibili-player video,.bpx-player-container video').length===1){
      const meta=window.__INITIAL_STATE__?.videoData;
      const page=Number(new URL(location.href).searchParams.get('p'))||1;
      const part=meta?.pages?.[page-1];
      const res=window.__playinfo__?.data;
      if(meta && [meta.bvid,'av'+meta.aid].includes(expected)){
        title=text(meta.title)+(page>1?' '+text(part?.part):'');author=text(meta.owner?.name);
        const cid=String(part?.cid||meta.cid||'');
        if(/^\d+$/.test(cid)&&!res?.is_drm){
          const seenURL=new Set();
          const tracks=performance.getEntriesByType('resource').slice(-500).reverse().flatMap(entry=>{
            try{
              const url=new URL(entry.name);
              if(!/(^|\.)bilivideo\.(cn|com|net)$/i.test(url.hostname)||seenURL.has(url.href))return [];
              const path=url.pathname.match(/\/(\d+)(?:_[\w-]+)?-\d+-(\d+)\.m4s$/);
              if(!path || path[1]!==cid)return [];
              seenURL.add(url.href);
              return [{url:url.href,audio:/^30\d{3}$/.test(path[2])}];
            }catch{return []}
          });
          const sound=tracks.filter(t=>t.audio).map(t=>t.url);
          if(sound.length)for(const tr of tracks.filter(t=>!t.audio).slice(0,4))row(tr.url,{width:el.videoWidth,height:el.videoHeight},sound);
        }
      }
      if(meta && [meta.bvid,'av'+meta.aid].includes(expected) && res && (!part?.cid || String(res.cid||meta.cid)===String(part.cid)) && !res.is_drm){
        title=text(meta.title)+(page>1?' '+text(part?.part):'');author=text(meta.owner?.name);
        workId=expected;duration=Number(res.timelength||0)/1000;
        const audio=list(res.dash?.audio).filter(a=>!a.drm && !a.contentProtection).sort((a,b)=>b.bandwidth-a.bandwidth)[0];
        if(audio)for(const v of list(res.dash?.video))if(v && !v.drm && !v.contentProtection)row([v,v.backupUrl||v.backup_url],v,audio);
        if(res.durl?.length===1)row(res.durl[0]);
      }
    }
    const xm=[];
    function xMedia(o){
      if(!o||typeof o!=='object'||o.drm||o.encrypted)return;
      const variants=o.video_info?.variants||o.videoInfo?.variants||o.videoVariants||o.variants||o.videoConfig?.variants;
      if(!Array.isArray(variants))return;
      for(const r of variants.slice(0,16)){
        const url=r.url||r.src;
        if(typeof url!=='string' || !/^https:\/\/video\.twimg\.com\/(?:ext_tw_video|amplify_video|tweet_video)\//.test(url) ||
           !/(\.mp4|\.m3u8)(\?|$)/i.test(url) || /\/(aud|pl\/(avc1|mp4a)|vid\/[^/]+\/\d+\/\d+)\//.test(url))continue;
        const id=mediaKey(url);
        if(id && !xm.some(t=>t.url===url))xm.push({url,id,r});
      }
    }
    function images(post){
      if(album.length || x || bili || !post)return;
      let imgs=site==='instagram.com'?post.carousel_media:post.images||post.imageList||post.image_list||post.imagePost?.images||post.image_post_info?.images||post.carousel_media||post.ext_params?.atlas?.list;
      if(!Array.isArray(imgs)||!imgs.length||imgs.length>80)return;
      const out=[];
      for(const im of imgs){
        if(!im || im.drmType || im.encrypted)return;
        const still=cleanURLs([im.displayImage,im.imageURL,im.urlDefault,im.url_default,im.image_versions2?.candidates?.[0],
            im.urlList||im.url_list||im.url||im,im.infoList?.find(a=>a.imageScene==='WB_DFT')?.url]);
        const vid=im.video||im.livePhotoVideo||im.live_photo_video;
        const stream=im.stream||vid?.media?.stream;
        const motionFiles=Object.values(stream||{}).slice(0,12).flatMap(group=>Array.isArray(group)?group.slice(0,5):[])
          .filter(t=>t&&!t.encrypted&&!t.drmType&&!t.isDrm&&!t.contentProtection).map(t=>t.masterUrl||t.master_url);
        const motion=cleanURLs([vid?.playAddr||vid?.play_addr||vid?.url,im.videoUrl,motionFiles,im.video_versions?.[0]]);
        if(!still.length&&!motion.length)return;
        out.push({still,motion,live:!!(im.livePhoto||im.live_photo||im.livePhotoType||im.live_photo_type||vid)});
      }
      album=out;
    }
    const visited=new WeakSet();
    function inspect(p){
      if(!p || typeof p!=='object'||visited.has(p))return;
      visited.add(p);
      if(x){
        for(const t of [p.tweet,p.tweetData,p.tweetResult?.result,p.post,p.data?.tweet,p.item?.content?.tweet,p]){
          if(!t)continue;
          const id=t.rest_id||t.id_str||t.legacy?.id_str;
          if(status && id && String(id)!==status)continue;
          const src=t.legacy||t;
          if(id){title||=text(src.full_text||src.text);workId||=String(id);}
          const all=list(src.extended_entities?.media||src.extendedEntities?.media||src.entities?.media||t.mediaDetails||t.media);
          for(const m of all.slice(0,8))xMedia(m);
          if(!album.length && all.length && all.every(a=>a.type==='photo'&&a.media_url_https))
            album=all.map(a=>({still:[a.media_url_https],motion:[]}));
        }
        for(const t of [p,p.video,p.videoInfo,p.videoComponent,p.videoConfig,p.mediaEntity,p.mediaItem,p.content,p.config,p.source,p.player?.props])xMedia(t);
      }
      for(const post of [p.awemeInfo,p.aweme,p.awemeDetail,p.itemInfo?.itemStruct,p.itemStruct,p.note,p.noteInfo,p.noteCard,p.note_card,p.item?.noteCard,p.item?.note_card,p.photo,
          p.videoDetail,p.videoInfo,p.item,p.feed,p.feedInfo,p.media,p.data?.awemeInfo,p.data?.note,p.data,p]){
        if(!post||typeof post!=='object')continue;
        const key=post.awemeId||post.aweme_id||post.noteId||post.note_id||post.itemId||post.photoId||post.id;
        const hasKey=typeof key==='string' && /^[\w-]{6,}$/.test(key);
        if(hasKey && expected && key!==expected && !x)continue;
        if(red && (post.type==='video'||post.video?.media?.stream||post.video?.media?.stream_list)){
          videoCover=true;
          if(post.encrypted||post.isDrm||post.drmType||post.video?.encrypted||post.video?.isDrm||post.video?.drmType)protectedNote=true;
        }
        if(post.encrypted||post.isDrm||post.drmType)continue;
        if(hasKey && !x && (post.video||post.images||post.imageList||post.imagePost||post.photoUrl))workId||=key;
        if(!x){
          const caption=text(post.desc||post.caption?.text||post.objectDesc?.description||post.description||post.caption||post.photoCaption);
          if(site==='kuaishou.com'&&caption&&hasKey&&(post.photoUrl||post.manifest||post.mainMvUrls||post.videoResource||post.photoId)){
            title=caption;workId=key;
          }
          if(caption || hasKey || post.video || post.imageList || post.images){
            if(tt && post.video && text(post.desc))title=text(post.desc);
            else title||=text(post.title||post.displayTitle||post.display_title)||caption;
            author||=text(post.author?.nickname||post.author?.nickName||post.author?.uniqueId||post.user?.nickname||post.user?.name||post.userName);
          }
          if((dy||tt||red||site==='instagram.com'||site==='kuaishou.com'||site==='qq.com') && (post.video||post.images||post.imageList||post.imagePost||post.carousel_media||post.image_post_info||post.image_list))images(post);
          if(red || tt){
            const video=post.video||post.videoInfo||post;
            if(video.encrypted||video.isDrm||video.drmType)continue;
            if(red && (video.media?.stream||video.media?.stream_list)){
              const streams=video.media.stream||video.media.stream_list;
              for(const group of Object.values(streams).slice(0,12))for(const r of list(group).slice(0,16)){
                if(!r||r.encrypted||r.isDrm||r.drmType||r.contentProtection)continue;
                row([r.masterUrl||r.master_url,r.backupUrls||r.backup_urls],r);
                if(r.duration>0)duration||=+r.duration/1000;
              }
            }
            if(tt && (post.video||post.playAddr||post.PlayAddrStruct)){
              row([video.playAddr,video.PlayAddrStruct,video.downloadAddr],video);
              if(post.video && Number(video.duration)>0)duration||=Number(video.duration);
            }
          }
        }
      }
    }
    if(red && expected){
      const state=window.__INITIAL_STATE__;
      const map=state?.note?.noteDetailMap;
      const note=map?.[expected]?.note||map?._value?.[expected]?.note||state?.noteData?.data?.noteData;
      if(note && (note.noteId||note.note_id||note.id)===expected)inspect({note});
    }
    const seen=new WeakSet();
    for(let e=el,i=0;e&&i<23&&e!==document.body;e=e.parentElement,i++){
      if(e!==el && e.querySelectorAll('article,[data-e2e="explore-item"],.note-item').length>1)break;
      const own=Object.keys(e);
      inspect(e[own.find(k=>k.startsWith('__reactProps$'))]);
      const f=e[own.find(k=>k.startsWith('__reactFiber$'))];
      for(let c=f,j=0;c&&j<55&&!seen.has(c);c=c.return,j++){
        seen.add(c);
        if(c.stateNode instanceof Element && c.stateNode!==el &&
           c.stateNode.querySelectorAll('article,[data-e2e="explore-item"],.note-item').length>1)break;
        inspect(c.memoizedProps);
        if(c.stateNode===article && article)break;
      }
      inspect(e.__vue__?.$props);
      if(site==='kuaishou.com'){
        for(const props of [e.__vue__?.$props,e.__vueParentComponent?.props]){
          for(const info of [props?.videoInfo,props?.photoInfo,props?.feed,props?.item,props?.currentPhoto])inspect(info);
        }
      }
      for(let c=e.__vueParentComponent,j=0;c&&j<12&&!seen.has(c);j++,c=c.parent){
        seen.add(c);inspect(c.props);inspect(c.setupState);
      }
      if(e===article || e.matches('.note-item,[data-e2e="search-card"],.short-video-detail-container'))break;
    }
    if(x){
      const ids=new Set(xm.map(m=>m.id));
      for(const m of xm)if(keys.size===1?keys.has(m.id):ids.size===1)row(m.url,m.r);
      if(!keys.size && ids.size===1)keys.add([...ids][0]);
    }
    rows.sort((a,b)=>b.width*b.height-a.width*a.height||b.rate-a.rate);
    if(red&&(videoCover||rows.length))album=[];
    return {title,author,workId:workId||expected,album,videoCover,protected:protectedNote,rows:rows.slice(0,24),duration,mediaKey:keys.size===1?[...keys][0]:''};
  }
  document.addEventListener('suizhen:query-post',e=>{
    const el=e.target;
    if(!(el instanceof Element)||!el.isConnected||el.mediaKeys)return;
    try{el.dispatchEvent(new CustomEvent('suizhen:post',{detail:JSON.stringify(collect(el))}));}catch{}
  },true);
})();
