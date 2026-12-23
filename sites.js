// Named site rules are deliberately local to a single video, never a global "first player".
(() => {
  const rules = [
    ['bili','哔哩哔哩',/^bilibili\.com$/, '#bilibili-player,.bpx-player-container,.player-wrap', '.bpx-player-ctrl-btn,.bpx-player-ctrl-full',22,2],
    ['dy','抖音',/^(douyin|iesdouyin)\.com$/, '[data-e2e="feed-active-video"],[data-e2e="feed-video"],.xgplayer',
      '[data-e2e="video-share"],[data-e2e="feed-share"],[data-e2e="like-icon"],[data-e2e="video-comment"]', 34, 2.45],
    ['ks','快手',/^(kuaishou|gifshow)\.com$/, '.player-container,.video-detail,.video-card,.short-video',
      '.share-icon,.share-btn,.like-icon,.comment-icon,.video-like,.share-item,[class*="share-button"]', 30, 2.3],
    ['red','小红书',/^(xiaohongshu|rednote)\.com$/, '.note-container,.note-detail-mask,.video-player',
      '.interact-container .share-wrapper,.interact-container .collect-wrapper,.share-wrapper,.like-wrapper,.collect-wrapper,.reds-share', 24, 1.9],
    ['wx','视频号',/^(channels\.(weixin\.qq|wechat)|finder\.video\.qq)\.com$/, '.feed-item,.finder-feed,.video-container',
      '.feed-share,.share-btn,.feed-like,.finder-like,.like-btn,[class*="share-icon"],[class*="like-icon"]', 26, 1.9],
    ['tt','TikTok',/^tiktok\.com$/, 'article,[data-e2e="recommend-list-item-container"],[data-e2e="browse-video"]',
      '[data-e2e="share-icon"],[data-e2e="browse-share"],[data-e2e="share-button"],[data-e2e="like-icon"],[data-e2e="comment-icon"],[data-e2e="undefined-icon"]', 24, 2.3],
    ['x','X',/^(x|twitter)\.com$/, 'article,[data-testid="tweet"]',
      '[data-testid="bookmark"],[data-testid="removeBookmark"],[data-testid="like"],[data-testid="unlike"],[data-testid="reply"]', 19, 1.8],
    ['ig','Instagram',/^instagram\.com$/, 'article,[role="dialog"],[role="presentation"]',
      'svg[aria-label="分享"],svg[aria-label="Share"],svg[aria-label="保存"],svg[aria-label="Save"],svg[aria-label="评论"],svg[aria-label="Comment"]', 24, 1.95],
    ['yt','YouTube',/^youtube(-nocookie)?\.com$/, 'ytd-reel-video-renderer,ytm-shorts-lockup-view-model,#movie_player,.html5-video-player',
      '#share-button button,yt-reel-metapanel-view-model button,#like-button button', 24, 1.65],
    ['fb','Facebook',/^(facebook\.com|fb\.watch)$/, '[role="article"],[data-pagelet*="FeedUnit"],[role="dialog"]',
      '[role="button"][aria-label="分享"],[role="button"][aria-label="赞"],[role="button"][aria-label="Like"],[role="button"][aria-label="Share"]', 22, 2],
  ];
  const hostname = location.hostname.toLowerCase();
  const match = rules.find(([, ,re]) => hostname.split('.').some((_,i,a) => re.test(a.slice(i).join('.'))));
  const [id,name,,scope,targets,size,stroke] = match || ['web',hostname,null,'article,figure,.player','',21,2];
  const actions = '[aria-label*="分享"],[aria-label*="Share" i],[aria-label*="收藏"],[aria-label*="点赞"],[aria-label="Like" i],[aria-label="Comment" i],[aria-label="评论"],[aria-label="Send" i],[aria-label*="转发"]';
  const needle = [targets,actions].filter(Boolean).join(',');
  const button = 'button,[role="button"],a[href],input';
  const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
  const good = el => el && el.getBoundingClientRect().width > 8 && el.getBoundingClientRect().height > 8 &&
    getComputedStyle(el).visibility !== 'hidden';
  const beside = (el,v) => {
    const a=el.getBoundingClientRect(), b=v.getBoundingClientRect();
    return a.bottom>b.top-85 && a.top<b.bottom+180 && a.left<b.right+480 && a.right>b.left-120;
  };
  const single = (el,v) => ![...el.querySelectorAll('video')].some(other => other!==v && other.clientWidth>=120 && other.clientHeight>=78);
  // The detail toolbar outlives the media node, including during slide changes.
  const redRoot='.note-container,#noteContainer,.note-detail-mask';
  function redSlot(root){
    if(id!=='red'||!root?.matches(redRoot))return null;
    const shares=root.querySelectorAll('.interact-container :is(.share-wrapper,.reds-share,[aria-label*="分享"],[aria-label="Share" i]),.interact-container.share-wrapper,.note-bottom .share-wrapper,.engage-bar .share-wrapper');
    for(const icon of shares){
      if(!good(icon)||icon.closest(redRoot)!==root||icon.closest('.comments-container,.comment-item,[data-testid=comment]'))continue;
      const sample=icon.closest('.share-wrapper,button,[role=button]')||icon;
      let child=sample;
      for(let i=0;i<5&&child&&child!==root;i++,child=child.parentElement){
        const bar=child.parentElement;
        if(!bar||bar===root||bar.closest(button)||!good(bar))break;
        const css=getComputedStyle(bar);
        if(!css.display.includes('flex')||css.flexDirection.startsWith('column'))continue;
        if(child.clientWidth>110||!good(child))continue;
        if(!bar.matches('.interact-container,.buttons,.interactions,.interact-buttons,.engage-bar,.right,.share-container')&&
           !bar.querySelector('.like-wrapper,.collect-wrapper,.comment-wrapper,button:not(.share-wrapper)'))continue;
        let before=child.nextElementSibling;
        while(before?.hasAttribute('data-suizhen'))before=before.nextElementSibling;
        return {bar,sample,child,icon,before,kind:'row',detail:root};
      }
    }
    return null;
  }
  // A card stays put when the site removes or moves the preview video on hover.
  function previewSlot(v){
    if(!['dy','tt'].includes(id)||v.localName!=='video'||!isPreview(v))return null;
    const r=v.getBoundingClientRect();
    if(id==='dy'){
      // Search uses a temporary player, often inside a static masonry card.
      // Prefer the stable item even when its caption extends below the poster.
      const root=v.closest('li,[data-e2e="search-card"],[data-e2e="search-result-card"],article')||
        v.closest('[data-aweme-id],a[href*="/video/"]');
      if(root&&single(root,v)&&!root.matches('video,button,.xgplayer,.xgplayer-container')){
        const b=root.getBoundingClientRect();
        if(b.width>=120&&b.width<=r.width+96&&b.height>=80&&b.height<=r.height+260&&getComputedStyle(root).pointerEvents!=='none')
          return {bar:root,sample:v,kind:'preview',x:Math.max(8,Math.round(r.left-b.left)+12),y:Math.max(8,Math.round(r.top-b.top)+12)};
      }
    }
    let slot;
    for(let n=v.parentElement,i=0;n&&n!==document.body&&i<12;n=n.parentElement,i++){
      const box=n.getBoundingClientRect();
      if(box.width>r.width+50||box.height>r.height+105||!single(n,v))break;
      if(box.width<r.width-10||box.height<r.height-10||n.matches('video,picture,button,.xgplayer-container,.xgplayer,xg-player'))continue;
      const css=getComputedStyle(n);
      if(css.position==='static'||css.pointerEvents==='none')continue;
      slot={bar:n,sample:v,kind:'preview',x:Math.max(5,Math.round(r.left-box.left+12)),y:Math.max(5,Math.round(r.top-box.top+12))};
      if(n.matches('a[href],article,li,[data-e2e="search-card"],[data-aweme-id],[data-e2e="explore-item"]'))break;
    }
    return slot;
  }
  function findSlot(v) {
    if(id==='web') return null;
    if(id==='bili'){
      const bar=v.closest('.bpx-player-container,#bilibili-player')?.querySelector('.bpx-player-control-bottom-right');
      const sample=bar&&[...bar.children].filter(good).find(n=>n.matches('.bpx-player-ctrl-volume,.bpx-player-ctrl-setting,.bpx-player-ctrl-full')&&n.querySelector('svg,.bpx-common-svg-icon'))||
        bar?.querySelector('.bpx-player-ctrl-full,.bpx-player-ctrl-btn');
      if(good(sample) && sample.parentElement===bar)return {bar,sample,before:[...bar.children].find(n=>!n.hasAttribute('data-suizhen')&&good(n))||sample,kind:'player'};
    }
    // Keep hover previews alive when the pointer moves from the video to its button.
    if(isPreview(v)){
      const r=v.getBoundingClientRect();
      for(let n=id==='red' && v.localName!=='video' && v.localName!=='img'?v:v.parentElement;n&&n!==document.body;n=n.parentElement){
        const box=n.getBoundingClientRect();
        if(box.height>r.height+110 || box.width>r.width+60 || !single(n,v))break;
        const css=getComputedStyle(n);
        if(css.position!=='static' && css.pointerEvents!=='none' && box.width>=100 && box.height>=76 &&
           !n.matches('button,video,picture,svg,.xgplayer-container,.xgplayer')){
          return {bar:n,sample:v,kind:'preview',x:Math.max(5,Math.round(r.left-box.left+12)),y:Math.max(5,Math.round(r.top-box.top+12))};
        }
      }
    }
    if(id==='ks'){
      const detail=v.closest('.short-video-detail-container');
      const sample=detail?.querySelector('.short-video-info .interactive-container .share-item');
      if(good(sample) && single(detail,v)){
        const bar=sample.parentElement;
        const used=[...bar.children].filter(el=>!el.hasAttribute('data-suizhen')).reduce((sum,el)=>{
          const css=getComputedStyle(el);
          return sum+el.getBoundingClientRect().width+(parseFloat(css.marginLeft)||0)+(parseFloat(css.marginRight)||0);
        },0);
        const roomInView=innerWidth-bar.getBoundingClientRect().left-8;
        const endGap=parseFloat(getComputedStyle(bar.lastElementChild).marginRight)||0;
        const free=Math.min(bar.clientWidth,roomInView+endGap)-used;
        const width=sample.getBoundingClientRect().width;
        const gap=parseFloat(getComputedStyle(sample).marginRight)||14;
        let before=sample.nextElementSibling;
        while(before?.hasAttribute('data-suizhen'))before=before.nextElementSibling;
        const text=free>=width+11;
        if(free>=26)return {bar,sample,before,kind:'ks-action',gap:Math.min(gap,free-(text?width:18)),text};
      }
    }
    // TikTok Explore has a bare speaker at the bottom right, outside the player subtree.
    const cover=id==='tt' && v.closest('[class*="DivHeroCover"],[class*="DivVideoCover"]');
    const mute=cover && cover.querySelector('[class*="DivMuteIconContainer"]');
    if(good(mute) && mute.parentElement===cover && single(cover,v)){
      return {bar:cover,sample:mute,kind:'corner'};
    }
    const yt=v.closest('#movie_player,.html5-video-player');
    if(id==='yt' && yt && !v.closest('ytd-reel-video-renderer') && !location.pathname.startsWith('/shorts/')){
      const bar=yt.querySelector('.ytp-right-controls-right') || yt.querySelector('.ytp-right-controls');
      const sample=bar && [...bar.querySelectorAll('.ytp-button,button')].find(good);
      if(bar && sample && good(bar) && single(yt,v)) {
        let before=sample;
        while(before.parentElement!==bar) before=before.parentElement;
        return {bar,before,sample,kind:'player'};
      }
    }
    // Stop at the first feed boundary, including a second visible video.
    let node=v.parentElement;
    const seen=new Set();
    for(let level=0;node && node!==document.body && level<21;level++,node=node.parentElement){
      if(!single(node,v)) break;
      const rank=icon=>{
        const hint=[icon.getAttribute('aria-label'),icon.getAttribute('data-e2e'),icon.getAttribute('data-testid'),icon.getAttribute('class')].join(' ');
        if(/share|send|分享|转发/i.test(hint)) return 0;
        if(/bookmark|collect|收藏/i.test(hint)) return 1;
        return 2;
      };
      const hints=[...node.querySelectorAll(needle)].filter(icon=>!seen.has(icon));
      for(const icon of hints.sort((a,b)=>rank(a)-rank(b))){
        if(seen.has(icon)) continue;
        seen.add(icon);
        if(!good(icon) || !beside(icon,v)) continue;
        const ctl=icon.closest(button) || icon;
        let child=ctl;
        for(let depth=0;depth<7 && child && child!==node;depth++,child=child.parentElement){
          const bar=child.parentElement;
          if(!bar || bar.contains(v) || bar.closest(button) || !good(bar)) break;
          const siblings=[...bar.children].filter(n=>!n.hasAttribute('data-suizhen') && good(n));
          if(siblings.length<2 || siblings.length>18) continue;
          const cs=getComputedStyle(bar), col=cs.flexDirection.startsWith('column');
          const group=bar.matches('[role="group"],[role="toolbar"],.buttons,.interactions,.interact-container,.actions,#actions,.action-bar');
          const peers=siblings.filter(n=>n.matches(button+','+needle) || n.querySelector(button+','+needle));
          if(!group && peers.length<2) continue;
          if(!group && !cs.display.includes('flex') && !bar.matches('[class*="action" i],[class*="interact" i]')) continue;
          const box=child.getBoundingClientRect();
          if(box.width>220 || box.height>108 || box.width<12 || box.height<12) continue;
          if(id==='x' && !bar.matches('[role="group"]') && node.querySelector('[role=group]')?.contains(ctl)) continue;
          let before=child.nextElementSibling;
          while(before?.hasAttribute('data-suizhen')) before=before.nextElementSibling;
          if(id==='tt'&&col&&bar.getBoundingClientRect().right>v.getBoundingClientRect().left+v.clientWidth*.55)
            return {bar,sample:ctl,icon,child,kind:'rail',before:siblings[0]};
          if(id==='x'&&!col&&cs.display.includes('flex')){
            // Keep the native share and bookmark pair together in both states.
            return {bar,sample:ctl,icon,child,kind:'row',before:null};
          }
          if(id==='ig'&&!col){
            // A repost count can be a separate sibling. Never split the action row.
            const shapes=siblings.filter(n=>n.matches('svg')||n.querySelector('svg')||(n.matches(button)&&!/^\s*[\d.,万亿\s]+$/.test(n.textContent)));
            if(shapes.length<2)continue;
            const last=shapes.at(-1);
            return {bar,sample:last,child:last,kind:'row',before:null};
          }
          const inline=(id==='ig' || id==='x' || id==='red') && rank(icon)<2;
          return {bar,sample:ctl,icon,child,kind:col?'rail':'row',before:inline?before:null};
        }
      }
      if(node.matches('article,[role="article"],[data-testid="tweet"],ytd-reel-video-renderer')) break;
    }
    // A compact embedded player often has no separate share row.
    const player=v.closest('.xgplayer,.xgplayer-container,xg-player');
    if(player && single(player,v)){
      const bar=player.querySelector('xg-right-grid,.xg-right-grid,.xgplayer-controls-right');
      const sample=bar && [...bar.children].find(n=>!n.hasAttribute('data-suizhen') && good(n) && n.getBoundingClientRect().width<65);
      if(sample && good(bar)) return {bar,before:sample,sample,kind:'player'};
    }
    return null;
  }
  function reference(slot){
    const s=slot.sample;
    if(slot.kind==='ks-action')return s.querySelector('.c-icon')||s;
    const list=s.matches('svg,img')?[s]:[...s.querySelectorAll('svg,img,.bpx-common-svg-icon,.iconfont')];
    return list.find(n=>{const b=n.getBoundingClientRect();return b.width>=10&&b.width<70&&b.height>=10&&b.height<70&&good(n)})||slot.icon||s;
  }
  function theme(slot) {
    if(!slot) return {kind:'float',size:clamp(size,19,25),stroke,name,id};
    const {sample,bar,kind,child}=slot;
    if(kind==='preview')return {kind,size:id==='red'?15:clamp(size,19,25),stroke,name,id,left:slot.x,top:slot.y};
    if(kind==='ks-action'){
      const cs=getComputedStyle(sample),glyph=sample.querySelector('.c-icon');
      const size=clamp(glyph?.offsetWidth||17,15,20);
      return {name,id,kind,size,stroke:1.95,width:size,height:sample.offsetHeight,color:cs.color,
        font:cs.fontFamily,fontSize:parseFloat(cs.fontSize),weight:cs.fontWeight,
        text:slot.text,rightGap:slot.gap,gap:0,above:0};
    }
    if(kind==='corner'){
      const area=bar.getBoundingClientRect(),m=sample.getBoundingClientRect();
      return {name,id,kind,size:m.width,stroke:2.25,color:'white',width:m.width,height:m.height,
        right:Math.round(area.right-m.left+14),bottom:Math.round(area.bottom-m.bottom)};
    }
    const graphic=reference(slot) || sample;
    const g=graphic.getBoundingClientRect(), rect=sample.getBoundingClientRect();
    const px=clamp(Math.round(g.width>=14 && g.width<=40 ? g.width : size),16,38);
    const cs=getComputedStyle(sample), ink=getComputedStyle(graphic);
    const bg=[cs.backgroundColor,ink.backgroundColor,child && getComputedStyle(child).backgroundColor]
      .find(x=>x && x!=='transparent' && x!=='rgba(0, 0, 0, 0)');
    const vertical=kind==='rail';
    const round=vertical && id!=='ig' && (id==='tt'||id==='yt'||!!bg);
    const dim=clamp(Math.round(rect.width),px+6,round?52:44);
    const h=clamp(Math.round(rect.height),px+6,60);
    const iconColor = graphic.localName==='svg' && /^rgb/.test(ink.fill) && ink.fill!=='rgb(0, 0, 0)' && ink.fill!=='rgba(0, 0, 0, 0)' ? ink.fill : ink.color;
    const box=child?.getBoundingClientRect(), sibling=child && getComputedStyle(child);
    const showText=!!child?.innerText?.trim() && !['ig','x'].includes(id);
    const caption=showText && [...child.querySelectorAll('span,strong,p,small,div')].find(n=>!n.children.length && n.innerText?.trim());
    const labelStyle=caption?getComputedStyle(caption):cs;
    const likeInstagram=id==='ig' && vertical;
    const railSize=likeInstagram?px:round?clamp(Math.round((bg && rect.width) || dim),px+6,52):dim;
    return {name,id,kind,stroke,size:kind==='player'?clamp(Math.round(h*.54),20,28):id==='ig'?clamp(px,20,25):px,
      color:kind==='player'?'white':iconColor,
      font:labelStyle.fontFamily,weight:labelStyle.fontWeight,fontSize:clamp(parseFloat(labelStyle.fontSize)||12,11,15),
      round,bg:round ? bg || 'rgba(128,128,128,.15)' : 'transparent',
      width:kind==='player'?clamp(rect.width,32,56):id==='x'?32:vertical?railSize:id==='ig'?clamp(px+10,32,40):dim,
      height:kind==='player'?h:vertical?railSize:clamp(h,30,44),
      label:vertical && showText && box.height>=px+12,
      text:!vertical && showText && id==='fb' && bar.clientWidth>=310,
      gap:vertical?clamp(parseFloat(sibling.marginBottom)||0,0,36):0,
      above:vertical?clamp(parseFloat(sibling.marginTop)||0,0,28):0};
  }
  function title(v){
    if(id==='bili')return document.querySelector('h1.video-title,h1[title],h1')?.textContent?.trim()||document.title;
    const scopeNode=v.closest(scope) || v.closest('article,[role="article"],figure');
    const caption=scopeNode?.querySelector('[data-e2e="video-desc"],[data-e2e="browse-video-desc"],[data-testid="tweetText"],#detail-title,.note-title,.video-title,figcaption,h1,h2');
    const nameHint=v.getAttribute('title') || v.getAttribute('aria-label') || caption?.textContent?.trim();
    return (nameHint || document.title || name).replace(/\s+/g,' ').trim().slice(0,100);
  }
  function usable(v){
    const ksDetail=id==='ks' && /^\/short-video\/[\w-]{6,}\/?$/.test(location.pathname) &&
      v.closest('.short-video-wrapper .kwai-player-container');
    return !v.closest('.ad-showing,.ad-interrupting,[data-ad-slot],.login-bg,.video-ads,ytd-video-preview,.ytp-ad-player-overlay') &&
      !v.matches('.video-assistant') && (v.currentSrc || v.src || v.querySelector('source[src]') || v.readyState || v.srcObject || ksDetail);
  }
  function isPreview(v){
    if(document.fullscreenElement)return false;
    if(id==='red')return !!v.closest('.note-item,.feeds-page section,[data-note-id] .cover');
    if(id==='dy')return /^\/(?:root\/)?search(?:\/|$)/.test(location.pathname) && !new URLSearchParams(location.search).has('modal_id') && !v.closest('[data-e2e="video-detail"],[role="dialog"]');
    if(id==='tt')return !v.closest('[class*="DivHeroCover"],[class*="DivVideoCover"]') &&
      !!v.closest('[data-e2e="explore-item"],[data-e2e="user-post-item"],[data-e2e="search_video-item"],a[href*="/video/"]');
    return false;
  }
  globalThis.SZsite={id,name,findSlot,previewSlot,reference,theme,title,usable,isPreview,redRoot,redSlot};
})();
