(()=>{
  const channels=['channels.weixin.qq.com','channels.wechat.com'];
  const mediaHost='finder.video.qq.com';
  function accepted(value){
    try{
      const u=new URL(value);
      if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>8000)return '';
      const h=u.hostname,p=u.pathname;
      if(h==='weixin.qq.com'&&/^\/sph\/[\w-]{3,100}\/?$/.test(p))return u.href;
      if(channels.includes(h)&&/^\/(?:finder-preview\/pages\/(?:sph|feed|video)|web\/pages\/(?:feed|video|share)|feed|share|sph|video|web\/feed)(?:\/|$)/i.test(p))return u.href;
      if(h===mediaHost&&p.length>2&&!/\.(htm[l]?|js|zip|exe|apk|jpg|png|gif|m3u8|mpd)$/i.test(p))return u.href;
    }catch{}
    return '';
  }
  function parse(text){
    const links=String(text||'').replace(/\[(https:\/\/[^\]\s]+)\]\((https:\/\/[^)\s]+)\)/gi,' $1 $2 ')
      .match(/https:\/\/[^\s<>"'「」【】，。！？、；（）\[\]()]+/gi)||[];
    const unique=new Set(links.map(link=>accepted(link.replace(/[.,;!?}]+$/,''))));
    return unique.size===1?[...unique][0]:'';
  }
  function short(value){
    const u=new URL(value);
    const id=u.pathname.match(/^\/sph\/([\w-]{3,100})\/?$/)?.[1]||
      (u.pathname==='/finder-preview/pages/sph'&&u.searchParams.get('id'));
    return id&&/^[\w-]{3,100}$/.test(id)?id:'';
  }
  function media(value,base){
    try{
      const u=new URL(value,base);
      if(!value||u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>8192)return '';
      if(u.hostname===mediaHost)return accepted(u.href);
      if(channels.includes(u.hostname)&&/\.(?:mp4|mov|webm)$/i.test(u.pathname))return u.href;
    }catch{}
    return '';
  }
  // Keep only fields required for one media item. Never follow an embedded
  // preview page or forward its query parameters to another API.
  const protectedMedia=o=>!!(o&&(o.encrypted||o.decodeKey||o.decode_key||o.key||o.drmType||o.isDrm||o.urlToken||o.isEncrypted));
  function yuanbao(result){
    const data=result?.data;
    if(!data)return {code:Number(result?.code)||-1};
    const feed=data.feedInfo||data.feed_info||data;
    const list=feed.objectDesc?.media||feed.object_desc?.media;
    const item=Array.isArray(list)&&list.length===1?list[0]:null;
    const fields=[data,feed,data.videoInfo,data.video_info,feed.videoInfo,feed.video_info,item].filter(Boolean);
    const text=x=>typeof x==='string'?x.slice(0,220):'';
    const live=fields.some(f=>f.isLive||f.is_live);
    const encrypted=fields.some(protectedMedia);
    const candidates=fields.flatMap(f=>[f.playable_url,f.playableUrl,f.originVideoUrl,f.origin_video_url,f.videoUrl,f.video_url,f.download_url,f.downloadUrl]);
    for(const f of [feed.videoInfo,feed.video_info,item,data.videoInfo,data.video_info])if(f)candidates.push(f.url);
    const source=live||encrypted?'':candidates.map(x=>typeof x==='string'&&media(x)).find(Boolean);
    return {code:Number(result.code||0),data:{encrypted,isLive:live,videoUrl:source||'',
      preview:candidates.some(x=>typeof x==='string'&&accepted(x)&&!media(x)),
      desc:text(data.desc||feed.description||data.title),author:text(data.author?.nickname||data.author||data.authorInfo?.nickname)}};
  }
  globalThis.SZwx={parse,short,media,accepted,yuanbao,protectedMedia};
})();
