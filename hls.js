// Imported only on demand. All requests run with the page's normal CORS restrictions.
const modulePath=path=>location.protocol==='chrome-extension:'?new URL(path,location.href).href:chrome.runtime.getURL(path);
const { Input, Output, Conversion, BufferSource, BlobSource, CustomPathedSource, BufferTarget,
  VideoSampleSink, VideoSampleSource, EncodedAudioPacketSource, EncodedPacketSink, QUALITY_HIGH,
  Mp4OutputFormat, WebMOutputFormat, HLS_FORMATS, MP4, WEBM, MATROSKA, QTFF } = await import(modulePath('vendor/mediabunny.min.mjs'));
const {parseDash,HlsParser}=await import(modulePath('vendor/playlists.mjs'));

const limit=256*1024*1024;
const error=(message,stop=false)=>Object.assign(new Error(message),{display:true,stop});
export async function checkFile(blob,needsAudio,expected,extra=0){
  const input=new Input({source:new BlobSource(blob),formats:[MP4,WEBM,MATROSKA,QTFF].filter(Boolean)});
  try{
    const video=await input.getPrimaryVideoTrack();
    if(!video)throw error('地址只有音轨，已跳过');
    if(needsAudio && !await input.getPrimaryAudioTrack())throw error('该画面缺少配套音轨');
    const d=await video.getDurationFromMetadata();
    const mismatch=seconds=>!Number.isFinite(seconds)||Math.abs(seconds-expected)>Math.max(1,expected*.01)+(seconds>expected?extra:0);
    if(d>0&&expected>0&&mismatch(d)){
      // A fragmented file's header can refer to a different edit. The actual
      // packet timeline must still match the selected rendition.
      const time=await video.computeDuration();
      if(!(time>0)||mismatch(time))throw error('视频时长不匹配');
    }
  }finally{input.dispose();}
}
export async function convertFile(blob,format,signal,expected=0){
  const input=new Input({source:new BlobSource(blob),formats:[MP4,WEBM,MATROSKA,QTFF].filter(Boolean)});
  const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
  const audioOnly=format==='m4a';
  let job;
  const abort=()=>job?.cancel().catch(()=>{});
  signal.addEventListener('abort',abort,{once:true});
  try{
    const sound=await input.getPrimaryAudioTrack();
    if(audioOnly&&!sound)throw error('视频没有音轨，无法提取 M4A',true);
    if(audioOnly&&expected>0)await verifyTimeline(input,1,true,expected,true);
    job=await Conversion.init({input,output,tracks:'primary',showWarnings:false,
      ...(audioOnly?{video:{discard:true},audio:{codec:'aac'}}:{})});
    if(!job.isValid||(!audioOnly&&!job.utilizedTracks.some(t=>t.isVideoTrack()))||
      (sound&&!job.utilizedTracks.some(t=>t.isAudioTrack())))throw error('当前编码无法导出所选格式，请选择原格式',true);
    signal.throwIfAborted();await job.execute();signal.throwIfAborted();
    if(!target.buffer?.byteLength)throw error('转换结果为空',true);
    return new Blob([target.buffer],{type:audioOnly?'audio/mp4':'video/mp4'});
  }finally{signal.removeEventListener('abort',abort);input.dispose();}
}
export function joinTracks(video,audio,signal,progress,expected,backups=[]){
  return merge(video,new Uint8Array(),true,signal,progress,expected,[video,{choices:[audio,...backups]}]);
}
export async function audioFile(urls,signal,expected){
  let reason;
  for(const url of urls){
    try{
      const res=await fetch(url,{credentials:'same-origin',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
      if(!res.ok||res.status===206||Number(res.headers.get('Content-Length'))>limit){
        await res.body?.cancel();
        throw Object.assign(error('音轨地址不可用'),{http:res.status});
      }
      const reader=res.body.getReader(),parts=[];
      let length=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if((length+=value.length)>limit){await reader.cancel();throw error('音轨超出合并上限');}
        parts.push(value);
      }
      return await convertFile(new Blob(parts),'m4a',signal,expected);
    }catch(e){signal.throwIfAborted();reason=e;}
  }
  throw reason||error('没有可用的音频地址');
}
function validate(data) {
  const marker=new TextDecoder().decode(data.subarray(0,80)).trimStart();
  if(marker.startsWith('#EXTM3U')){
    if(data.length>4*1024*1024) throw error('播放列表过大');
    const text=new TextDecoder().decode(data);
    if(/#EXT-X-(?:SESSION-)?KEY\s*:/i.test(text)) throw error('不支持加密播放列表',true);
    const parser=new HlsParser();
    parser.push(text);parser.end();
    const {playlists,segments,endList}=parser.manifest;
    if(!playlists?.length && !endList)throw error('只支持已结束的点播列表',true);
    if(!playlists?.length && !segments?.length)throw error('播放列表中没有媒体片段');
    if(/#EXT-X-GAP\b/i.test(text) || segments?.some(s=>s.gap)) throw error('播放列表存在缺失片段');
    if(segments?.some(s=>s.key)) throw error('不支持加密播放列表',true);
  } else if(/^(?:<html|<!doctype html|[{\[])/i.test(marker)) throw error('分段地址没有返回媒体文件');
}
function segmentedDash(xml,base,root){
  // Expand static templates/timelines with Video.js. Keep each track's initialization segment.
  const intervals=[...root.querySelectorAll('SegmentTimeline S')];
  const count=intervals.reduce((n,s)=>n+1+Math.max(0,Number(s.getAttribute('r'))||0),0);
  if(count>16000 || root.querySelectorAll('Representation').length>100)
    throw error('该清单包含过多分段');
  const parsed=parseDash(xml,{manifestUri:base});
  const select=rows=>[...(rows||[])].filter(s=>s.segments?.length).sort((a,b)=>
    (b.attributes?.RESOLUTION?.height||0)-(a.attributes?.RESOLUTION?.height||0) ||
    (b.attributes?.BANDWIDTH||0)-(a.attributes?.BANDWIDTH||0))[0];
  const video=select(parsed.playlists);
  if(!video)throw error('没有可用的视频分段');
  const groups=parsed.mediaGroups?.AUDIO||{};
  const languages=Object.values(groups[video.attributes?.AUDIO]||Object.values(groups)[0]||{});
  const audio=select((languages.find(s=>s.default)||languages[0])?.playlists);
  if(!audio && root.querySelector('[contentType="audio"],[mimeType^="audio/"]')) throw error('没有可用的配套音频分段');
  return [video,audio].filter(Boolean).map(track=>{
    if(track.segments.length>5000 || track.segments.some(s=>s.key || s.byterange || s.map?.byterange || !s.resolvedUri))
      throw error('不支持此分段布局');
    const init=track.segments[0].map?.resolvedUri;
    if(!init || track.segments.some(s=>s.map?.resolvedUri!==init))throw error('缺少统一的初始化片段');
    return {parts:[init,...track.segments.map(s=>s.resolvedUri)]};
  });
}
function dashSources(data,base){
  if(data.length>4*1024*1024) throw error('清单过大');
  const text=new TextDecoder().decode(data);
  if(/<!DOCTYPE/i.test(text))throw error('不支持带有 DTD 的清单');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  const root=xml.documentElement;
  if(root.localName!=='MPD') throw error('无法读取 DASH 清单');
  if(root.getAttribute('type')==='dynamic') throw error('不支持直播清单',true);
  if(xml.getElementsByTagNameNS('*','ContentProtection').length) throw error('不支持受保护的 DASH 视频',true);
  if(xml.querySelectorAll('Period').length!==1)throw error('暂不支持多段时间线');
  if(xml.querySelector('SegmentList,SegmentTemplate'))return segmentedDash(text,base,root);
  const streams=[...xml.querySelectorAll('Representation')].map(rep=>{
    let url=base, kind='', hasUrl=false;
    for(const node of [root,rep.parentElement.parentElement,rep.parentElement,rep]){
      kind=node.getAttribute('contentType') || node.getAttribute('mimeType')?.split('/')[0] || kind;
      const part=[...node.children].find(c=>c.localName==='BaseURL')?.textContent?.trim();
      if(part){url=new URL(part,url).href;hasUrl=true;}
    }
    return {url:hasUrl?url:null,kind,rate:Number(rep.getAttribute('bandwidth'))||0};
  }).sort((a,b)=>b.rate-a.rate);
  const video=streams.find(s=>s.kind==='video'),audio=streams.find(s=>s.kind==='audio');
  if(!video?.url || (audio && !audio.url)) throw error('清单中没有完整的音视频文件');
  return audio && audio.url!==video.url?[video.url,audio.url]:[video.url];
}
export async function assemble(files,signal,progress,expected,needsAudio,format){
  if(!(expected>0&&Number.isFinite(expected)))throw error('请先等待视频加载完成');
  const webm=format==='source'&&files.every(file=>file.type.endsWith('/webm'));
  const blob=await merge('',new Uint8Array(),true,signal,progress,expected,files,{needsAudio,webm});
  return {blob,ext:webm?'webm':'mp4'};
}
// A replacement player may request audio from a few seconds before the switch.
// Join compatible packets at the overlap without decoding or repeating the seam.
export async function joinAudio(prefix,tail,signal,expected){
  const inputs=[prefix,tail].map(file=>new Input({source:new BlobSource(file),formats:[MP4,WEBM]}));
  const target=new BufferTarget(),webm=tail.type==='audio/webm';
  const output=new Output({format:webm?new WebMOutputFormat():new Mp4OutputFormat({fastStart:'in-memory'}),target});
  let done=false;
  try{
    const [a,b]=await Promise.all(inputs.map(i=>i.getPrimaryAudioTrack()));
    if(!a||!b)throw error('分段缺少音轨');
    const [ca,cb]=await Promise.all([a.getDecoderConfig(),b.getDecoderConfig()]);
    const bytes=c=>new Uint8Array(c.description?.buffer||c.description||0,c.description?.byteOffset,c.description?.byteLength);
    if(!ca||!cb||ca.codec!==cb.codec||ca.sampleRate!==cb.sampleRate||ca.numberOfChannels!==cb.numberOfChannels||
      String(bytes(ca))!==String(bytes(cb)))throw error('切换后音轨编码不同，请固定画质再试');
    const source=new EncodedAudioPacketSource(await b.getCodec());
    output.addAudioTrack(source);await output.start();
    let until=0,first=true;
    const seam=await b.getFirstTimestamp();
    for(const track of [a,b]){
      for await(const p of new EncodedPacketSink(track).packets()){
        signal.throwIfAborted();
        if(track===a&&p.timestamp>=seam-.001)break;
        if(p.timestamp<until-.01&&!first)continue;
        if(p.timestamp>until+.055)throw error('音轨不连续，未保存文件');
        await source.add(p,first?{decoderConfig:ca}:undefined);
        first=false;until=p.timestamp+p.duration;
      }
    }
    if(first||Math.abs(until-expected)>.28)throw error('音轨不完整，未保存文件');
    source.close();await output.finalize();done=true;
    if(!target.buffer?.byteLength||target.buffer.byteLength>limit)throw error('音轨合并失败');
    return new Blob([target.buffer],{type:tail.type});
  }finally{
    if(!done)await output.cancel().catch(()=>{});
    for(const input of inputs)input.dispose();
  }
}
// Only when an adaptive change split a single selected video into several
// renditions. Decode the retained file segments offline, preserving timestamps.
export async function stitch(files,signal,progress,expected,format){
  const [tail,sound,...earlier]=files;
  const inputs=[],target=new BufferTarget();
  const webm=format==='source'&&files.every(f=>f.type.endsWith('/webm'));
  const output=new Output({format:webm?new WebMOutputFormat():new Mp4OutputFormat({fastStart:'in-memory'}),target});
  function open(file){
    const input=new Input({source:new BlobSource(file),formats:[MP4,WEBM]});
    inputs.push(input);return input;
  }
  let audio,finished=false;
  const cancel=()=>{audio?.cancel().catch(()=>{});output.cancel().catch(()=>{})};
  try{
    const audioInput=open(sound);
    await verifyTimeline(audioInput,1,true,expected,true);
    const pieces=[];
    for(const file of [...earlier,tail]){
      const track=await open(file).getPrimaryVideoTrack();
      if(!track)throw error('画质切换处缺少画面');
      const start=await track.getFirstTimestamp();
      if(!Number.isFinite(start)||start<-.28)throw error('画质切换处缺少时间戳');
      while(pieces.length&&pieces.at(-1).start>=start)pieces.pop();
      pieces.push({track,start});
    }
    if(pieces.length<2||pieces[0].start>.28)throw error('缺少首段视频');
    const last=pieces.at(-1).track;
    const width=await last.getDisplayWidth(),height=await last.getDisplayHeight();
    if(!width||!height||width*height>3840*2160)throw error('视频尺寸不支持');
    // The encoder checks input frame size *before* applying the target transform.
    const source=new VideoSampleSource({codec:webm?'vp9':'avc',quality:QUALITY_HIGH,
      sizeChangeBehavior:'contain',transform:{width,height,fit:'contain'}});
    output.addVideoTrack(source);
    audio=await Conversion.init({input:audioInput,output,tracks:'primary',video:{discard:true},composable:true,showWarnings:false});
    if(!audio.isValid)throw error('无法保留原音轨');
    signal.throwIfAborted();signal.addEventListener('abort',cancel,{once:true});
    await output.start();
    async function encode(){
      let until=0,pct=-1;
      for(const [index,part] of pieces.entries()){
        // A later init may only decode from its first keyframe. Keep earlier
        // frames until that point instead of cutting at a container timestamp.
        let end=expected;
        if(index+1<pieces.length){
          const next=pieces[index+1];
          for await(const sample of new VideoSampleSink(next.track).samples()){
            end=sample.timestamp;sample.close();break;
          }
        }
        for await(const frame of new VideoSampleSink(part.track).samples()){
          try{
            signal.throwIfAborted();
            if(frame.timestamp>=end-.001)break;
            if(frame.timestamp<until-.02)continue;
            if(frame.timestamp-until>.25)throw error('切换画质时第 '+Math.floor(until)+' 秒附近缺少画面');
            await source.add(frame);
            until=frame.timestamp+frame.duration;
            const n=Math.floor(Math.min(until/expected,1)*100);
            if(n!==pct){pct=n;progress('正在统一视频画质 · '+n+'%');}
          }finally{frame.close();}
        }
      }
      source.close();
    }
    await Promise.all([encode(),audio.execute()]);
    await output.finalize();finished=true;
    if(!target.buffer?.byteLength||target.buffer.byteLength>limit)throw error('文件超过合并上限');
    const ext=webm?'webm':'mp4',blob=new Blob([target.buffer],{type:'video/'+ext});
    await verifyTimeline(open(blob),0,false,expected,true);
    return {blob,ext};
  }finally{
    signal.removeEventListener('abort',cancel);
    if(!finished)cancel();
    for(const input of inputs)input.dispose();
  }
}
async function verifyTimeline(input,index,multiple,expected,needsAudio){
  const v=index===0&&await input.getPrimaryVideoTrack();
  const a=(!multiple||index===1)&&await input.getPrimaryAudioTrack();
  if(!index&&!v)throw error('视频分段缺少画面');
  if((index||(!multiple&&needsAudio))&&!a)throw error('视频分段缺少配套音轨');
  for(const t of [v,a].filter(Boolean)){
    const start=await t.getFirstTimestamp();
    const end=await t.computeDuration();
    if(!Number.isFinite(start)||Math.abs(start)>.28||!Number.isFinite(end)||Math.abs(end-expected)>.38)
      throw error('分段时长与原视频不一致，未保存文件');
  }
}
export async function merge(url,first,isDash,signal,progress,expected,pair=null,local=null) {
  let total=first.byteLength;
  const inputs=[], tasks=[];
  async function readBytes(path){
    signal.throwIfAborted();
    const u=new URL(path);
    if(!/^https?:$/.test(u.protocol) || u.username || u.password) throw error('无效的分段地址');
    const res=await fetch(u,{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),credentials:'same-origin'});
    if(!res.ok)throw Object.assign(error(pair?'画面或音轨地址不可用':'部分分段不可用，请刷新后重试'),{http:res.status});
    if(res.status===206){
      const n=Number(res.headers.get('Content-Length'));
      if(!n || res.headers.get('Content-Range')!=='bytes 0-'+(n-1)+'/'+n)throw error('服务器只返回部分媒体内容');
    }
    if(Number(res.headers.get('Content-Length'))+total>limit) throw error('合并文件超过 256 MB');
    const bytes=new Uint8Array(await res.arrayBuffer());
    total+=bytes.length;
    if(total>limit) throw error('合并文件超过 256 MB');
    validate(bytes);
    return bytes;
  }
  async function read(path){
    if(local&&path instanceof Blob)return new BlobSource(path);
    if(path?.choices){
      let last;
      for(const option of path.choices){
        try{return new BufferSource(await readBytes(option));}
        catch(e){signal.throwIfAborted();if(e.stop)throw e;last=e;}
      }
      throw last;
    }
    if(!path?.parts)return new BufferSource(await readBytes(path));
    const chunks=[];
    for(let i=0;i<path.parts.length;i+=3){
      progress('下载分段 '+(i+1)+' / '+path.parts.length);
      chunks.push(...await Promise.all(path.parts.slice(i,i+3).map(readBytes)));
    }
    return new BlobSource(new Blob(chunks));
  }
  const abort=()=>{for(const job of tasks) job.cancel().catch(()=>{});};
  signal.addEventListener('abort',abort,{once:true});
  try{
    if(isDash){
        const paths=pair||dashSources(first,url);
        const sources=await Promise.all(paths.map(read));
        for(const source of sources)inputs.push(new Input({source,formats:[MP4,WEBM]}));
    } else {
      validate(first);
      const source=new CustomPathedSource(url,req=>req.isRoot?new BufferSource(first):read(req.path));
      inputs.push(new Input({source,formats:HLS_FORMATS,formatOptions:{hls:{offsetTimestampsByDateTime:false}}}));
    }
    const target=new BufferTarget();
    const output=new Output({format:local?.webm?new WebMOutputFormat():new Mp4OutputFormat({fastStart:'in-memory'}),target});
    const multiple=inputs.length>1;
    const values=inputs.map(()=>0);
    for(const [i,input] of inputs.entries()){
      if(local)await verifyTimeline(input,i,multiple,expected,local.needsAudio);
      const job=await Conversion.init({input,output,tracks:'primary',showWarnings:false,composable:multiple,
        ...(multiple ? (i?{video:{discard:true}}:{audio:{discard:true}}) : {})});
      tasks.push(job);
      if(!job.isValid || !job.utilizedTracks.some(t=>i?t.isAudioTrack():t.isVideoTrack())) throw error('缺少可合并的音视频轨道');
      if(!multiple && await input.getPrimaryAudioTrack() && !job.utilizedTracks.some(t=>t.isAudioTrack())) throw error('音轨格式不兼容');
      if(!local&&expected>0 && Number.isFinite(expected)){
        const duration=await input.computeDuration();
        if(Math.abs(duration-expected)>Math.max(2,expected*.04)) throw error('清单和当前视频时长不一致');
      }
      job.onProgress=fraction=>{
        values[i]=fraction||0;
        progress('合并中 '+Math.min(99,Math.round(values.reduce((a,b)=>a+b,0)*100/values.length))+'%');
      };
    }
    signal.throwIfAborted();
    if(multiple) await output.start();
    await Promise.all(tasks.map(job=>job.execute()));
    if(multiple) await output.finalize();
    signal.throwIfAborted();
    if(!target.buffer?.byteLength) throw error('合并没有生成文件');
    const blob=new Blob([target.buffer],{type:local?.webm?'video/webm':'video/mp4'});
    if(local){
      const final=new Input({source:new BlobSource(blob),formats:[MP4,WEBM]});
      try{await verifyTimeline(final,0,false,expected,local.needsAudio);}
      finally{final.dispose();}
    }
    return blob;
  } catch(err) {
    abort();
    throw err;
  } finally{
    signal.removeEventListener('abort',abort);
    inputs.forEach(input=>input.dispose());
  }
}
