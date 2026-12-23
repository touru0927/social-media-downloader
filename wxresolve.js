(()=>{
  const limit=256*1024*1024;
  const fail=(message,reason='stop')=>{throw Object.assign(new Error(message),{display:true,reason})};
  const plain=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,220):'';
  const {protectedMedia}=SZwx;
  const restricted='这条作品使用了受保护的媒体，无法直接保存。';
  const unavailable='微信只提供了作品信息，未返回可下载的视频。';
  function identify(info){
    if(protectedMedia(info)||protectedMedia(info?.videoInfo))fail(restricted);
    if(info?.isLive)fail('暂不支持直播。');
    const media=info?.objectDesc?.media;
    const item=Array.isArray(media)&&media.length===1?media[0]:null;
    if(protectedMedia(item))fail(restricted);
    return [info?.originVideoUrl,info?.videoUrl,info?.videoInfo?.url,item?.url].map(s=>SZwx.media(s)).find(Boolean);
  }
  async function fetchInfo(url,signal,data){
    const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(13000)]),
      credentials:'include',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
      ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
    if(res.status===401||res.status===403)fail('微信未授权当前浏览器读取这条作品。',res.status===401?'auth':'denied');
    if(!res.ok)fail('无法读取作品信息，请确认分享链接有效。','unavailable');
    const reader=res.body.getReader(),decoder=new TextDecoder();
    let text='',size=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)return text+decoder.decode();
      if((size+=value.length)>3*1024*1024){await reader.cancel();fail('作品信息响应过大。')}
      text+=decoder.decode(value,{stream:true});
    }
  }
  async function parseYuanbao(id,signal){
    const reject=text=>fail(text,'yuanbao');
    const site=await chrome.runtime.sendMessage({type:'wx-site',task:active.id}).catch(()=>undefined);
    signal.throwIfAborted();
    if(site===undefined||site?.account==='interrupted')reject('与元宝网页的连接已中断。请刷新元宝网页后再试。');
    if(site?.account==='out')reject('元宝网页显示未登录。请在该页面登录后再点「解析下载」。');
    if(site?.account==='unknown')reject('未能确认元宝登录状态。请刷新元宝网页，等账号显示后再试。');
    const denied=code=>{
      const status=code?'错误码 403':'HTTP 403';
      if(site)reject('元宝网页显示已登录，但解析服务拒绝了请求（'+status+'）。暂时无法获取视频。');
      reject('元宝拒绝了扩展后台的解析请求（'+status+'）。请在同一浏览器打开元宝，确认登录状态。');
    };
    const invalid=()=>reject(site?'元宝网页显示已登录，但解析服务未授权（401）。请刷新元宝网页确认登录状态。':
      '元宝未授权这次解析（401）。请在同一浏览器登录元宝后再试。');
    let result;
    if(site){
      if(site.status===403)denied(false);
      if(site.status===401)invalid();
      if(site.status!==200)reject('元宝网页未能完成解析，请稍后再试。');
      result=site;
    }else try{
      result=SZwx.yuanbao(JSON.parse(await fetchInfo('https://yuanbao.tencent.com/api/weixin/get_parse_result',signal,
        {type:'video_channel_url',url:'https://weixin.qq.com/sph/'+id,scene:1})));
    }catch(e){
      signal.throwIfAborted();
      if(e.reason==='auth')invalid();
      if(e.reason==='denied')denied(false);
      reject('暂时无法连接腾讯元宝。');
    }
    if(Number(result?.code)===401)invalid();
    if(Number(result?.code)===403)denied(true);
    if(Number(result?.code||0)||!result?.data)fail('元宝未能解析该短链，请确认登录状态和链接有效性。');
    const data=result.data,source=identify(data);
    if(source)return {title:plain(data.desc),author:plain(data.author),media:source,id};
    if(data.preview)fail('元宝只返回了预览页，未返回视频。请粘贴视频直链。');
    fail('元宝未返回可下载的视频。请确认分享的是单条视频。');
  }
  async function webPage(url,signal,quality){
    const text=await fetchInfo(url,signal);
    if(text.trim().startsWith('{')){
      const json=JSON.parse(text),feed=json?.data?.feedInfo||json.feedInfo||json;
      return {media:identify(feed),title:plain(feed.description||feed.title),author:plain(json.data?.authorInfo?.nickname)};
    }
    // Template content remains inert. No external script, image or player is mounted.
    const template=document.createElement('template');template.innerHTML=text;
    const doc=template.content,attr=q=>doc.querySelector(q)?.getAttribute('content');
    const title=plain(attr('meta[property="og:title"]')||doc.querySelector('title')?.textContent);
    const author=plain(attr('meta[name="author"]'));
    const videos=doc.querySelectorAll('video');
    if(videos.length>1)fail('链接中有多个播放器，请粘贴单条作品链接。');
    const rows=[];
    const add=(path,h=0)=>{
      const src=SZwx.media(path,url);
      if(src)rows.push({url:src,height:parseInt(h,10)||0});
    };
    for(const s of doc.querySelectorAll('video[src],video source[src]'))add(s.getAttribute('src'),s.getAttribute('height')||s.getAttribute('data-height'));
    if(!rows.length)add(attr('meta[property="og:video:secure_url"],meta[property="og:video:url"],meta[property="og:video"]'));
    if(!rows.length)for(const s of doc.querySelectorAll('script[type="application/ld+json"]')){
      let data;try{data=JSON.parse(s.textContent)}catch{continue}
      if(data?.['@type']==='VideoObject'&&!protectedMedia(data))add(data.contentUrl);
    }
    return {media:SZprefs.sort(rows,quality)[0]?.url,title,author};
  }
  async function resolve(input,options,signal,report){
    const url=new URL(input),id=SZwx.short(input);
    if(SZwx.media(input))return {media:input,title:plain(url.searchParams.get('title'))||'视频号作品',id:''};
    if(id){
      await report('正在通过腾讯元宝解析…');
      return parseYuanbao(id,signal);
    }
    // Only user-supplied full page links use the ordinary page reader.
    return webPage(input,signal,options.quality);
  }
  async function download(q,signal){
    const send=(type,patch)=>chrome.runtime.sendMessage({type,task:q.task,...patch});
    const report=async(text,title)=>{if(!await send('wx-progress',{text,title}))fail('已取消')};
    await report('正在读取作品信息…');
    const info=await resolve(q.url,q.options,signal,report);
    const src=SZwx.media(info.media);
    if(!src)fail(unavailable);
    const title=info.title&&info.title!=='视频号'?info.title:'视频号作品'+(info.id?' '+info.id:'');
    const name=SZprefs.filename(q.options,{...info,title,platform:'视频号'});
    await report('正在下载…',title);
    const res=await fetch(src,{signal:AbortSignal.any([signal,AbortSignal.timeout(180000)]),redirect:'error',credentials:'include',cache:'no-store',referrerPolicy:'no-referrer'});
    if(res.status===401||res.status===403)fail('视频文件服务器拒绝了下载（'+res.status+'）。请使用有效的视频直链。');
    if(!res.ok||res.status===206||!res.body)fail('视频地址已失效或未获访问授权。');
    const type=res.headers.get('content-type')||'',size=Number(res.headers.get('content-length'));
    if(/^(text|audio|image)\/|json|xml|mpegurl/i.test(type))fail('链接没有返回视频文件。');
    const tooBig='视频超过 256 MB，当前粘贴下载暂不支持。';
    if(size>limit)fail(tooBig);
    const stream=res.body.getReader(),parts=[];
    let bytes=0,last=0,checked=false,ext='mp4';
    for(;;){
      const {value,done}=await stream.read();
      if(done)break;
      parts.push(value);bytes+=value.byteLength;
      if(bytes>limit){await stream.cancel();fail(tooBig)}
      if(!checked&&bytes>=12){
        const head=new Uint8Array(await new Blob(parts).slice(0,12).arrayBuffer());
        if(head[0]===26&&head[1]===69&&head[2]===223&&head[3]===163)ext='webm';
        else if(String.fromCharCode(...head.slice(4,8))!=='ftyp'){await stream.cancel();fail('未收到可播放的原始视频，已停止保存。')}
        else if(type.includes('quicktime'))ext='mov';
        checked=true;
      }
      if(Date.now()-last>480){
        await report('正在下载 '+(size?Math.floor(bytes*100/size)+'%':(bytes/1048576).toFixed(1)+' MB'));
        last=Date.now();
      }
    }
    if(!checked)fail('返回的视频不完整。');
    signal.throwIfAborted();
    await report('正在校验视频…');
    const tools=await import('./hls.js');
    let file=new Blob(parts,{type:ext==='webm'?'video/webm':ext==='mov'?'video/quicktime':'video/mp4'});
    parts.length=0;
    try{await tools.checkFile(file,false,0)}catch{fail('视频格式无效或受保护，未保存文件。')}
    if(q.options.format==='m4a'||q.options.format==='mp4'&&ext!=='mp4'){
      ext=q.options.format;await report('正在转换格式…');
      file=await tools.convertFile(file,ext,signal);
    }
    signal.throwIfAborted();
    await report('正在保存…');
    const link=URL.createObjectURL(file);
    try{
      if(!await send('wx-save',{url:link,file:name+'.'+ext,folder:q.options.folder}))fail('未能保存文件或下载已取消。');
      return {saved:true};
    }finally{URL.revokeObjectURL(link)}
  }
  let active;
  chrome.runtime.onMessage.addListener((q,s,reply)=>{
    if(s.id!==chrome.runtime.id||s.tab||s.url!==chrome.runtime.getURL('worker.js'))return;
    if(q.type==='wx-cancel'&&q.task===active?.id){active.controller.abort();return}
    if(q.type!=='wx-resolve'||active||SZwx.parse(q.url)!==q.url)return;
    const controller=new AbortController();active={controller,id:q.task};
    download(q,controller.signal).then(reply,e=>reply({reason:e.reason,error:controller.signal.aborted?'已取消':e.display?e.message:
      e.name==='TimeoutError'?'请求超时，请稍后重试。':'未能读取视频号内容，请检查链接或网络连接。'})).finally(()=>active=null);
    return true;
  });
})();
