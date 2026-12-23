importScripts('prefs.js');
// Match only blob downloads explicitly initiated by this extension in this tab.
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  if(!item.url.startsWith('blob:')){suggest();return;}
  const key='blob-'+item.url;
  chrome.storage.session.get(key).then(async data=>{
    const task=data[key];
    if(task && task.expires>Date.now()){
      if(task.receipt){
        await chrome.storage.session.set({[taskKey(item.id)]:task.receipt});
        report(item.id).catch(()=>{});
      }
      chrome.storage.session.remove(key);
      if(task.path)suggest({filename:task.path,conflictAction:'uniquify'});
      else suggest();
    }else suggest();
  }).catch(()=>suggest());
  return true;
});
// Only a selected, already playable HTTP(S) video can take the browser-download path.
const allowedExt = new Set(['mp4','webm','mov','ogv','mkv','m4v','avi','flv','3gp','ts']);
const taskKey = id => 'sz-' + id;
const badMime = mime => /^(?:text\/|image\/|audio\/|application\/(?:json|xml|pdf|xhtml|dash\+xml|(?:vnd\.apple\.|x-)?mpegurl))/i.test(mime);
async function report(id, item) {
  const key=taskKey(id), task=(await chrome.storage.session.get(key))[key];
  if(!task) return;
  if(!item) [item]=await chrome.downloads.search({id});
  if(!item) {await chrome.storage.session.remove(key);return;}
  const invalid=!task.blob&&badMime(item.mime);
  if(invalid) {
    if(item.state==='in_progress') await chrome.downloads.cancel(id).catch(()=>{});
  } else if(item.state==='in_progress') return;
  await chrome.storage.session.remove(key);
  const result=invalid?'服务器没有返回视频文件':item.state==='complete'?'下载完成':item.error==='USER_CANCELED'?'已取消下载':'下载中断，请重新播放后再试';
  await chrome.tabs.sendMessage(task.tab,{type:'sz-result',result,complete:!invalid&&item.state==='complete',token:task.token},{documentId:task.doc}).catch(()=>{});
}
chrome.downloads.onChanged.addListener(change=>{
  if(change.mime || change.state || change.error) report(change.id).catch(()=>{});
});
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.type==='sz-path'&&sender.tab && sender.id===chrome.runtime.id){
    (async()=>{
      const folder=SZprefs.folder(msg.folder);
      if(folder===null||!sender.documentId||!msg.url.startsWith('blob:'+sender.origin+'/')||!/^blob:https?:\/\/.{1,200}$/.test(msg.url)||
        !/^[^\\/<>:"|?*\u0000-\u001f]{1,115}\.(?:mp4|m4a|webm|mov|mkv|ogv|avi|flv|m4v|zip|jpg|png|avif|webp|gif|heic)$/i.test(msg.file))throw Error();
      const key='blob-'+msg.url;
      const receipt={tab:sender.tab.id,doc:sender.documentId,token:msg.token,blob:true};
      await chrome.storage.session.set({[key]:{path:folder?folder+'/'+msg.file:'',expires:Date.now()+45000,receipt}});
      setTimeout(()=>chrome.storage.session.remove(key),46000);
      respond(true);
    })().catch(()=>respond(false));return true;
  }
  if(msg?.type!=='sz-direct' || !sender.tab || !sender.documentId || sender.id!==chrome.runtime.id) return;
  (async()=>{
    const url=new URL(msg.url);
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password || !allowedExt.has(msg.ext) ||
       /\.(m3u8|mpd|m4s|html?|xml|json|exe|msi|bat|ps1|cmd|js|zip)$/i.test(url.pathname) ||
       typeof msg.name!=='string' || !/^[^<>:"/\\|?*\u0000-\u001f]{1,150}$/u.test(msg.name)) throw Error('invalid');
    const folder=SZprefs.folder(msg.folder)||'';
    const id=await chrome.downloads.download({url:url.href,filename:(folder?folder+'/':'')+msg.name+'.'+msg.ext,conflictAction:'uniquify'});
    await chrome.storage.session.set({[taskKey(id)]:{tab:sender.tab.id,doc:sender.documentId,token:msg.token}});
    respond({ok:true,id});
    await report(id);
  })().catch(()=>respond({ok:false}));
  return true;
});
