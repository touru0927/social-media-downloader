(()=>{
  const owner=chrome.runtime.getURL('').slice(0,-1);
  if(location.hostname!=='platform.twitter.com'||location.pathname.toLowerCase()!=='/embed/tweet.html'||
     window.parent===window||location.ancestorOrigins?.[0]!==owner)return;
  const post=new URL(location.href).searchParams.get('id');
  let turns=0;
  const scan=()=>{
    const videos=[];
    // Mixed photo/video tweets can render only a linked poster in the embed.
    for(const v of document.querySelectorAll('video,a[href*="/status/"][href*="/video/"]')){
      const link=v.localName==='a';
      if(link&&(!v.pathname.includes('/status/'+post+'/video/')||v.querySelector('video')))continue;
      if(SZmedia.locked(v))continue;
      const data=SZalbum.inspect(v);
      if(link&&(data.workId!==post||!data.mediaKey))continue;
      const rows=[...data.rows,...(link?[]:SZsources.resolve(v))].filter(r=>/^https:\/\/video\.twimg\.com\/(amplify_video|ext_tw_video|tweet_video)\/.+\.mp4(?:\?|$)/i.test(r.url));
      if(rows.length)videos.push({mediaKey:data.mediaKey,workId:data.workId,rows:rows.slice(0,14)});
    }
    if(videos.length)window.parent.postMessage({type:'sz-provided-variants',post,videos},owner);
    if(++turns<40)setTimeout(scan,250);
  };
  scan();
})();
