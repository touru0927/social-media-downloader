// Per-click preferences live only for this dialog. No video pixels are read.
(()=>{
  const styleText=`:host{color-scheme:light dark}
*{box-sizing:border-box}
section{
  font:14px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei UI',sans-serif;
  user-select:none;direction:ltr;text-align:left;color:var(--text);border-radius:18px;background:var(--paper);
  box-shadow:0 0 0 .5px var(--line),0 4px 12px #0002,0 24px 60px #0005;overflow:hidden;
}
.platform{stroke:none;width:18px;height:18px;flex:none}
.platform.red{width:34px;height:28px}
.platform.yt{width:25px;height:25px}
.platform.x{width:18px;height:18px}
header{height:28px;gap:8px}
h2{flex:1}
::selection{background:var(--selected);color:var(--buttonInk)}
article{max-height:calc(100vh - 24px);overflow:auto;overscroll-behavior:contain;padding:16px}
button,input{font:inherit;color:inherit;border:0;margin:0;background:none;padding:0;appearance:none}
button{display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;transition:background-color .12s linear,color .16s linear}
button:focus-visible:not(.initial-focus){outline:2px solid var(--tint);outline-offset:2px}
button.initial-focus{outline:none}
svg{display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round;width:17px;height:17px;flex:none}
header,.field,.line{display:flex;align-items:center}
header{justify-content:space-between}
h2{font-size:15px;line-height:20px;margin:0;font-weight:600}
.close{border-radius:50%;color:var(--secondary);background:var(--fill);width:28px;height:28px}
.close:hover{background:var(--hover)}
.close svg{stroke-width:2.3;width:16px;height:16px}
.field{height:40px;gap:9px;margin-top:12px;padding:0 11px;background:var(--fill);border-radius:10px;cursor:text;color:var(--secondary)}
.field input{flex:1;min-width:0;color:var(--text);height:100%;outline:none;caret-color:var(--tint);text-overflow:ellipsis;user-select:text}
.field:focus-within{outline:1.5px solid var(--tint);color:var(--tint)}
.ext{font-size:13px}
.group{margin-top:16px}
.label{margin-bottom:6px;font-size:12px;line-height:16px;color:var(--secondary)}
.stack{display:grid;gap:6px;position:relative;isolation:isolate}
.selection{position:absolute;left:0;top:0;pointer-events:none;border-radius:8px;background:var(--active);box-shadow:0 1px 2px #0001,0 2px 6px #0000000f;z-index:1}
.line button[aria-pressed=true]{color:var(--text);font-weight:600}
@media(forced-colors:active){.selection{outline:2px solid Highlight}}
.line{padding:2px;border-radius:10px;background:var(--track)}
.line button{flex:1;position:relative;z-index:2;min-width:0;padding:0 3px;min-height:30px;border-radius:8px;font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
.line button[aria-pressed=false]+button[aria-pressed=false]::before{content:'';position:absolute;left:0;top:20%;height:60%;width:1px;background:var(--divider)}
.quality button{flex-direction:column;min-height:40px;line-height:17px}
.quality small{font-size:11px;line-height:14px;font-weight:400;color:var(--secondary)}
.line button span,.line button small{max-width:100%;overflow:hidden;text-overflow:ellipsis}
.line button[aria-pressed=false]:hover{background:color-mix(in srgb,var(--hover) 55%,transparent)}
.line button:focus-visible{outline:2px solid var(--tint);outline-offset:1px}
.save{width:100%;margin-top:18px;gap:6px;height:42px;border-radius:11px;background:var(--selected);color:var(--buttonInk);font-weight:600;font-size:15px;transition:background-color 120ms linear,transform 160ms linear;font-variant-numeric:tabular-nums}
.save svg{stroke-width:2}
.save:hover{background:var(--buttonHover)}
.save:active{transform:scale(.98);transition-duration:60ms}
.save:disabled{background:var(--fill);color:var(--secondary);cursor:default}
.size:empty,.ext:empty{display:none}
@media(max-width:350px){article{padding:12px}.line button{font-size:12px}}
@media(prefers-reduced-motion:reduce){.save:active{transform:none}}
@media(forced-colors:active){section,.line button,.save{border:1px solid ButtonText}.line button[aria-pressed=true]{outline:2px solid Highlight}}
`;
  function el(tag,text,cls){
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function svg(name,attr){
    const n=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attr))n.setAttribute(k,v);
    return n;
  }
  function icon(d){
    const n=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
    n.append(svg('path',{d}));return n;
  }
  let dismiss;
  function choose(meta,anchor,signal){
    signal.throwIfAborted();dismiss?.();
    return new Promise(resolve=>{
      const host=el('div'),on=new AbortController(),listen={signal:on.signal,capture:true};
      const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
      host.dataset.suizhen='picker';
      host.style.cssText='all:initial!important;position:fixed!important;display:block!important;width:min(340px,calc(100vw - 24px))!important;z-index:2147483647!important;pointer-events:auto!important;';
      const root=host.attachShadow({mode:'closed'}),shell=el('section'),panel=el('article');
      shell.setAttribute('role','dialog');shell.setAttribute('aria-label',meta.album?'保存图文':'下载视频');
      shell.append(panel);
      const head=el('header'),close=el('button','','close');
      close.append(icon('M5 5l14 14M19 5 5 19'));
      close.setAttribute('aria-label','取消');head.append(SZappearance.bind(shell,anchor,on.signal),el('h2',meta.album?'保存图文':'下载视频'),close);
      const title=el('input'),field=el('label','','field');
      title.value=meta.name;title.maxLength=110;title.spellcheck=false;
      title.setAttribute('aria-label','文件名');title.autocomplete='off';title.title=meta.name;
      const suffix=el('span','','ext');field.append(title,suffix);
      panel.append(head,field);
      const selected={...meta.defaults,part:'all'};
      const hint=el('span','','size'),save=el('button','下载','save');
      save.append(hint);
      const size=bytes=>!Number.isFinite(bytes)||bytes<=0?'':bytes<1048576?Math.max(1,Math.round(bytes/1024))+' KB':(bytes/1048576).toFixed(1)+' MB';
      save.prepend(icon('M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'));
      function refresh(){
        save.disabled=!title.value.trim();
        const quality=meta.sizes.find(v=>v.side===selected.quality);
        const audio=selected.format==='m4a';
        const ext=meta.album?'':selected.format==='source'?quality?.ext||meta.ext:selected.format;
        suffix.textContent=ext?'.'+ext:'';
        const amount=meta.album?(selected.part==='all'?meta.album+' 项':''):
          audio||selected.format==='mp4'&&ext!==quality?.ext?'':size(quality?.bytes);
        const display=amount?'· '+amount:'';
        if(hint.textContent!==display){
          hint.textContent=display;
          if(hint.isConnected&&display)hint.animate([{opacity:0,transform:reduced()?'none':'translateY(6px)'},{opacity:1,transform:'none'}],{duration:reduced()?150:180,easing:'linear'});
        }
        save.title=meta.adaptive&&!selected.quality&&!audio?(meta.buffered?'已缓冲完整 · '+meta.current:'优先下载文件，缺失时等待缓冲'):'';
      }
      const syncGroups=[];
      function group(label,key,items){
        const box=el('div','','group '+key),stack=el('div','','stack');
        stack.setAttribute('role','group');stack.setAttribute('aria-label',label);
        const capacity=innerWidth<340||parseFloat(getComputedStyle(document.documentElement).fontSize)>19? (items.length>3?2:3):key==='quality'?3:4;
        const indicator=el('div','','selection');
        indicator.setAttribute('aria-hidden','true');stack.append(indicator);
        function syncSelection(animate=false){
          const b=stack.querySelector('button[aria-pressed=true]');
          if(!b||!stack.isConnected)return;
          // Move only the painted highlight. Animating a transform under the
          // text can promote adjacent labels and change their font smoothing.
          const bounds={left:b.offsetLeft+'px',top:b.offsetTop+'px',width:b.offsetWidth+'px',height:b.offsetHeight+'px'};
          if(Object.keys(bounds).every(k=>indicator.style[k]===bounds[k]))return;
          const css=getComputedStyle(indicator);
          const from={left:css.left,top:css.top,width:css.width,height:css.height};
          for(const animation of indicator.getAnimations())animation.cancel();
          Object.assign(indicator.style,bounds);
          if(animate&&!reduced())indicator.animate([from,bounds],{duration:260,easing:'linear'});
        }
        const resize=new ResizeObserver(()=>syncSelection());
        resize.observe(stack);
        on.signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
        syncGroups.push(syncSelection);
        const per=Math.ceil(items.length/Math.ceil(items.length/capacity));
        for(let i=0;i<items.length;i+=per){
          const row=el('div','','line');stack.append(row);
          for(const [value,caption,playing,bytes] of items.slice(i,i+per)){
            const btn=el('button');
            btn.append(el('span',caption));
            if(playing||size(bytes))btn.append(el('small',playing?'当前播放':size(bytes)));
            if(playing)btn.dataset.playing='';
            btn.setAttribute('aria-pressed',String(selected[key]===value));
            btn.onclick=e=>{
              if(!e.isTrusted||selected[key]===value)return;
              selected[key]=value;
              stack.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
              btn.setAttribute('aria-pressed','true');
              syncSelection(true);refresh();
            };
            row.append(btn);
          }
        }
        box.append(el('div',label,'label'),stack);panel.append(box);
      }
      if(meta.album){
        if(meta.motion)group('保存内容','part',[['all','全部'],['still','仅图片'],['motion','仅动态视频']]);
      }else{
        selected.quality=meta.adaptive?0:meta.sizes[0]?.side||0;
        const options=[...meta.sizes].sort((a,b)=>b.side-a.side).map(r=>[r.side,r.side+'p',r.playing,r.bytes]);
        if(meta.adaptive)options.unshift([0,'自动']);
        if(options.length)group('画质','quality',options);
        group('格式','format',[['source','原格式'],['mp4','MP4'],['m4a','音频 M4A']]);
      }
      panel.append(save);
      root.append(el('style',styleText),shell);
      (document.fullscreenElement||document.body).append(host);
      // A preview player may move to another card as soon as the pointer leaves.
      const anchorRect=meta.anchorRect||anchor.getBoundingClientRect();
      let origin,openAnim,offset;
      anchor.setAttribute('data-picker-open','');
      const position=()=>{
        const r=anchorRect,box=host.getBoundingClientRect();
        const px=r.width?r.left+r.width/2:innerWidth/2,py=r.height?r.top+r.height/2:innerHeight/2;
        const x=r.width?(r.right>=box.width+12?r.right-box.width:r.left):(innerWidth-box.width)/2;
        const above=r.top>=box.height+22||r.top>innerHeight-r.bottom&&r.bottom+22+box.height>innerHeight;
        const y=r.height?(above?r.top-box.height-10:r.bottom+10):(innerHeight-box.height)/2;
        const left=Math.max(12,Math.min(innerWidth-box.width-12,x)),top=Math.max(12,Math.min(innerHeight-box.height-12,y));
        host.style.setProperty('left',left+'px','important');host.style.setProperty('top',top+'px','important');
        offset=above?6:-6;
        origin=(px-left)+'px '+(py-top)+'px';shell.style.transformOrigin=origin;
      };
      function done(result){
        if(on.signal.aborted)return;
        on.abort();dismiss=null;
        host.style.setProperty('pointer-events','none','important');
        anchor.removeAttribute('data-picker-open');
        if(host.isConnected&&!signal.aborted){
          const current=getComputedStyle(shell),start={opacity:current.opacity,transform:current.transform};
          openAnim?.cancel();
          host.removeAttribute('data-suizhen');shell.inert=true;
          const frames=reduced()?[{opacity:start.opacity},{opacity:0}]:result?
            [start,{offset:.6,opacity:Math.min(.9,Number(start.opacity))},{opacity:0,transform:'scale(.08)'}]:
            [start,{opacity:0,transform:'scale(.96)'}];
          const end=shell.animate(frames,{duration:reduced()?150:result?300:160,easing:'linear',fill:'forwards'});
          end.finished.then(()=>{
            host.remove();
            if(result&&anchor.isConnected&&!reduced()&&!anchor.hasAttribute('data-picker-open'))
              anchor.dispatchEvent(new Event('sz-catch'));
          },()=>host.remove());
        }else host.remove();
        resolve(result);
      }
      const cancel=()=>done(null);dismiss=cancel;
      const finish=()=>{if(!save.disabled)done({...selected,quality:selected.quality||meta.defaults.quality,name:title.value.trim(),exact:!!selected.quality})};
      signal.addEventListener('abort',cancel,{once:true,signal:on.signal});
      document.addEventListener('pointerdown',e=>{if(e.isTrusted&&!e.composedPath().includes(host))cancel()},listen);
      document.addEventListener('keydown',e=>{
        if(!e.isTrusted)return;
        save.classList.remove('initial-focus');
        if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();return;}
        if(!e.composedPath().includes(host))return;
        if(e.key==='Enter'&&!e.isComposing&&root.activeElement===title){e.preventDefault();finish();}
      },listen);
      for(const event of ['pointerdown','click','keydown','keyup','mousedown','pointerup','touchstart','wheel'])host.addEventListener(event,e=>e.stopPropagation());
      window.addEventListener('resize',position,listen);window.addEventListener('pagehide',cancel,listen);
      close.onclick=e=>{if(e.isTrusted)cancel()};save.onclick=e=>{if(e.isTrusted)finish()};
      title.oninput=refresh;
      refresh();position();for(const sync of syncGroups)sync();
      openAnim=shell.animate([
        {opacity:0,transform:reduced()?'none':'translateY('+offset+'px) scale(.94)'},{opacity:1,transform:'none'}
      ],{duration:reduced()?150:300,easing:'linear'});
      const ro=new ResizeObserver(position);
      ro.observe(shell);on.signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
      // Keep Enter available right away. The first keyboard action restores
      // the visible focus indicator even when the dialog opened automatically.
      save.classList.add('initial-focus');save.focus({preventScroll:true});
    });
  }
  globalThis.SZpicker={choose};
})();
