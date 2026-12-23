chrome.runtime.onMessage.addListener((q,s,reply)=>{
  if(s.id!==chrome.runtime.id||s.tab||q?.type!=='sz-embed-frame'||!/^\d{9,23}$/.test(q.post))return;
  const origin='https://platform.twitter.com';
  const frame=document.createElement('iframe');
  frame.width=600;frame.height=1400;frame.referrerPolicy='no-referrer';
  const end=data=>{clearTimeout(timeout);window.removeEventListener('message',receive);frame.remove();reply(data);};
  const receive=e=>{
    if(e.source!==frame.contentWindow||e.origin!==origin||e.data?.post!==q.post||e.data?.type!=='sz-provided-variants')return;
    const videos=e.data.videos;
    if(!Array.isArray(videos))return;
    const same=videos.filter(v=>v.workId===q.post);
    const chosen=q.key?videos.find(v=>v.mediaKey===q.key):same.length===1?same[0]:videos.length===1?videos[0]:null;
    if(chosen?.rows?.length)end(chosen);
  };
  window.addEventListener('message',receive);
  const timeout=setTimeout(()=>end(null),11500);
  frame.src=origin+'/embed/Tweet.html?dnt=true&lang=zh-cn&id='+q.post;
  document.body.append(frame);
  return true;
});
