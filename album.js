(()=>{
  const {id,name}=SZsite;
  const redTitle=t=>String(t||'').replace(/\[话题\]#/g,'').replace(/\s+/g,' ').trim();
  const selectors={
    red:'.note-container,.note-detail-mask,#noteContainer,.note-item,[data-note-id]',
    dy:'[data-e2e="note-detail"],[data-e2e="feed-active-video"],[data-e2e="search-card"],[data-aweme-id],a[href*="/note/"],[data-e2e="video-detail"]',
    tt:'[data-e2e="photo-detail"],[data-e2e="explore-item"],[data-e2e="browse-video"],a[href*="/photo/"]',
    ig:'article',x:'article,[data-testid=tweet]',ks:'.short-video-detail-container',wx:'.feed-item,.finder-feed',fb:'[role=article]'
  };
  const imgs={
    x:'[data-testid="tweetPhoto"] img[src*="pbs.twimg.com/media/"]',
    red:'.swiper-slide img,.note-slider-img,.media-container img,.img-container img,.cover img',
    dy:'img[src],img[data-src]',tt:'img[src]',ig:'img[src]',ks:'.swiper-slide img,.atlas img',wx:'.swiper-slide img',fb:'a[href*="/photo"] img'
  };
  const near=el=>el.closest(selectors[id]||'article')||el.closest('li,article,[role=article],.short-video-detail-container,ytd-reel-video-renderer,[data-e2e="explore-item"]');
  function cardLink(v){
    if(id==='red'){
      const card=v.closest('.note-item,[data-note-id]');
      const links=[v.closest('a[href]'),...Array.from(card?.querySelectorAll('a[href]')||[]).slice(0,10)];
      if(!v.closest('.note-item'))links.push(location);
      const found=links.flatMap(a=>{
        if(a?.origin!==location.origin)return [];
        const key=a.pathname.match(/^\/(?:explore|discovery\/item|search_result|user\/profile\/[\w-]+)\/([\w-]{6,})\/?$/)?.[1];
        return key?[{key,url:a.href}]:[];
      });
      const key=card?.dataset.noteId||found[0]?.key;
      return found.find(o=>o.key===key&&o.url.includes('?'))||found.find(o=>o.key===key)||null;
    }
    const root=v.closest('.note-item,[data-note-id],[data-e2e="user-post-item"],[data-e2e="explore-item"],article');
    const selector='a[href*="/video/"],a[href*="/photo/"]';
    const link=v.closest(selector)||root?.querySelector(selector);
    if(!link || link.origin!==location.origin)return null;
    const key=link.pathname.match(/\/(?:explore|search_result|discovery\/item|video|photo)\/([\w-]{6,})\/?$/)?.[1];
    return key?{key,url:link.href}:null;
  }
  function large(el){
    const r=el.getBoundingClientRect();
    return r.width>115&&r.height>82&&r.bottom>0&&r.right>0&&r.x<innerWidth&&r.y<innerHeight&&el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  }
  function activeVideo(el){
    if(id!=='red'||el.localName==='video')return null;
    const root=el.closest('.note-item,[data-note-id]');
    if(!root)return null;
    return [...root.querySelectorAll('video')].find(v=>large(v)&&SZsite.usable(v)&&!v.closest('.live-photo,[class*="livePhoto"]'));
  }
  // A detail overlay may contain only a presentation player. Its original
  // feed card still carries the link and metadata of the same work.
  function matchingCard(data){
    if(id!=='red'||!data.workId)return;
    for(const anchor of document.querySelectorAll('.note-item a[href],[data-note-id] .cover[href]')){
      if(!anchor.pathname.endsWith('/'+data.workId))continue;
      const link=cardLink(anchor);
      if(link?.key!==data.workId)continue;
      const card=inspect(anchor);
      if(card.workId!==data.workId)continue;
      data.protected||=card.protected;
      data.videoCover||=card.videoCover||!!card.rows.length;
      if(!data.rows.length)data.rows=card.rows;
      if(card.title)data.title=card.title;
      data.author||=card.author;
      data.duration||=card.duration;
      data.link=link;
      return;
    }
  }
  // Instagram avatars often have 320px sources, even in 32px profile links.
  // Use the rendered media box, not the resolution of the downloaded file.
  function igPhoto(img,root,allowHidden=false){
    if(img.closest('article')!==root||img.closest('header,footer,nav,aside,[role=banner],[role=comment],[class*="avatar" i],[data-testid*="avatar" i]'))return false;
    const profile=/avatar|profile[ _-]*(?:pic|photo|image)|头像|頭像|个人主页照片|大頭貼|個人檔案相片|foto de perfil|photo de profil|プロフィール写真|프로필 사진/i;
    const parent=img.closest('[aria-label]');
    if(profile.test(img.alt+' '+(parent?.getAttribute('aria-label')||'')))return false;
    const a=img.closest('a[href]');
    if(a&&/^\/[\w.]+\/?$/.test(a.pathname))return false;
    if(/\/(?:t51\.\d+-19|profile_images|profile_pic|default_avatar)(?:[./_-]|$)/i.test(img.currentSrc||img.src))return false;
    const r=img.getBoundingClientRect();
    if(!img.getClientRects().length)return allowHidden&&(!img.hasAttribute('width')||parseFloat(img.getAttribute('width'))>=118);
    if(r.width<118||r.height<83)return false;
    const radius=getComputedStyle(img).borderTopLeftRadius;
    return !(Math.abs(r.width-r.height)<3 && parseFloat(radius)>=(radius.endsWith('%')?48:r.width*.48));
  }
  function igImages(root,v){
    const carousel=v.closest('[aria-roledescription="carousel"],[data-testid="carousel"],ul,ol,[role="list"]');
    const scope=carousel&&root.contains(carousel)?carousel:root;
    const images=[...scope.querySelectorAll(imgs.ig)].filter(n=>igPhoto(n,root)&&
      (n===v||n.getBoundingClientRect().width>=v.getBoundingClientRect().width*.65));
    // Preserve carousel data only when a real slide matches the current post.
    const key=value=>{try{const u=new URL(value,location.href);return u.pathname.split('/').pop()}catch{return ''}};
    // Hidden slides may be part of a matched carousel. Only exclude unrelated images
    // and avatar candidates from the structured list, never a slide just for being hidden.
    const blocked=new Set([...root.querySelectorAll(imgs.ig)].filter(n=>
      !images.includes(n)&&(!scope.contains(n)||!igPhoto(n,root,true))).flatMap(n=>[key(n.src),key(n.currentSrc)]).filter(Boolean));
    const media=images.map(n=>n.currentSrc||n.src).filter(Boolean);
    return {media,key,blocked};
  }
  function igTitle(v,data,root){
    const ref=root?.querySelector('a[href*="/p/"],a[href*="/reel/"]');
    const path=ref?.pathname||((document.querySelectorAll('article').length===1||!root)?location.pathname:'');
    const code=path.match(/\/(?:p|reels?)\/([\w-]+)/)?.[1];
    if(code)data.workId=code;
    const owner=root?.querySelector('header a[href],a[href]:has(img[alt*="头像"]),a[href]:has(img[alt*="profile" i])')||
      [...(root?.querySelectorAll('a[href]:has(img)')||[])].find(a=>/^\/[\w.]+\/?$/.test(a.pathname));
    const handle=owner?.pathname?.match(/^\/([\w.]+)\/?$/)?.[1];
    data.author ||= handle||'';
    const valid=t=>{
      const s=String(t||'').replace(/\s+/g,' ').trim();
      return s&&!/^(?:[\d,.，\s]+(?:万|亿|[kmb]|[w万千])?(?:人赞|次播放|点赞|likes?)?|关注|已关注|更多|分享|转发|评论|赞|follow(?:ing)?|share|more|Instagram|Polaris.*|ReelsVideo.*)$/i.test(s)?s:'';
    };
    const caption=root?.querySelector('figcaption,[data-testid="post-caption"],h1,[data-caption]')?.innerText;
    const alt=v.localName==='img'&&!/^(?:photo (?:by|shared)|may be |图片中可能|相片中可能)/i.test(v.alt)?v.alt:'';
    return valid(caption)||valid(data.title)||valid(alt)||valid(v.title)||
      [data.author||'Instagram',code||data.workId||'作品'].join(' ');
  }
  function targets(){
    const found=[];
    if(!selectors[id])return found;
    for(const root of document.querySelectorAll(selectors[id])){
      if(!large(root)||found.some(e=>e.contains(root)||(id==='red'&&root.contains(e))))continue;
      if(id==='red'&&root.matches('.note-item,[data-note-id]')&&!root.matches('.note-container,#noteContainer')){
        // This element survives when a lazy image is replaced with a preview player.
        const cover=root.querySelector('.cover,a[class*="cover"],.note-cover,[data-testid="note-cover"]');
        if(cover && !['video','img'].includes(cover.localName) && large(cover)){
          found.push(cover);continue;
        }
      }
      if([...root.querySelectorAll('video')].some(v=>large(v)&&SZsite.usable(v)))continue;
      const candidates=[...root.querySelectorAll(imgs[id])];
      const img=id==='ig'?candidates.filter(n=>large(n)&&igPhoto(n,root)).sort((a,b)=>b.clientWidth-a.clientWidth)[0]:candidates.find(large);
      if(!img||img.closest('header,[class*="avatar" i]'))continue;
      if(id==='dy'&& !root.matches('a[href*="/note/"]')&&!root.querySelector('a[href*="/note/"],.swiper-slide,[class*="imageAlbum" i]')&&!/图文|实况/.test(root.innerText||''))continue;
      if(id==='tt'&&!root.matches('a[href*="/photo/"],[data-e2e="photo-detail"]')&&!root.querySelector('a[href*="/photo/"],.swiper-slide'))continue;
      if(!found.includes(img))found.push(img);
    }
    return found;
  }
  function metaTitle(v,data){
    const ig=id==='ig';
    const path=location.pathname;
    const key=path.match(ig?/\/(?:reels?|p)\/([\w-]+)/:/\/(?:reel|videos)\/(\d+)/)?.[1];
    const og=p=>document.querySelector('meta[property="og:'+p+'"]')?.content?.trim()||'';
    const single=key&&document.querySelectorAll('video').length===1&&(!og('url')||og('url').includes('/'+key));
    if(single){
      const headline=og('title');
      if(ig){
        const text=headline.match(/[:：]\s*["“]([\s\S]+)["”]\s*$/)?.[1];
        if(text)return text;
      }else{
        const title=document.title.replace(/\s*\|\s*Facebook$/i,'').trim();
        if(title&&!/^(?:\(\d+\)\s*)?Facebook$/i.test(title))return title.replace(/^\(\d+\)\s*/,'').split(' | ')[0];
        const pieces=headline.split(' | ');
        if(pieces.length>=3)return pieces.slice(1,-1).join(' | ');
      }
    }
    // In feeds, a neighbouring Reel and the stale page title may describe
    // different works. Only use the smallest caption area of this one player.
    for(let el=v.parentElement,i=0;el&&i<18&&el!==document.body;el=el.parentElement,i++){
      if(el.querySelectorAll('video').length>1)break;
      const text=el.querySelector('[data-ad-preview="message"],[data-ad-comet-preview="message"],figcaption,h1')?.innerText?.trim();
      if(text)return text;
      if(!el.querySelector('[dir="auto"]'))continue;
      const lines=el.innerText.split('\n').map(l=>l.trim()).filter(Boolean);
      if(ig){
        const idx=lines.findIndex(s=>/^(关注|已关注|Follow|Following)$/i.test(s));
        if(idx>=0&&lines.length<=10&&lines[idx+1])return lines[idx+1].replace(/…\s*(更多|more)$/i,'').trim();
      }else if(lines.some(s=>/· (原声|Original audio)/i.test(s))&&lines[0]&&!/· (原声|Original audio)/i.test(lines[0]))return lines[0];
    }
    const title=data.title;
    if(title&&!/^(?:GlobalVideo|VideoPlayer|Polaris|Comet|Relay|ReelsVideo)/.test(title))return title;
    return v.localName==='video'?v.getAttribute('title')?.trim()||[name,data.workId||key].filter(Boolean).join(' '):'';
  }
  function kuaishou(v,data){
    const generic=/^(?:快手|精彩推荐|精彩短视频|短视频|推荐|首页|发现|热门)(?:\s*[-|_]\s*快手.*)?$/;
    const useful=t=>t&&!generic.test(t)&&!/^(?:关注|已关注|作者声明|转发|评论|分享|展开|倍速|连播|举报|下载|原声|未登录|打赏|去登录|更多|广告|@|[·•]|[\d.]+(?:万|亿|天前|小时前|分钟前|秒前)|\d\d?:\d\d)/.test(t)&&/[\p{L}\p{N}\p{Emoji_Presentation}]/u.test(t);
    let caption=useful(data.title)?data.title:'';
    for(let n=v.parentElement;n&&n!==document.body;n=n.parentElement){
      if(n.querySelectorAll('video').length>1)break;
      const author=n.querySelector('a[href*="/profile/"]');
      data.author||=author?.textContent?.trim()?.replace(/^@/,'');
      const node=n.querySelector('.photo-caption,.video-caption,.short-video-info .caption,.video-desc,.video-description,[class*="photo-desc"],[class*="caption" i],[class*="description" i],[class*="video-title"]');
      const desc=node?.innerText?.trim();
      if(useful(desc)&&desc.length<600){caption=desc;break;}
      if(author){
        // The recommendation rail recycles a single author/caption block.
        // Stay inside this one card even when the previous item is still mounted.
        for(let box=author.parentElement;box&&n.contains(box);box=box.parentElement){
          const lines=box.innerText.split(/\n/).map(l=>l.trim()).filter(Boolean);
          const at=lines.findIndex(l=>l.includes(author.innerText.trim()));
          if(at<0)continue;
          const after=lines.slice(at+1,at+5).filter(l=>!/^·|^[\d.]+ ?(?:天前|小时前|分钟前|秒前)$/.test(l));
          if(useful(after[0])){caption=after[0];break;}
        }
        if(caption)break;
      }
    }
    const page=document.title.replace(/\s*[-_|]\s*快手.*$/,'').trim();
    return caption||(/^\/short-video\//.test(location.pathname)&&useful(page)?page:'')||
      [data.author||'快手作品',data.workId||location.pathname.match(/\/short-video\/([\w-]+)/)?.[1]].filter(Boolean).join(' ');
  }
  function inspect(v){
    const data={title:'',author:'',workId:'',album:[],rows:[]};
    const listener=e=>{
      if(typeof e.detail!=='string'||e.detail.length>1800000)return;
      try{
        const q=JSON.parse(e.detail);
        for(const k of ['title','author','workId','mediaKey'])if(typeof q[k]==='string')data[k]=q[k].slice(0,550);
        if(Array.isArray(q.album))data.album=q.album.slice(0,80);
        if(Array.isArray(q.rows))data.rows=q.rows.slice(0,24);
        if(Number.isFinite(q.duration)&&q.duration>0)data.duration=q.duration;
        if(id==='red'){data.videoCover=!!q.videoCover;data.protected=!!q.protected;}
      }catch{}
    };
    v.addEventListener('suizhen:post',listener);
    try{v.dispatchEvent(new CustomEvent('suizhen:query-post'));}finally{v.removeEventListener('suizhen:post',listener);}
    const root=near(v),item=id==='tt'?v.closest('[class*="DivItemContainer"],[data-e2e="user-post-item"],article')||root:root;
    if(id==='red'||id==='tt'){
      data.link=cardLink(v);
      if(data.link)data.workId=data.link.key;
      if(id==='red'){
        const card=v.closest('.note-item,[data-note-id]');
        data.videoCover||=!!card?.querySelector('.play-icon,.video-icon,.play-icon-container,[class*="video-player"],[class*="play-icon"],use[href*="play"],use[*|href*="play"],[aria-label="播放"]');
        if(data.videoCover||data.rows.length)data.album=[];
        if(card)data.title||=card.querySelector('.title,.note-title')?.textContent?.trim();
      }
    }
    const get=s=>item?.querySelector(s)?.textContent?.trim()||'';
    if(id==='ks')data.title=kuaishou(v,data);
    if(id==='x'){
      const status=item?.querySelector('time')?.closest('a')?.pathname.match(/\/status\/(\d+)/)?.[1];
      data.workId=status||data.workId||location.pathname.match(/\/status\/(\d+)/)?.[1]||'';
      const doc=data.workId&&location.pathname.includes('/status/'+data.workId)&&document.title.match(/[:：]\s*["“]([\s\S]+)["”]\s*\/\s*X$/)?.[1];
      const body=item?.querySelector('[data-testid="tweetText"],div[lang]:not([role="button"]),p[lang]')?.innerText?.trim();
      data.title=(body||data.title||doc||'').replace(/\s*https:\/\/t\.co\/\w+\s*$/,'').trim();
      if(!data.title&&data.workId)data.title='X '+data.workId;
    }
    if(id==='fb'||(id==='ig'&&v.localName==='video'))data.title=metaTitle(v,data);
    if(id==='ig'){
      data.title=igTitle(v,data,root);
      if(v.localName==='img'&&root){
        const {media,key,blocked}=igImages(root,v);
        const known=new Set(media.map(key));
        const items=data.album.map(row=>({...row,still:(Array.isArray(row?.still)?row.still:[]).filter(u=>typeof u==='string'&&!blocked.has(key(u))&&!/\/t51\.\d+-19[./]/.test(u))}))
          .filter(row=>row.still.length||row.motion?.length);
        data.album=items.some(row=>row.still.some(u=>known.has(key(u))))?items:[];
        if(!data.album.length){
          data.album=[...new Set(media)].slice(0,80).map(url=>({still:[url],motion:[]}));
          data.visibleOnly=true;
        }
      }
    }
    if(id==='yt')data.title||=document.querySelector('ytd-watch-metadata h1, h1.ytd-watch-metadata')?.textContent?.trim();
    if(id==='bili')data.title=SZsite.title(v);
    if(id==='tt'){
      const label=get('[data-e2e*="desc"],[class*="DivDes"],[class*="StrongTitle"]');
      const alt=v.closest('a[href*="/video/"]')?.querySelector('img[alt]')?.alt||item?.querySelector('img[alt]')?.alt;
      data.title=data.title||label||alt||'';
      data.title=data.title.replace(/^.*? 使用 .*? 创作的\s*/,'').replace(/^.*? created by .*? with .*? original sound\s*/i,'');
      if(!data.title||/^(?:TikTok(?: - |$)|探索 - |.*?的热门视频|.*?\(@[\w.]+\))/.test(data.title)){
        data.title=data.workId?'作品 '+data.workId:'TikTok 作品';data.titleMissing=true;
      }
    }
    if(id==='wx')data.title||=get('.feed-desc,.finder-desc,.desc,.description');
    data.title||=get('[data-e2e="video-desc"],[data-testid="tweetText"],[data-e2e="search-card-desc"],.note-title,#detail-title,.title,.video-title,.desc,figcaption,h1,h2');
    data.author||=get('[data-e2e="video-author-name"],[data-e2e="browse-username"],.author-name,.username,[data-testid="User-Name"] span');
    if(!data.title && v.localName!=='video')data.title=v.alt||v.querySelector('img')?.alt;
    if(!data.title)data.title=SZsite.title(v);
    if(/^(探索 - 在 TikTok|TikTok - Make|首页 \/ X|推荐 - 抖音|小红书 - 你的生活指南)/i.test(data.title||'')&&data.workId)data.title=name+' '+data.workId;
    data.title=(data.title||'作品').replace(/\s*[-_|]\s*(哔哩哔哩(?:_bilibili)?|小红书|YouTube|TikTok|快手|抖音)$/i,'').trim();
    if(id==='red')data.title=redTitle(data.title);
    if(id!=='ig'&&v.localName!=='video'&&!data.album.length&&!(id==='red'&&(data.videoCover||data.rows.length))){
      const group=root&&['x','red','fb','wx','ks'].includes(id)?[...root.querySelectorAll(imgs[id])]:[v];
      const photos=group.filter(n=>n===v||((n.naturalWidth||n.width)>125 && (n.naturalHeight||n.height)>90 && !n.closest('header,[class*="avatar" i]')));
      const urls=new Set(photos.map(n=>n.currentSrc||n.src).filter(Boolean));
      data.album=[...urls].slice(0,80).map(url=>({still:[url],motion:[]}));
      data.visibleOnly=true;
    }
    return data;
  }
  // RedNote embeds a JavaScript store, not a JSON document. Parse only a matching
  // note object, skipping unrelated stores, Map/Set expressions and quoted braces.
  function readNote(source,key){
    const tokens=/"(?:\\.|[^"\\])*"\s*:|[{}]|"(?:\\.|[^"\\])*"/g;
    let m,start=-1,depth=0;
    while((m=tokens.exec(source))){
      const word=m[0];
      if(start<0){
        if(!word.endsWith(':')||!['"'+key+'"','"noteData"'].includes(word.slice(0,-1).trim()))continue;
        const i=tokens.lastIndex;
        const open=/\s*\{/y;open.lastIndex=i;
        if(open.test(source)){start=open.lastIndex-1;depth=0;}
        continue;
      }
      if(word==='{')depth++;
      if(word!=='}')continue;
      if(--depth!==0)continue;
      try{
        const part=JSON.parse(source.slice(start,tokens.lastIndex).replace(/"(?:\\.|[^"\\])*"|\b(?:undefined|NaN|Infinity)\b|new (?:Map|Set)\s*\(\s*(?:\[\s*\])?\s*\)/g,t=>t[0]==='"'?t:'null'));
        const note=part.note||part.data?.noteData||part;
        if((note.noteId||note.note_id||note.id)===key&&(note.video||note.imageList||note.image_list||note.type))return note;
      }catch{}
      start=-1;
    }
    return null;
  }
  // Some notes identify variant groups by rendition (EF4, EF6, ...) instead of codec.
  function noteStreams(streams){
    return Object.values(streams||{}).slice(0,12).flatMap(group=>Array.isArray(group)?group.slice(0,16):[])
      .filter(t=>t&&!t.encrypted&&!t.drmType&&!t.isDrm&&!t.contentProtection&&(t.masterUrl||t.master_url));
  }
  // Read the linked work's HTML as text only. It is never run or inserted into the page.
  async function detail(data,signal){
    if(!data.link||data.link.key!==data.workId||!['red','tt'].includes(id))return;
    const key=data.link.key;
    try{
      const response=await fetch(data.link.url,{signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),credentials:'same-origin',redirect:'error'});
      if(!response.ok || !response.headers.get('content-type')?.includes('text/html') ||
        Number(response.headers.get('content-length'))>12000000)return;
      const html=await response.text();
      if(html.length>12000000)return;
      const parse=text=>JSON.parse(text.trim().replace(/;\s*$/,'').replace(/"(?:\\.|[^"\\])*"|\bundefined\b/g,s=>s==='undefined'?'null':s));
      for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
        if(!m[2].includes(key))continue;
        let post;
        try{
          if(id==='red'){
            const payload=m[2].match(/^\s*(?:window\.)?__INITIAL_STATE__\s*=\s*([\s\S]+)$/);
            if(!payload)continue;
            post=readNote(payload[1],key);
            if(!post)continue;
          }else{
            if(!m[1].includes('__UNIVERSAL_DATA_FOR_REHYDRATION__'))continue;
            post=parse(m[2]).__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
            if(post?.id!==key)continue;
          }
        }catch{continue}
        if(post.encrypted||post.isDrm||post.drmType||post.video?.encrypted||post.video?.isDrm||post.video?.drmType){data.protected=true;return;}
        data.title=(post.title?.trim()||post.desc?.trim()||post.displayTitle||data.title).trim();
        if(id==='red')data.title=redTitle(data.title);
        data.author=post.user?.nickname||post.author?.nickname||data.author;
        const expanded=[];
        const streams=post.video?.media?.stream||post.video?.media?.stream_list;
        if(id==='red'&&(post.type==='video'||streams)){data.videoCover=true;data.album=[];}
        for(const stream of noteStreams(streams)){
          const duration=Number(stream.duration)>0?Number(stream.duration)/1000:0;
          for(const url of [stream.masterUrl||stream.master_url,...(stream.backupUrls||stream.backup_urls||[])])if(url)expanded.push({width:stream.width,height:stream.height,duration,url});
        }
        if(id==='tt'){
          for(const url of [post.video?.playAddr,post.video?.downloadAddr,...(post.video?.PlayAddrStruct?.UrlList||[])]){
            if(typeof url==='string' && url)expanded.push({url,width:post.video.width,height:post.video.height});
          }
        }
        if(expanded.length){
          if(id==='red'){
            data.rows=[];data.fullVideo=true;
            // Never carry a short hover clip's duration into the full note.
            data.duration=expanded.find(r=>r.duration)?.duration||0;
          }
          data.rows.push(...expanded.slice(0,18));data.album=[];data.videoCover=true;
        }
        const pictures=post.imageList||post.image_list;
        if(id==='red'&&pictures?.length&&post.type!=='video'&&!streams){
          data.videoCover=false;
          data.album=pictures.slice(0,80).map(im=>{
            const stream=im.stream||im.video?.media?.stream||im.livePhotoVideo?.media?.stream||{};
            const motion=noteStreams(stream).flatMap(t=>[t.masterUrl||t.master_url,...(t.backupUrls||t.backup_urls||[])]);
            return {
              still:[im.urlDefault||im.url_default,im.url,im.infoList?.find(f=>f.imageScene==='WB_DFT')?.url,im.urlPre].filter(Boolean),
              motion:[...motion,im.videoUrl].filter(Boolean),live:!!(im.livePhoto||im.live_photo)
            };
          });
          data.visibleOnly=false;
        }
        return;
      }
    }catch{signal.throwIfAborted();}
  }
  function pack(files){
    const table=Array.from({length:256},(_,c)=>{for(let i=0;i<8;i++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
    const bodies=[],indices=[],enc=new TextEncoder(),d=new Date();
    const stamp=[d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate()];
    let offset=0,dir=0;
    for(const f of files){
      const n=enc.encode(f.name),len=f.data.length;
      let crc=-1;
      for(let i=0;i<len;i++)crc=table[(crc^f.data[i])&255]^(crc>>>8);
      const a=new Uint8Array(30+n.length),b=new Uint8Array(46+n.length);
      for(const [arr,central] of [[a,0],[b,1]]){
        const view=new DataView(arr.buffer),i=central?6:4;
        const u16=(p,x)=>view.setUint16(p,x,true),u32=(p,x)=>view.setUint32(p,x,true);
        u32(0,central?0x02014b50:0x04034b50);
        if(central){u16(4,20);u32(42,offset);}
        u16(i,20);u16(i+2,0x800);u16(i+6,stamp[0]);u16(i+8,stamp[1]);
        u32(i+10,~crc);u32(i+14,len);u32(i+18,len);u16(i+22,n.length);
        arr.set(n,central?46:30);
      }
      bodies.push(a,f.data);indices.push(b);offset+=a.length+len;dir+=b.length;
    }
    const end=new Uint8Array(22),w=new DataView(end.buffer);
    w.setUint32(0,0x06054b50,true);w.setUint16(8,files.length,true);w.setUint16(10,files.length,true);w.setUint32(12,dir,true);w.setUint32(16,offset,true);
    return new Blob([...bodies,...indices,end],{type:'application/zip'});
  }
  function imageType(a){
    const head=String.fromCharCode(...a.slice(0,32));
    if(head.startsWith('\xff\xd8\xff'))return 'jpg';
    if(head.startsWith('\x89PNG'))return 'png';
    if(head.startsWith('GIF8'))return 'gif';
    if(head.startsWith('RIFF') && head.slice(8,12)==='WEBP')return 'webp';
    if(/^....ftyp(avis|avif)/s.test(head))return 'avif';
    if(/^....ftyp(heic|heix|mif1)/s.test(head))return 'heic';
  }
  async function save(data,file,signal,update,emit){
    const files=[],parts=data.album;
    let missing=0,total=0,expected=0;
    for(const [i,item] of parts.entries()){
      update('下载图文 '+(i+1)+' / '+parts.length);
      for(const kind of ['still','motion']){
        if(data.part&&data.part!=='all'&&kind!==data.part)continue;
        const urls=item?.[kind];
        if(!Array.isArray(urls)||!urls.length){if(kind==='motion'&&item?.live)missing++;continue;}
        expected++;
        let done=false;
        for(const value of urls.slice(0,4)){
          try{
            signal.throwIfAborted();
            const u=new URL(value,location.href);
            if(u.protocol==='http:'&&SZsources.cdn[id]?.test(u.hostname))u.protocol='https:';
            if(u.username||u.password||u.protocol!=='https:'||!(u.origin===location.origin || SZsources.cdn[id]?.test(u.hostname)))continue;
            const res=await fetch(u,{signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),credentials:'same-origin'});
            if(!res.ok||res.status===206||!res.body)continue;
            const reader=res.body.getReader(),chunks=[];let n=0;
            while(true){
              const {done,value}=await reader.read();if(done)break;
              if(total+(n+=value.length)>256*1048576){await reader.cancel();throw Object.assign(Error('图集超过 256 MB'),{display:true});}
              chunks.push(value);
            }
            const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
            const ext=kind==='still'?imageType(bytes):SZmedia.format(bytes);
            if(!ext)continue;
            if(kind==='motion'){
              const {checkFile}=await import(chrome.runtime.getURL('hls.js'));
              await checkFile(new Blob([bytes]),false,0);
            }
            files.push({data:bytes,ext,name:String(i+1).padStart(2,'0')+'.'+ext});total+=n;done=true;break;
          }catch(e){signal.throwIfAborted();if(e.display&&e.message.includes('256 MB'))throw e;}
        }
        if(!done)missing++;
      }
    }
    signal.throwIfAborted();
    if(!files.length)throw Object.assign(Error('没有可读取的原图，请打开这条图文详情再试'),{display:true});
    const one=files.length===1 && expected===1;
    await emit(one?new Blob([files[0].data]):pack(files),file,one?files[0].ext:'zip');
    return missing?'已提交 '+files.length+' 个文件，另有 '+missing+' 项不可用':data.visibleOnly?'已提交页面加载的 '+files.length+' 张图片':one?'已提交图片下载':'已打包 '+files.length+' 个文件';
  }
  globalThis.SZalbum={inspect,targets,activeVideo,matchingCard,save,pack,detail};
})();
