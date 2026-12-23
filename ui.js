(() => {
  const make=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text) node.textContent=text;
    return node;
  };
  const glyphs={
    bili:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    dy:'M12 3v12m-5.5-5.5L12 15l5.5-5.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15',
    ks:'M12 3v12M6.8 10l5.2 5.2 5.2-5.2M5 19.5h14',
    red:'M12 2.7v12.6m-5-5 5 5 5-5M3.5 14.5v3.8a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-3.8',
    tt:'M12 3.5v12m-5.25-5.3L12 15.5l5.25-5.3M4.5 15v3.5c0 .9.6 1.5 1.5 1.5h12c.9 0 1.5-.6 1.5-1.5V15',
    ig:'M12 2.6v13.2m-6-5.9 6 6 6-6M2.5 15v3a3 3 0 0 0 3 3h13a3 3 0 0 0 3-3v-3',
    yt:'M12 3v13m-6-6 6 6 6-6M4 20h16',
    x:'M12 2.75v12.5M6.25 9.5 12 15.25l5.75-5.75M3 14.75v4A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75v-4',
    fb:'M12 3v12m-5-5 5 5 5-5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    web:'M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
    cancel:'M7 7l10 10M7 17 17 7',done:'M4 12.5 9.5 18 20 6'
  };
  function icon(which,size,stroke){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('width',size);
    svg.setAttribute('height',size);
    svg.setAttribute('aria-hidden','true');
    for(const [k,val] of Object.entries({d:glyphs[which],fill:'none',stroke:'currentColor','stroke-width':stroke,'stroke-linecap':which==='yt'?'square':'round','stroke-linejoin':'round'})) path.setAttribute(k,val);
    svg.append(path);
    return svg;
  }
  // Fit the actual path inside its SVG viewport, including asymmetric padding.
  function center(n){
    let r=n.getBoundingClientRect();
    if(n.localName==='svg'&&n.getScreenCTM){
      try{
        const m=n.getScreenCTM(),b=n.getBBox();
        if(m&&b.width>0&&b.height>0&&b.width<=80&&b.height<=80){
          const c=new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(m);
          if(Math.abs(c.x-r.x-r.width/2)<7&&Math.abs(c.y-r.y-r.height/2)<7)return c;
        }
      }catch{}
    }
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  }
  const styleText=':host{line-height:1;color-scheme:light dark}*,*::before,*::after{box-sizing:border-box}'+
    'button{all:unset;cursor:pointer;display:inline-flex;justify-content:center;align-items:center;vertical-align:middle;font:inherit;color:inherit;touch-action:manipulation}'+
    'button:focus-visible{outline:2px solid currentColor;outline-offset:3px}button:active{transform:scale(.95)}'+
    'button>span{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;transition:background-color .16s linear,color .16s linear,opacity .16s linear}'+
    'button:hover>span{background:color-mix(in srgb,currentColor 10%,transparent)}button.row.x:hover>span{background:#1d9bf01c;color:#1d9bf0}'+
    '.ks-action{gap:7px;position:relative}.ks-action:after{content:"";position:absolute;inset:-7px -4px}.ks-action:hover{color:#fff}.ks-action:hover>span{background:none}'+
    '.player{height:100%;opacity:.94;filter:drop-shadow(0 1px 2px #0005)}.player:hover{opacity:1}.player:hover>span{background:none}'+
    '.rail{flex-direction:column;gap:4px}.rail:hover>span{opacity:.78}.ig:hover>span{opacity:.6;background:none}'+
    '.rail.ig,.corner{position:relative}.rail.ig:after,.corner:after{content:"";position:absolute;inset:-8px}'+
    '.corner{filter:drop-shadow(0 1px 2px #0006)}.corner:hover>span{background:none;opacity:.82}'+
    '.corner.tt{opacity:1;transition:transform .16s linear,opacity .16s linear}.corner.tt:hover{transform:scale(1.08)}'+
    'b{font:inherit;font-size:12px;line-height:1.25;white-space:nowrap}.row b{font-size:14px;padding-right:8px}'+
    '.float{color:white}.float>span{width:37px;height:37px;background:#2c2c2e}'+
    '.float.dy{border-radius:50%}.float.dy:focus:not(:focus-visible){outline:none}.float.dy:focus-visible{outline:2px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #12141a99}'+
    '.float.yt>span,.float.fb>span,.float.web>span{width:35px;height:35px;border-radius:9px}'+
    '.float:hover>span{background:#48484a}'+
    '.float.ig>span{width:34px;height:34px}'+
    '.float.red>span{width:23px;height:23px}'+
    'button>span{position:relative}.busy>span{opacity:.94}.submitted>span{opacity:.65}button.choosing>span{box-shadow:0 0 0 3px color-mix(in srgb,currentColor 15%,transparent)}'+
    '.meter{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-90deg);pointer-events:none;overflow:visible}.meter circle{stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset 180ms linear}'+
    '.done path{stroke-dasharray:1;animation:draw 280ms linear}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}'+
    '@media(prefers-reduced-motion:reduce){.corner.tt:hover{transform:none}}'+
    '@media(prefers-reduced-motion:reduce){button>span{transition:none}button:active{transform:none}}';
  const noBubble=event=>event.stopPropagation();
  function createButton(onAction){
    const host=make('span');
    const root=host.attachShadow({mode:'closed'});
    const btn=make('button'), box=make('span'), label=make('b');
    btn.type='button';
    btn.append(box,label);
    root.append(make('style','',styleText),btn);
    for(const type of ['mousedown','pointerdown','pointerup','mouseup','touchstart','touchend','dblclick','keydown','keyup','pointerover','mouseover']) btn.addEventListener(type,noBubble);
    btn.addEventListener('click',e=>{
      e.stopPropagation();e.preventDefault();
      if(e.isTrusted && chrome.runtime?.id) onAction(e.shiftKey);
    });
    host.addEventListener('sz-catch',()=>{
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
        box.animate([1,.9,1].map(k=>({transform:'scale('+k+')'})),{duration:240,easing:'linear'});
    });
    let ring;
    let p, state='idle', status='', prev='';
    function paint(mode,info=''){
      state=mode;status=info;
      if(!p) return;
      const running=mode==='busy';
      const text=running?'取消下载':mode==='done'?'已保存':mode==='submitted'?'已提交到浏览器下载列表':host.dataset.album?(p.id==='red'?'下载这篇笔记的媒体':'下载图文与实况照片'):'下载当前视频';
      btn.className=[p.kind==='preview'?'float':p.kind,p.id,mode].join(' ');
      btn.title=running?info+' · '+text:text;
      btn.setAttribute('aria-label',text);
      host.title=btn.title;
      if(host.dataset.state!==mode)host.dataset.state=mode;
      label.textContent=(p.label||p.text)?(running?'取消':mode==='done'?'完成':'下载'):'';
      label.hidden=!label.textContent;
      const key=running?'cancel':mode==='done'?'done':p.id;
      if(key!==prev){
        const glyph=icon(key,p.size,p.stroke);
        box.replaceChildren(glyph);prev=key;ring=null;
        if(key==='done')glyph.firstChild.setAttribute('pathLength','1');
        if(running){
          const ns=glyph.namespaceURI,meter=document.createElementNS(ns,'svg');
          ring=document.createElementNS(ns,'circle');
          meter.setAttribute('class','meter');meter.setAttribute('viewBox','0 0 24 24');
          meter.setAttribute('aria-hidden','true');
          for(const axis of ['width','height'])meter.setAttribute(axis,String(p.size+3));
          for(const [k,v] of Object.entries({cx:12,cy:12,r:10.5,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round',pathLength:1}))ring.setAttribute(k,v);
          meter.append(ring);box.append(meter);
        }
      }
      if(ring){
        const percent=info.match(/(\d+(?:\.\d+)?)%/);
        ring.style.strokeDashoffset=percent?String(1-Math.min(100,+percent[1])/100):'1';
        ring.style.visibility=percent?'visible':'hidden';
      }
    }
    let shift=0;
    function align(slot){
      if(!slot||!['row','rail','player','ks-action','corner'].includes(slot.kind))return;
      const target=SZsite.reference(slot),glyph=box.querySelector('svg');
      if(!target||!glyph||!target.isConnected||!glyph.isConnected)return;
      const axis=slot.kind==='rail'?'x':'y';
      const offset=center(target)[axis]-center(glyph)[axis];
      const value=Math.round((shift+offset)*2)/2;
      if(Math.abs(value)>Math.min(18,(axis==='x'?host.offsetWidth:host.offsetHeight)*.48))return;
      if(value!==shift){
        shift=value;
        host.style.setProperty('translate',axis==='x'?shift+'px 0':'0 '+shift+'px','important');
      }
    }
    function mount(slot){
      shift=0;
      p=SZsite.theme(slot);
      host.dataset.suizhen=p.id;
      host.dataset.placement=p.kind;
      const floating=!slot||p.kind==='preview';
      host.style.cssText='all:initial!important;box-sizing:border-box!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;vertical-align:middle!important;pointer-events:auto!important;'+
        (p.kind==='preview'?'position:absolute!important;z-index:999!important;left:'+p.left+'px!important;top:'+p.top+'px!important;':
          floating?'position:fixed!important;z-index:2147483600!important;':
          p.kind==='corner'?'position:absolute!important;z-index:4!important;right:'+p.right+'px!important;bottom:'+p.bottom+'px!important;':
          'position:relative!important;align-self:center!important;margin-top:'+p.above+'px!important;margin-bottom:'+p.gap+'px!important;');
      // X mixes top-aligned and vertically centered actions. Let native controls
      // alone set the row height, with room for a larger hit area outside the line.
      if(p.kind==='row'&&p.id==='x'){
        host.style.setProperty('width',p.width+'px','important');
        host.style.setProperty('align-self','stretch','important');
        host.style.setProperty('contain','size','important');
      }
      if(p.kind==='row'&&p.id==='ig')host.style.setProperty('margin-inline-start','6px','important');
      if(p.rightGap)host.style.setProperty('margin-right',p.rightGap+'px','important');
      if(p.kind==='ks-action'){
        host.style.setProperty('color',p.color,'important');
        btn.style.color='';
      }else btn.style.color=p.color||'white';
      btn.style.fontFamily=p.font || 'system-ui,sans-serif';
      btn.style.fontWeight=p.weight||'500';
      label.style.fontSize=(p.fontSize||12)+'px';
      box.style.width=floating?'':p.width+'px';
      box.style.height=floating?'':p.height+'px';
      box.style.backgroundColor=p.round?p.bg:'';
      btn.style.textShadow=p.kind==='rail' && !p.round?'0 1px 3px #0004':'';
      prev='';
      paint(state,status);
      const parent=slot?.bar || document.fullscreenElement || document.body;
      if(parent && parent.localName!=='video') parent.insertBefore(host,slot?.before||null);
    }
    function pin(slot){
      // Static cards can share an offsetParent. Compute offsets without
      // changing the page's positioning context or its native hit targets.
      if(slot?.kind!=='preview'||p.id!=='dy'||!host.isConnected)return;
      const b=slot.bar.getBoundingClientRect(),h=host.getBoundingClientRect();
      if(!h.width||!h.height)return;
      const left=b.left+Math.max(6,b.width-h.width-12);
      for(const [axis,value] of [['left',left-h.left],['top',b.top+slot.y-h.top]]){
        if(Math.abs(value)>.5)host.style.setProperty(axis,(parseFloat(host.style[axis])+value)+'px','important');
      }
    }
    function position(r){
      const search=p.id==='dy'&&host.dataset.album&&SZsite.isPreview(host);
      const left=!search&&['ig','tt','dy','ks','yt','red'].includes(p.id);
      const x=Math.max(6,Math.min(innerWidth-45,left?r.left+12:r.right-49));
      const y=Math.max(6,Math.min(r.bottom-41,r.top+12<6?12:r.top+12));
      const pointX=x+18,pointY=y+18;
      const top=document.elementFromPoint(pointX,pointY);
      const hidden=pointX<1 || pointY<1 || pointX>=innerWidth || pointY>=innerHeight || pointY>r.bottom || !top ||
        (top!==host && !!top.closest('[aria-modal="true"],dialog[open],header,nav') && !top.closest('[aria-modal="true"],dialog[open],header,nav')?.querySelector('video'));
      host.style.setProperty('visibility',hidden?'hidden':'visible','important');
      host.style.setProperty('left',Math.round(x)+'px','important');
      host.style.setProperty('top',Math.round(y)+'px','important');
    }
    return {host,mount,position,paint,align,pin};
  }

  let notice,timer;
  function hide(){
    clearTimeout(timer);
    notice?.remove();notice=null;
  }
  function notify(text,action,callback,delay=3600,detail=''){
    hide();
    const parent=document.fullscreenElement||document.body;
    if(!parent || parent.localName==='video') return;
    notice=make('div');
    notice.dataset.suizhen='notice';
    notice.style.cssText='all:initial!important;position:fixed!important;bottom:clamp(22px,9vh,96px)!important;left:50%!important;transform:translateX(-50%)!important;z-index:2147483647!important;max-width:94vw!important;width:max-content!important;display:block!important;';
    const root=notice.attachShadow({mode:'closed'});
    const css=make('style','',styleText+
      'section{position:relative;display:flex;align-items:center;gap:12px;max-width:min(430px,94vw);padding:12px 14px 12px 16px;border-radius:13px;color:#fff;background:#242426;box-shadow:0 3px 14px #0002;font:500 14px/1.5 system-ui,"Microsoft YaHei UI",sans-serif;animation:arrive .18s linear;overflow:hidden}'+
      '@keyframes arrive{from{opacity:0;transform:translateY(6px)}}section:after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:#409cff;transform-origin:left;transform:scaleX(var(--progress,0));transition:transform .2s linear}@media(prefers-reduced-motion:reduce){section{animation:none}section:after{transition:none}}'+
      'p{margin:4px 0 0;font-size:12px;color:#d1d1d6;line-height:1.6}.go{flex:none;color:#78baff;padding:6px 4px;font-weight:600;font-size:14px}.go:hover{color:white}.close{color:#c7c7cc;flex:none;width:26px;height:26px;border-radius:50%;background:#3a3a3c}.close:hover{color:white}');
    const panel=make('section'), msg=make('div','',text);
    msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
    if(detail) msg.append(make('p','',detail));
    panel.append(msg);
    const add=(label,cls,click)=>{
      const b=make('button',cls,label);
      b.type='button';b.addEventListener('click',e=>{e.stopPropagation();if(e.isTrusted){hide();click?.();}});
      panel.append(b);return b;
    };
    if(action)add(action,'go',callback);
    const close=add('','close');
    close.setAttribute('aria-label','关闭');close.append(icon('cancel',20,2));
    root.append(css,panel);parent.append(notice);
    if(delay>0)timer=setTimeout(hide,delay);
    return value=>{if(msg.firstChild) msg.firstChild.textContent=value;const percent=value.match(/(\d+(?:\.\d+)?)%/);panel.style.setProperty('--progress',percent?String(Math.min(1,Number(percent[1])/100)):'0');};
  }
  globalThis.SZui={createButton,notify,hide};
})();
