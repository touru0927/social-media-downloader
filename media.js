(() => {
  const {id,name}=SZsite;
  const protectedVideos=new WeakSet();
  document.addEventListener('encrypted',e=>protectedVideos.add(e.target),true);
  const locked=v=>!!v.mediaKeys || protectedVideos.has(v);
  const problem=(msg,stop=false)=>Object.assign(new Error(msg),{display:true,stop});
  const cap=256*1024*1024;
  const raw=v=>v.currentSrc || v.src || v.querySelector('source[src]')?.src || '';
  function sourceURL(href){
    try {
      if(!href) return null;
      const u=new URL(href,document.baseURI);
      if(u.username || u.password || !/^https?:$/.test(u.protocol)) return null;
      if(/\.(m4s|cmfv|cmfa|aac|mp3|ts|vtt)(?:$|\/)/i.test(u.pathname) ||
        /[?&](?:range|bytestart|byteend|startbyte|endbyte)=/i.test(u.search)) return null;
      return u.href;
    } catch{return null;}
  }
  function candidates(v,matchingKey) {
    const all=new Map();
    const add=(url,primary=false)=>{
      const src=sourceURL(url);
      if(src && !all.has(src)) all.set(src,{url:src,primary});
    };
    const current=raw(v);
    if(current.startsWith('blob:')) all.set(current,{url:current,primary:true});
    else add(current,true);
    // Alternative sources belong to the exact same media element.
    for(const s of v.querySelectorAll('source[src]')) add(s.src);
    if(id==='x'){
      // A post may contain several videos. Only accept playlists sharing its media ID.
      const key=matchingKey||v.poster?.match(/\/(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\/([\w-]{6,})[/.]/)?.[1];
      if(key){
        const entries=performance.getEntriesByType('resource').map(e=>e.name)
          .filter(s=>s.startsWith('https://video.twimg.com/') && (s.includes('/'+key+'/') || s.includes('/'+key+'.')) &&
            !/\/(aud|pl\/(avc1|mp4a)|vid\/[^/]+\/\d+\/\d+)\//.test(s) && /\.(m3u8|mp4)($|\?)/i.test(s));
        for(const src of entries.sort((a,b)=>a.length-b.length).slice(0,3)) add(src);
      }
    }
    // Page metadata is valid only on a single-video page whose canonical URL is still current.
    const canonical=document.querySelector('link[rel="canonical"]')?.href || document.querySelector('meta[property="og:url"]')?.content;
    if(canonical && document.querySelectorAll('video').length===1 && !v.closest('article[data-testid="tweet"]')){
      const key=val=>{const u=new URL(val,location.href);return u.origin+u.pathname.replace(/\/$/,'')+'?'+(u.searchParams.get('v')||'');};
      try{
        if(key(canonical)===key(location.href) && location.pathname!=='/'){
          for(const t of document.querySelectorAll('script[type="application/ld+json"]')){
            if(t.textContent.length>500000) continue;
            try{
              const data=JSON.parse(t.textContent);
              const objects=[data,data.video,...(Array.isArray(data)?data:[]),...(Array.isArray(data['@graph'])?data['@graph']:[])]
                .filter(s=>s?.['@type']==='VideoObject' && typeof s.contentUrl==='string');
              if(objects.length===1) add(objects[0].contentUrl);
            }catch{}
          }
          for(const t of document.querySelectorAll('meta[property="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"]')){
            if(/\.(mp4|webm|mov|m3u8|mpd)($|\?)/i.test(t.content)) add(t.content);
          }
        }
      }catch{}
    }
    return [...all.values()].slice(0,6);
  }
  function format(bytes) {
    const head=String.fromCharCode(...bytes.slice(0,32));
    if(/^(?:....)(ftyp|moov|wide|free)/s.test(head)) return head.slice(8,12)==='qt  '?'mov':'mp4';
    if(head.startsWith('\x1a\x45\xdf\xa3')) return new TextDecoder().decode(bytes.slice(0,128)).includes('matroska')?'mkv':'webm';
    if(head.startsWith('OggS')) return 'ogv';
    if(head.startsWith('RIFF') && head.slice(8,11)==='AVI') return 'avi';
    if(head.startsWith('FLV')) return 'flv';
    return null;
  }
  async function save(blob,file,ext,folder,token,signal){
    const a=document.createElement('a');
    const url=URL.createObjectURL(blob);
    a.href=url;
    a.download=file+'.'+ext;
    const registered=await chrome.runtime.sendMessage({type:'sz-path',url,file:a.download,folder,token}).catch(()=>false);
    if(signal.aborted){URL.revokeObjectURL(url);signal.throwIfAborted();}
    if(folder&&!registered){
      URL.revokeObjectURL(url);throw problem('无法使用此下载目录，请检查设置',true);
    }
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function sendBrowser(src,file,token,signal,folder){
    signal.throwIfAborted();
    const ext=new URL(src).pathname.match(/\.(mp4|webm|mov|mkv|ogv|avi|m4v|flv|3gp)$/i)?.[1]?.toLowerCase() || 'mp4';
    const res=await chrome.runtime.sendMessage({type:'sz-direct',url:src,name:file,ext,token,folder});
    if(!res?.ok) throw problem('浏览器拒绝了下载请求');
    return '已提交到浏览器下载列表';
  }
  const side=r=>Math.round(r.width&&r.height?Math.min(r.width,r.height):r.height||0);
  function preview(v){
    if(locked(v)||v.srcObject||!v.isConnected||!SZsite.isPreview(v))return null;
    const rows=SZsources.resolve(v),data=SZalbum.inspect(v);
    const base=candidates(v,data.mediaKey).filter(r=>!r.url.startsWith('blob:')&&r.primary);
    if(!base.length&&!rows.length&&!data.rows.length&&!data.link)return null;
    if(data.protected||rows.protected||rows.mismatch)return null;
    return {rows,data,base,src:raw(v),duration:v.duration,videoWidth:v.videoWidth,videoHeight:v.videoHeight};
  }
  async function download(v,token,signal,update,action={}){
    if(locked(v)) throw problem('此视频受保护，无法保存',true);
    const captured=action.selected;
    const handle=captured?null:v.srcObject;
    // A note may present a file via MediaStream. Read only the matched
    // on-demand file metadata, never bytes from the presentation stream.
    const stream=!!handle && typeof handle.getTracks==='function';
    if(stream && !['red','dy'].includes(id))throw problem('暂不支持实时媒体流',true);
    const atStart=captured?.src??raw(v);
    const ytStart=id==='yt'&&SZtracks.videoId();
    const image=v.localName!=='video';
    const preview=!!captured||SZsite.isPreview(v);
    const data=captured?structuredClone(captured.data):SZalbum.inspect(v);
    if(id==='red'&&stream&&!preview)SZalbum.matchingCard(data);
    const rows=image?[]:captured?structuredClone(captured.rows):SZsources.resolve(v);
    if(rows.protected||data.protected)throw problem('此视频受保护，无法保存',true);
    if(id==='red'&&rows.mismatch)throw problem('未解析到与当前笔记匹配的媒体，请等笔记加载后再试',true);
    if(id==='yt'){
      if(rows.mismatch)throw problem('未解析到匹配的 YouTube 视频，请等正片加载后重试',true);
      if(rows.blocked==='login')throw problem('YouTube 要求先登录验证，请在当前页完成验证',true);
      if(rows.blocked==='live')throw problem('当前是 YouTube 直播，暂不支持保存',true);
      if(rows.blocked==='protected')throw problem('此视频受保护，无法保存',true);
    }
    let opts=await SZprefs.read();
    signal.throwIfAborted();
    let fetchedDetail=false;
    const redPreview=id==='red'&&preview&&data.link;
    const redMissing=id==='red'&&!data.rows.length&&!rows.length&&(stream||image||!atStart||atStart.startsWith('blob:'));
    const redDetail=id==='red'&&stream||(redPreview||redMissing)&&(!data.album.length||data.visibleOnly||data.videoCover||
      data.album.some(a=>a.live&&!a.motion?.length));
    if(data.link&&(redDetail||(id==='tt'&&data.titleMissing))){
      update('正在读取当前作品信息');
      await SZalbum.detail(data,signal);
      fetchedDetail=true;
    }
    if(data.protected)throw problem('此视频受保护，无法保存',true);
    // Hovering can create a cropped, short preview. Prefer the matched note's full tracks.
    if((redPreview||stream)&&data.fullVideo)rows.length=0;
    if(id==='dy'&&stream&&(!rows.workId||!rows.duration||!rows.length||data.workId&&rows.workId!==data.workId))
      throw problem('正在切换抖音作品，请等这条视频开始播放后再试',true);
    if(id==='red'&&stream&&(!data.workId||!data.rows.length&&!rows.length))
      throw problem('这条笔记尚未提供匹配的点播文件，请等视频加载后重试',true);
    const coverVideo=image&&id==='red'&&(data.videoCover||data.rows.length);
    if(coverVideo&&!data.rows.length)throw problem('这条笔记尚未提供视频地址，请打开笔记后再试',true);
    const ytKey=id==='yt'&&(rows.workId||ytStart);
    const ytBuffer=()=>ytKey&&!image&&atStart.startsWith('blob:')&&
      (!rows.duration||Math.abs(rows.duration-v.duration)<1.6)&&SZtracks.status(v,ytKey);
    const ytStatus=ytBuffer();
    if(ytStatus?.reason==='protected')throw problem('此视频受保护，无法保存',true);
    let file=SZprefs.filename(opts,{platform:name,title:rows.title||data.title,author:rows.author||data.author,id:data.workId||rows.workId});
    async function choose(album=false){
      if(!action.choose||((opts.mode==='ask')===!!action.invert))return;
      const sizes=[];
      const suffix=url=>String(url||'').split(/[?#]/)[0].match(/\.(mp4|mov|webm|mkv|avi|flv|m4v|ogv)$/i)?.[1]?.toLowerCase();
      if(!album)for(const r of SZprefs.sort([...rows],opts.quality)){
        const q=side(r);
        if(!(q>=90&&q<=8640)||sizes.some(s=>s.side===q))continue;
        sizes.push({side:q,label:r.width?r.width+' × '+r.height:q+'p',ext:!r.audio?suffix(r.url):undefined,bytes:!r.audio?Number(r.size)||0:0});
      }
      const playing=!album&&!preview&&!stream&&v.videoWidth&&v.videoHeight?Math.min(v.videoWidth,v.videoHeight):0;
      const current=sizes.find(r=>r.side===playing);
      const adaptive=!!(playing&&['ready','loading'].includes(ytStatus?.reason));
      if(adaptive||['dy','tt'].includes(id)&&playing&&atStart.startsWith('blob:')&&rows.workId&&sizes.length){
        if(!current)sizes.push({side:playing,label:v.videoWidth+' × '+v.videoHeight,playing:true});
        else current.playing=true;
      }
      const choice=await action.choose({name:file,sizes,ext:!sizes.length?suffix(atStart):undefined,adaptive,buffered:adaptive&&ytStatus.reason==='ready',current:playing?v.videoWidth+' × '+v.videoHeight:'',
        defaults:{format:opts.format,quality:opts.quality},
        album:album?data.album.length||1:0,motion:album&&data.album.some(a=>a.motion?.length)});
      signal.throwIfAborted();
      opts={...opts,...choice,playing:sizes.some(r=>r.side===choice.quality&&r.playing)};
      file=SZprefs.filename({pattern:'{标题}'},{title:choice.name});
      data.part=choice.part;
    }
    if((image&&!coverVideo) || (data.album.length && !data.visibleOnly && ['dy','tt','red'].includes(id)&&
        !(id==='red'&&(rows.length||data.rows.length||data.videoCover)))){
      await choose(true);
      return SZalbum.save(data,file,signal,update,(blob,title,ext)=>save(blob,title,ext,opts.folder,token,signal));
    }
    // Infinite duration while a MediaSource is being initialized is common for on-demand notes.
    if(v.duration===Infinity && id!=='red' && !rows.length && !data.rows.length && !/^https?:/.test(atStart))
      throw problem('播放器尚未提供点播文件，暂不支持直播',true);
    if(id==='yt' && rows.restricted && !rows.length && !v.readyState)throw problem('YouTube 暂时无法播放此视频，请先确认能正常播放',true);
    const finish=async(blob,ext)=>{
      if(opts.format==='m4a'&&ext!=='m4a'||(opts.format==='mp4'&&ext!=='mp4')){
        update(opts.format==='m4a'?'正在提取音轨':'正在封装 MP4');
        const {convertFile}=await import(chrome.runtime.getURL('hls.js'));
        blob=await convertFile(blob,opts.format,signal);
        ext=opts.format;
      }
      check();
      await save(blob,file,ext,opts.folder,token,signal);
      return '已发起下载 · '+ext.toUpperCase();
    };
    const posterAtStart=id==='x'?v.poster:'';
    const posterKey=posterAtStart.match(/^https:\/\/pbs\.twimg\.com\/(amplify_video|ext_tw_video)_thumb\/(\d{6,})\//);
    for(const item of data.rows){
      const url=SZsources.allowed(item?.url),audio=SZsources.allowed(item?.audio);
      if(!url || (item.audio&&!audio) || rows.some(r=>r.url===url))continue;
      rows.push({url,audio,width:+item.width||0,height:+item.height||0,duration:+item.duration||0,associated:true});
    }
    if(id==='x'&&data.mediaKey)for(let i=rows.length-1;i>=0;i--){
      const u=new URL(rows[i].url);
      if(u.hostname==='video.twimg.com'&&!u.pathname.includes('/'+data.mediaKey+'/')&&!u.pathname.includes('/'+data.mediaKey+'.'))rows.splice(i,1);
    }
    const ksEmpty=id==='ks' && !atStart;
    if(ksEmpty && !(rows.workId && rows.duration && rows.length))throw problem('请等待快手加载这条作品的播放信息',true);
    const fullNote=stream||coverVideo||!!(redPreview&&(data.fullVideo||data.rows.length));
    const origin=captured||v;
    const refDuration=fullNote?(id==='dy'?rows.duration:data.duration):Number.isFinite(origin.duration)&&origin.duration>0?origin.duration:rows.duration||data.duration;
    const geometry={videoWidth:fullNote?0:origin.videoWidth,videoHeight:fullNote?0:origin.videoHeight};
    const base=fullNote?[]:captured?.base||candidates(v,data.mediaKey);
    const playlist=fullNote||atStart.startsWith('blob:') || !atStart;
    await choose();
    SZprefs.sort(rows,opts.quality);
    const sources=opts.exact?rows.filter(r=>side(r)===opts.quality):
      playlist || opts.quality || ['x','bili','yt','tt'].includes(id)?[...rows,...base]:[...base,...rows];
    if(opts.exact&&Math.min(geometry.videoWidth,geometry.videoHeight)===opts.quality)
      sources.push(...base.filter(r=>r.primary&&!r.url.startsWith('blob:')));
    if(playlist && rows.length)for(let i=sources.length-1;i>=0;i--)if(sources[i].url.startsWith('blob:'))sources.splice(i,1);
    const attempted=new Set();
    const needsAudio=!!v.webkitAudioDecodedByteCount||(['ig','fb'].includes(id)&&rows.some(r=>r.audio));
    let missed=false,refreshed=false;
    function check(){
      signal.throwIfAborted();
      if(id==='yt'&&(ytStart!==SZtracks.videoId()||!SZsite.usable(v)))throw problem('视频已切换，请重新点击下载',true);
      if(id==='red'&&stream&&!preview&&SZalbum.inspect(v).workId!==data.workId)throw problem('笔记已切换，请重新点击下载',true);
      if(id==='dy'&&stream&&SZsources.resolve(v).workId!==rows.workId)throw problem('作品已切换，请重新点击下载',true);
      if(ksEmpty && location.pathname.split('/')[2]!==rows.workId)throw problem('快手作品已切换，请重新点击下载',true);
      if(!captured&&!(preview && (fullNote||!v.isConnected || !raw(v))) && (!v.isConnected || raw(v)!==atStart || v.srcObject!==handle || (posterAtStart && v.poster!==posterAtStart))) throw problem('视频已切换，请重新点击下载',true);
      if(locked(v)) throw problem('此视频受保护，无法保存',true);
    }
    let reason,unavailable=false,localTried=false;
    const playingSide=()=>Math.min(v.videoWidth,v.videoHeight);
    const localAllowed=()=>!opts.exact||playingSide()===opts.quality;
    async function fromPlayer(){
      check();
      update('正在核对播放器分段');
      const out=await SZtracks.read(v,rows.workId||data.workId||ytStart,signal,update,check,opts.format);
      if(!out)return;
      check();
      const label=v.videoHeight&&opts.format!=='m4a'?' · '+v.videoWidth+' × '+v.videoHeight:'';
      return (await finish(out.blob,out.ext))+label;
    }
    // If the chosen quality is already complete, don't download it again.
    const preferred=opts.exact?opts.quality:side(sources[0]||{});
    const cached=ytKey&&localAllowed()&&(!preferred||playingSide()===preferred||(!opts.quality&&playingSide()>preferred))&&ytBuffer();
    if(cached?.reason==='ready'&&cached.verified){
      try{
        localTried=true;
        const done=await fromPlayer();
        if(done)return done;
      }catch(err){
        check();
        if(err.stop||!sources.some(s=>!s.url.startsWith('blob:')))throw err;
        reason=err.display?err.message:'缓存合并失败';
      }
    }
    // Observed resources are consulted only after the selected player's own sources.
    for(let i=0;i<=sources.length;i++){
      check();
      if(i===sources.length){
        if((!playlist && !['x','tt','dy'].includes(id)) || missed || fullNote) break;
        if(!captured&&id==='dy'&&!refreshed){
          refreshed=true;
          // A feed may replace an expired CDN URL while the transfer is starting.
          // Consult only the still-selected work and never retry a rejected URL.
          const latest=SZsources.resolve(v);
          const firstId=rows.workId||data.workId;
          if(firstId&&latest.workId===firstId)
            sources.push(...SZprefs.sort(latest.filter(r=>!attempted.has(r.url)&&(!opts.exact||side(r)===opts.quality)),opts.quality));
        }
        if(i!==sources.length){i--;continue;}
        missed=true;
        if(id==='tt'&&data.link&&!fetchedDetail){
          update('正在核对作品详情页提供的地址');
          await SZalbum.detail(data,signal);
          check();
          const more=data.rows.map(r=>({...r,url:SZsources.allowed(r.url),associated:true})).filter(r=>r.url&&!attempted.has(r.url)&&(!opts.exact||side(r)===opts.quality));
          sources.push(...SZprefs.sort(more,opts.quality));
        }
        if(id==='x' && location.hostname!=='platform.twitter.com'){
          const article=v.closest('article,[data-testid=tweet]');
          const post=article?.querySelector('time')?.closest('a')?.pathname.match(/\/status\/(\d+)/)?.[1] ||
            article?.querySelector('a[href*="/status/"][href*="/video/"]')?.pathname.match(/\/status\/(\d+)/)?.[1] ||
            data.workId || (document.querySelectorAll('video').length===1 && location.pathname.match(/\/status\/(\d+)/)?.[1]);
          if(post && /^\d{9,23}$/.test(post) && (data.mediaKey||!article||article.querySelectorAll('video').length===1)){
            update('正在核对 X 官方嵌入播放器');
            const found=await chrome.runtime.sendMessage({type:'sz-embed',post,key:data.mediaKey||posterKey?.[2]||''}).catch(()=>null);
            check();
            if(found?.rows?.length){
              const resolved=found.rows.filter(r=>!attempted.has(r.url)&&/^https:\/\/video\.twimg\.com\/(?:amplify_video|ext_tw_video|tweet_video)\/[\w-]+\/vid\/(?:[a-z0-9]+\/)?\d+x\d+\/[^/?]+\.mp4(?:\?|$)/i.test(r.url))
                .map(r=>({url:r.url,width:+r.width||0,height:+r.height||0,associated:true})).filter(r=>!opts.exact||side(r)===opts.quality);
              if(resolved.length){
                data.mediaKey||=found.mediaKey;sources.push(...SZprefs.sort(resolved,opts.quality));
              }
            }
          }
        }
        if(i===sources.length){
          if(captured&&(!v.isConnected||raw(v)!==atStart)||preview&&!v.isConnected)break;
          if(!localTried&&(['yt','red'].includes(id)||['dy','tt'].includes(id)&&(unavailable||opts.playing)&&!!(rows.workId||data.workId)) && atStart.startsWith('blob:') && !image &&
              (!opts.exact||Math.min(v.videoWidth,v.videoHeight)===opts.quality)&&
              (id!=='yt'||(rows.workId||ytStart)&&(!rows.duration||Math.abs(rows.duration-v.duration)<1.6))){
            const done=await fromPlayer();
            if(done)return done;
          }
          // A playlist found elsewhere in a YouTube tab can belong to the next Short.
          if(captured||id==='yt'||opts.exact||id==='dy'&&(unavailable||!playlist))break;
          update('正在核对当前视频的媒体资源');
          const extra=await SZsources.discover(v,signal,attempted);
          check();
          if(!extra.length) break;
          sources.push(...extra);
        }
      }
      const {url,primary,associated,audio,backupAudio,size,width,height,discovered}=sources[i];
      const reference={...geometry,duration:fullNote?sources[i].duration||refDuration:refDuration};
      if(attempted.has(url))continue;
      attempted.add(url);
      const object=url.startsWith('blob:');
      // X can preload a timeline two 3 s segments shorter than the full MP4.
      // Accept that tail only for a complete variant with the exact same poster ID.
      const extra=playlist && associated && id==='x' && (posterKey?.[2]||data.mediaKey) &&
        url.includes('/'+(posterKey?.[2]||data.mediaKey)+'/vid/') &&
        /\/vid\/(?:[a-z0-9]+\/)?\d+x\d+\/[^/?]+\.mp4(?:\?|$)/i.test(url)?6.5:0;
      const direct=(primary||associated) && !object && !audio && (v.readyState>=1||fullNote) && !/\.(?:m3u8|mpd)(?:$|\?)/i.test(url);
      const label=height>0?' · '+Math.min(width||height,height)+'p':'';
      const native=async()=>{
        if(opts.format!=='source')throw problem('该地址只能直接保存，请在设置中选择原格式');
        if(!primary && !discovered && !await SZsources.probe(url,reference,signal,false,extra))throw problem('播放地址与当前视频不匹配');
        check();
        return await sendBrowser(url,file,token,signal,opts.folder);
      };
      try{
        if(audio){
          if(opts.format==='m4a'){
            const sounds=[...new Set([audio,...(backupAudio||[])])].filter(s=>!attempted.has(s));
            if(!sounds.length)continue;
            sounds.forEach(s=>attempted.add(s));
            update('正在下载独立音轨');
            const {audioFile}=await import(chrome.runtime.getURL('hls.js'));
            return await finish(await audioFile(sounds,signal,refDuration),'m4a');
          }
          update('正在下载独立音轨和视频'+label);
          const {joinTracks}=await import(chrome.runtime.getURL('hls.js'));
          const joined=await joinTracks(url,audio,signal,update,refDuration,backupAudio);
          check();
          return (await finish(joined,'mp4'))+label;
        }
        if(associated)update((id==='yt'?'正在请求视频文件':'已解析播放地址')+label);
        let res;
        try {
          res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),credentials:'same-origin'});
        }catch(err){
          check();
          if(direct && err.name==='TypeError') return await native();
          if(object) continue; // MediaSource object URLs cannot be fetched as files.
          throw problem('当前页面无法读取视频源');
        }
        check();
        if(!res.ok || !res.body){unavailable||=res.status===403;throw problem('视频源暂不可用，请刷新页面重试');}
        const mime=res.headers.get('Content-Type') || '';
        const length=Number(res.headers.get('Content-Length'));
        const range=res.headers.get('Content-Range');
        if(res.status===206 && (!length || range!=='bytes 0-'+(length-1)+'/'+length)) throw problem('该地址只包含部分片段');
        if(/^(audio\/|image\/|text\/html|application\/(?:json|pdf))/i.test(mime)) throw problem('该地址没有返回视频文件');
        if(length>cap){
          await res.body.cancel();
          if(direct && /^video\/(mp4|webm|quicktime|x-matroska)/i.test(mime)) return await native();
          throw problem('该文件超出浏览器内合并上限');
        }
        const reader=res.body.getReader(), parts=[];
        let total=0, last=0;
        while(true){
          const {done,value}=await reader.read();
          if(done) break;
          total+=value.length;
          if(total>cap){
            await reader.cancel();
            if(direct && /^video\/(mp4|webm|quicktime|x-matroska)/i.test(mime)) return await native();
            throw problem('文件超过 256 MB');
          }
          parts.push(value);
          if(performance.now()-last>220){
            last=performance.now();
            update(length?'下载中'+label+' · '+Math.min(99,Math.floor(100*total/length))+'%':'下载中 '+(total/1048576).toFixed(1)+' MB');
          }
        }
        check();
        if(!total || (size && size!==total) || (length && !res.headers.get('Content-Encoding') && length!==total)) throw problem('视频文件不完整');
        const blob=new Blob(parts,{type:mime});
        const head=new Uint8Array(await blob.slice(0,512).arrayBuffer());
        const text=new TextDecoder().decode(head).trimStart();
        const dash=/^(?:<\?xml[^>]*>\s*)?<MPD[\s>]/i.test(text);
        if(text.startsWith('#EXTM3U') || dash){
          update('正在读取播放列表');
          const {merge}=await import(chrome.runtime.getURL('hls.js'));
          const video=await merge(res.url||url,new Uint8Array(await blob.arrayBuffer()),dash,signal,update,refDuration);
          check();
          return await finish(video,'mp4');
        }
        const ext=format(head);
        if(!ext) throw problem('没有识别出完整的视频文件');
        if(!primary||opts.exact||id==='dy'){
          const tmp=URL.createObjectURL(blob);
          try{
            if(!await SZsources.probe(tmp,reference,signal,false,extra))throw problem('文件和当前视频的时长或画幅不一致');
          }finally{URL.revokeObjectURL(tmp);}
          if((associated || needsAudio) && ['mp4','webm','mov','mkv'].includes(ext)){
            const {checkFile}=await import(chrome.runtime.getURL('hls.js'));
            await checkFile(blob,needsAudio,reference.duration,extra);
          }
        }
        check();
        return (await finish(blob,ext))+(opts.format==='m4a'?'':label);
      }catch(e){
        check();
        if(e.stop) throw e;
        unavailable||=e.http===403;
        reason=e.display?e.message:'文件读取或合并失败';
      }
    }
    if(unavailable){
      const key=rows.workId||data.workId;
      if(id==='yt'){
        if(opts.exact&&!localAllowed()&&['loading','ready'].includes(ytBuffer()?.reason))
          throw problem('YouTube 拒绝了 '+opts.quality+'p 请求（403），请改选自动或当前播放画质');
        throw problem('YouTube 拒绝了文件请求（403），播放器也没有可合并的完整分段');
      }
      const msg=opts.exact?opts.quality+'p 地址暂不可用（403）':'当前播放地址暂不可用（403）';
      if(id==='dy'&&/^\d{8,24}$/.test(key)&&location.pathname!=='/video/'+key)
        throw Object.assign(problem(msg+'，可从作品页重新解析'),{detailId:key});
      throw problem(name+' '+msg+'，请刷新或切换画质');
    }
    const hints={yt:'当前视频没有完整地址，也未取得可合并分段，请刷新视频页后重试',x:'未解析到这条帖子的媒体地址，请等画面加载后重试',red:'未解析到当前笔记的图片或点播地址'};
    throw problem(reason || hints[id] || '未解析到匹配的视频源，请打开这条作品的详情页再试');
  }

  globalThis.SZmedia={download,raw,locked,format,preview};
})();
