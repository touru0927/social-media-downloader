(()=>{
  const id=SZsite.id;
  if(!['yt','red','dy','tt'].includes(id))return;
  const error=text=>Object.assign(new Error(text),{display:true,stop:true});
  const enable=on=>document.dispatchEvent(new CustomEvent('suizhen:buffer-setting',{detail:on?'on':'off'}));
  const videoId=()=>location.pathname==='/watch'?new URL(location.href).searchParams.get('v'):
    location.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1];
  function snapshot(v,key,statusOnly=false){
    const files=[];
    let state;
    const onState=e=>{if(typeof e.detail==='string'&&e.detail.length<512)try{state=JSON.parse(e.detail)}catch{}};
    const onFile=e=>{if(files.length<12 && e.detail instanceof Blob)files.push(e.detail)};
    v.addEventListener('suizhen:buffer-state',onState);
    v.addEventListener('suizhen:buffer-track',onFile);
    try{v.dispatchEvent(new CustomEvent(statusOnly?'suizhen:check-buffer':'suizhen:query-buffer',{detail:String(key||'')}));}
    finally{
      v.removeEventListener('suizhen:buffer-state',onState);
      v.removeEventListener('suizhen:buffer-track',onFile);
    }
    return {state,files};
  }
  const status=(v,key)=>snapshot(v,key,true).state;
  function wait(signal){
    return new Promise((resolve,reject)=>{
      const stop=()=>{clearTimeout(t);reject(signal.reason)};
      const t=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve()},240);
      signal.addEventListener('abort',stop,{once:true});
    });
  }
  const errors={
    protected:'此视频受保护，无法保存',
    different:'视频已切换，请重新点击下载',
    start:'缺少视频开头的分段，请刷新页面后重试',
    ad:'请在广告结束、正片加载后再试',
    gap:'分段之间有缺口，请刷新后等待视频连续加载',
    limit:'视频分段超过本地暂存上限，请降低播放画质后刷新',
    broken:'播放器报告分段错误，请刷新页面后重试',
    unsupported:'当前播放器的分段格式暂不支持',
    unknown:'播放器尚未提供点播时长，请等画面加载后重试'
  };
  async function read(v,key,signal,update,check,format){
    let size=0,last=performance.now(),previous='';
    while(true){
      check();
      const {state,files}=snapshot(v,key);
      if(!state||state.reason==='missing')return null;
      if(state.reason==='ready'){
        const bytes=files.reduce((n,f)=>n+f.size,0);
        if(!files.length||files.length!==state.count||!bytes||bytes!==state.bytes||bytes>256*1048576)
          throw error('未能读取完整音画分段，请刷新后重试');
        update('正在核对音画分段');
        const {assemble,convertFile}=await import(chrome.runtime.getURL('hls.js'));
        check();
        if(id==='yt'&&files.length>2&&files.at(-1).type.startsWith('audio/')){
          const {joinAudio}=await import(chrome.runtime.getURL('hls.js'));
          update('正在衔接切换前后的音轨');
          try{files[1]=await joinAudio(files.pop(),files[1],signal,v.duration);}
          catch(e){check();throw error(e.display?e.message:'切换时音轨不连续，请固定播放画质后刷新重试');}
          check();
        }
        if(format==='m4a'&&files[1]?.type.startsWith('audio/')){
          update('正在提取原始音轨');
          return {blob:await convertFile(files[1],'m4a',signal,v.duration),ext:'m4a'};
        }
        try{return await assemble(files.slice(0,2),signal,update,v.duration,id==='yt'||!!v.webkitAudioDecodedByteCount,format);}
        catch(e){
          check();
          if(id==='yt'&&state.changed&&files.length>2){
            const {stitch}=await import(chrome.runtime.getURL('hls.js'));
            try{return await stitch(files,signal,update,v.duration,format);}
            catch(reason){
              check();
              if(reason.display)throw error(reason.message+'，请固定播放画质后刷新重试');
            }
          }
          if(state.changed)throw error('视频中途换过画质，请固定播放画质并刷新后重试');
          throw e.display?e:error('当前音画分段无法完整合并，请固定播放画质并刷新后重试');
        }
      }
      if(state.reason!=='loading')throw error(errors[state.reason]||'当前分段无法读取');
      if(size!==state.bytes){size=state.bytes;last=performance.now();}
      const time=Math.floor(state.end)+' / '+Math.max(1,Math.round(state.full))+' 秒';
      if(state.ended||performance.now()-last>30000)throw error('仅加载 '+time+'，分段不完整，未保存文件');
      const message=id==='yt'?(v.paused?'已暂停，请继续播放':'等待播放器缓冲')+' · '+time+'，请勿切换视频':
        (v.paused?'等待播放器加载后续分段 · ':'正在解析原始分段 · ')+time;
      if(previous!==message){previous=message;update(message)}
      await wait(signal);
    }
  }
  globalThis.SZtracks={enable,read,videoId,status};
})();
