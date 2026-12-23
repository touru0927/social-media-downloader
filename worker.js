importScripts('background.js','wx.js');
// Save display metadata only. Browser-managed sign-in remains with the site.
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(msg?.type!=='sz-site-ready'||!sender.tab||sender.frameId!==0||sender.id!==chrome.runtime.id)return;
  const key=sender.origin==='https://www.bilibili.com'?'bili':sender.origin==='https://yuanbao.tencent.com'?'yuanbao':'';
  if(!key)return;
  chrome.storage.session.set({['site-'+sender.tab.id]:key});
  if(sender.tab.incognito)return;
  const profile=msg.account,store='account-'+key;
  if(profile?.state==='out')chrome.storage.local.remove(store);
  if(profile?.state==='in'){
    const display=typeof profile.display==='string'?profile.display.slice(0,55):'';
    chrome.storage.local.set({[store]:{display,vip:profile.vip===true,at:Date.now()}});
  }
});
chrome.tabs.onRemoved.addListener(tab=>chrome.storage.session.remove('site-'+tab));
chrome.tabs.onUpdated.addListener((tab,change)=>{
  if(change.status==='loading')chrome.storage.session.remove('site-'+tab);
});
let queue=Promise.resolve();
// The extension pages and the isolated parser share only progress and display text.
let lifecycle=Promise.resolve(),refs=0,job=null;
const parserUrl=chrome.runtime.getURL('embed.html');
function exclusive(action){
  const result=lifecycle.then(action);
  lifecycle=result.catch(()=>{});
  return result;
}
async function inDocument(request){
  await exclusive(async()=>{
    if(!(await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[parserUrl]})).length)
      await chrome.offscreen.createDocument({url:parserUrl,reasons:['IFRAME_SCRIPTING','BLOBS','DOM_PARSER'],
        justification:'解析视频号分享资料并校验文件，或读取所选 X 公开帖子的官方播放器。'});
    refs++;
  });
  try{return await chrome.runtime.sendMessage(request)}
  finally{await exclusive(async()=>{if(!--refs)await chrome.offscreen.closeDocument().catch(()=>{})})}
}
function embedded(post,key){return inDocument({type:'sz-embed-frame',post,key})}
async function publish(task,patch){
  if(job!==task)return;
  task.state={...task.state,...patch,at:Date.now()};
  await chrome.storage.session.set({wxStatus:task.state});
}
async function parseWithSite(task){
  const interrupted={account:'interrupted'};
  if(!task.short||task.stopped||task.requested)return interrupted;
  task.requested=true;
  const tabs=(await chrome.tabs.query({url:'https://yuanbao.tencent.com/*'}))
    .filter(tab=>!!tab.incognito===!!task.incognito&&!tab.discarded)
    .sort((a,b)=>Number(b.active)-Number(a.active));
  if(!tabs.length)return null;
  // Wait for the account area to mount. These checks never send a share link.
  const until=Date.now()+2200;
  const inspect=async tab=>{
    const user=await chrome.tabs.sendMessage(tab.id,{type:'sz-show-account',site:'yuanbao'},{frameId:0}).catch(()=>null);
    return user?.state||'unknown';
  };
  for(;;){
    if(task.stopped||job!==task)return interrupted;
    const states=await Promise.all(tabs.map(inspect));
    if(task.stopped||job!==task)return interrupted;
    const ready=states.indexOf('in');
    if(ready>=0){
      task.site=tabs[ready].id;
      try{
        // After dispatch, a closed tab or an error must not cause a second request.
        const result=await chrome.tabs.sendMessage(task.site,{type:'sz-parse-short',id:task.short,task:task.id},{frameId:0});
        return result||interrupted;
      }catch{return interrupted}
      finally{task.site=null}
    }
    if(states.every(state=>state==='out'))return {account:'out'};
    if(Date.now()>=until)return {account:'unknown'};
    await new Promise(resolve=>setTimeout(resolve,150));
  }
}
async function runWx(task,url){
  try{
    const options=await SZprefs.read();
    if(task.stopped)throw Error();
    const result=await inDocument({type:'wx-resolve',task:task.id,url,options});
    if(result?.saved)await publish(task,{busy:false,text:'下载完成',complete:true});
    else{
      const yuanbao=!task.stopped&&result?.reason==='yuanbao';
      const retryId=yuanbao&&!task.incognito?task.short:'';
      await publish(task,{busy:false,text:task.stopped?'已取消':result?.error||'未能完成解析，请稍后重试。',
        error:!task.stopped,yuanbao,...(retryId?{retryId}:{})});
    }
  }catch{
    await publish(task,{busy:false,text:task.stopped?'已取消':'解析中断，请重试。',error:!task.stopped});
  }finally{if(job===task)job=null}
}
async function saveWx(task,m){
  if(!task||task.stopped||task.saving||!m.url?.startsWith('blob:'+chrome.runtime.getURL(''))||
    !/^[^\\/<>:"|?*\u0000-\u001f]{1,115}\.(mp4|webm|m4a|mov)$/i.test(m.file))return false;
  task.saving=true;
  const folder=SZprefs.folder(m.folder)||'';
  const filename=(folder?folder+'/':'')+m.file;
  const key='blob-'+m.url;
  await chrome.storage.session.set({[key]:{path:filename,expires:Date.now()+60000}});
  try{
  const id=task.download=await chrome.downloads.download({url:m.url,filename,conflictAction:'uniquify'});
  for(;;){
    const [item]=await chrome.downloads.search({id});
    if(item?.state==='complete')return true;
    if(item?.state!=='in_progress')return false;
    if(task.stopped){await chrome.downloads.cancel(id).catch(()=>{});return false}
    await new Promise(r=>setTimeout(r,350));
  }
  }finally{await chrome.storage.session.remove(key)}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(s.id!==chrome.runtime.id||!m?.type?.startsWith('wx-'))return;
  if(s.url===parserUrl&&job&&m.task===job.id){
    const task=job;
    if(m.type==='wx-site'&&!s.tab){
      parseWithSite(task).then(reply,()=>reply({account:'interrupted'}));return true;
    }
    if(m.type==='wx-save'){saveWx(task,m).then(reply,()=>reply(false));return true}
    if(m.type==='wx-progress'){
      publish(task,{text:m.text,...(m.title?{title:m.title}:{})}).then(()=>reply(!task.stopped),()=>reply(false));return true;
    }
    return;
  }
  if(!['popup.html','share.html'].some(page=>s.url===chrome.runtime.getURL(page)))return;
  if(m.type==='wx-status'){
    if(job){reply(job.state);return}
    chrome.storage.session.get('wxStatus').then(({wxStatus})=>{
      if(wxStatus?.retryId&&Date.now()-wxStatus.at>600000){
        if(!job)chrome.storage.session.remove('wxStatus');
        reply(null);return;
      }
      reply(wxStatus?.busy?{...wxStatus,busy:false,text:'解析已中断，请重新粘贴。'}:wxStatus||null);
    });return true;
  }
  if(m.type==='wx-clear'){
    if(!job)chrome.storage.session.remove('wxStatus');
    reply(true);return;
  }
  if(m.type==='wx-stop'){
    if(job){
      job.stopped=true;
      if(job.site!=null)chrome.tabs.sendMessage(job.site,{type:'sz-stop-short',task:job.id},{frameId:0}).catch(()=>{});
      chrome.runtime.sendMessage({type:'wx-cancel',task:job.id}).catch(()=>{});
    }
    reply(true);return;
  }
  if(m.type!=='wx-start')return;
  if(job){reply(job.state);return}
  const url=SZwx.parse(m.url);
  if(!url||m.url!==url){reply(null);return}
  const task=job={id:crypto.randomUUID(),short:SZwx.short(url),incognito:s.tab?.incognito??chrome.extension.inIncognitoContext};
  publish(task,{busy:true,text:'正在解析…'}).then(()=>{
    reply(task.state);runWx(task,url);
  },()=>{job=null;reply(null)});
  return true;
});

chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m?.type!=='sz-embed'||s.id!==chrome.runtime.id||!s.tab||!/^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com$/.test(s.origin)||
     !/^\d{9,23}$/.test(m.post))return;
  queue=queue.then(()=>embedded(m.post,m.key)).then(reply,()=>reply(null));
  return true;
});
