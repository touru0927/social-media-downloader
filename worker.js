importScripts('background.js');
// Discard the retired account's display metadata on upgrade. No site data is touched.
chrome.runtime.onInstalled.addListener(({reason})=>{
  if(reason==='update')chrome.storage.local.remove('account-yuanbao');
});
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(msg?.type!=='sz-site-ready'||!sender.tab||sender.frameId!==0||sender.id!==chrome.runtime.id)return;
  if(sender.origin!=='https://www.bilibili.com')return;
  chrome.storage.session.set({['site-'+sender.tab.id]:'bili'});
  if(sender.tab.incognito)return;
  const profile=msg.account,store='account-bili';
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
// X requests are serialized by queue, so only one frame uses this document at a time.
const parserUrl=chrome.runtime.getURL('embed.html');
async function embedded(post,key){
  const docs=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[parserUrl]});
  if(!docs.length)await chrome.offscreen.createDocument({url:parserUrl,reasons:['IFRAME_SCRIPTING'],
    justification:'读取所选 X 公开帖子的官方播放器。'});
  try{return await chrome.runtime.sendMessage({type:'sz-embed-frame',post,key})}
  finally{await chrome.offscreen.closeDocument().catch(()=>{})}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m?.type!=='sz-embed'||s.id!==chrome.runtime.id||!s.tab||!/^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com$/.test(s.origin)||
     !/^\d{9,23}$/.test(m.post))return;
  queue=queue.then(()=>embedded(m.post,m.key)).then(reply,()=>reply(null));
  return true;
});
