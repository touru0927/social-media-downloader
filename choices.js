(()=>{
  let opened;
  const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const glyph=plus=>{
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox',plus?'0 0 18 18':'0 0 10 14');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',plus?'M3 9h12M9 3v12':'M2 5l3-3 3 3M2 9l3 3 3-3');svg.append(path);
    return svg;
  };
  const close=(focus=false)=>{
    if(!opened)return;
    const {button,panel}=opened;
    button.setAttribute('aria-expanded','false');
    button.removeAttribute('aria-controls');
    panel.removeAttribute('id');panel.inert=true;panel.style.pointerEvents='none';
    {
      const css=getComputedStyle(panel),from={opacity:css.opacity,transform:css.transform};
      const exit=panel.animate([from,{opacity:0,transform:reduced()?'none':'scale(.98)'}],{duration:reduced()?150:120,easing:'linear',fill:'forwards'});
      exit.finished.then(()=>panel.remove(),()=>panel.remove());
    }
    if(focus)button.focus({preventScroll:true});
    opened=null;
  };
  document.addEventListener('pointerdown',e=>{
    if(opened&&!opened.panel.contains(e.target)&&!(opened.button.closest('label.row')||opened.button).contains(e.target))close();
  },true);
  document.addEventListener('tab-switch',()=>close());
  window.addEventListener('blur',()=>close());
  document.addEventListener('keydown',e=>{
    if(!opened)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}
    if(e.key==='Tab')close();
  },true);
  for(const sel of document.querySelectorAll('select')){
    const token=sel.id==='tokens';
    sel.hidden=true;
    const button=document.createElement('button');
    button.type='button';button.className=token?'choice insert':'choice';
    button.id=sel.id+'-choice';
    button.setAttribute('aria-haspopup','listbox');
    button.setAttribute('aria-expanded','false');
    const value=document.createElement('span');
    if(!token)button.append(value);
    else button.title=sel.getAttribute('aria-label');
    button.append(glyph(token));
    const update=e=>{
      const text=sel.selectedOptions[0]?.textContent||'';
      button.setAttribute('aria-label',sel.getAttribute('aria-label')+(token?'':' '+text));
      if(!token&&text!==value.textContent){
        value.textContent=text;
        if(e?.type==='change')value.animate([{opacity:.4,transform:reduced()?'none':'translateY(3px)'},{opacity:1,transform:'none'}],{duration:reduced()?150:180,easing:'linear'});
      }
    };
    sel.after(button);update();sel.addEventListener('change',update);
    document.addEventListener('prefs-ready',update);
    function open(){
      if(opened?.button===button){close(true);return;}
      close();
      const panel=document.createElement('div');
      panel.className='choice-list';panel.setAttribute('role','listbox');
      panel.setAttribute('aria-label',sel.getAttribute('aria-label'));panel.id=sel.id+'-menu';
      button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded','true');
      opened={panel,button};
      for(const item of sel.options){
        if(!item.value)continue;
        const entry=document.createElement('button');
        entry.type='button';entry.tabIndex=-1;entry.setAttribute('role','option');
        entry.setAttribute('aria-selected',String(item.selected));
        const label=document.createElement('span');label.textContent=item.textContent;
        const suffix=document.createElement('small');
        if(sel.id==='quality')suffix.textContent=({'2160':'4K','1440':'2K','1080':'全高清','720':'高清','480':'标清'})[item.value]||'';
        entry.append(label,suffix);
        entry.onclick=()=>{
          for(const other of panel.children)other.setAttribute('aria-selected',String(other===entry));
          close(!token);sel.value=item.value;
          sel.dispatchEvent(new Event('change',{bubbles:true}));update();
        };
        panel.append(entry);
      }
      document.body.append(panel);
      const r=button.getBoundingClientRect();
      const bottom=Math.min(innerHeight,document.body.offsetHeight)-7;
      const below=bottom-r.bottom-3,over=r.top-10;
      const above=panel.offsetHeight>below && over>below;
      panel.style.maxHeight=Math.max(40,above?over:below)+'px';
      panel.style.right=Math.max(9,innerWidth-r.right-6)+'px';
      panel.style.top=(above?r.top-panel.offsetHeight-3:r.bottom+2)+'px';
      panel.style.transformOrigin=above?'right bottom':'right top';
      const highlight=n=>panel.style.setProperty('--highlight',(n.offsetTop-5)+'px');
      for(const entry of panel.children){
        entry.onpointerenter=entry.onfocus=()=>highlight(entry);
      }
      panel.onpointerleave=()=>{if(panel.contains(document.activeElement))highlight(document.activeElement)};
      const focus=n=>{n?.focus({preventScroll:true});if(n&&panel.scrollHeight>panel.clientHeight)panel.scrollTop=Math.max(0,n.offsetTop-(panel.clientHeight-n.offsetHeight)/2)};
      focus(panel.querySelector('[aria-selected=true]')||panel.firstElementChild);
      void panel.offsetWidth;
      panel.classList.add('ready');
      panel.animate([{opacity:0,transform:reduced()?'none':'translateY('+(above?4:-4)+'px) scale(.96)'},{opacity:1,transform:'none'}],{duration:reduced()?150:200,easing:'linear'});
      panel.onkeydown=e=>{
        const current=document.activeElement;
        const next={ArrowUp:current.previousElementSibling||panel.lastElementChild,ArrowDown:current.nextElementSibling||panel.firstElementChild,
          Home:panel.firstElementChild,End:panel.lastElementChild}[e.key];
        if(next){e.preventDefault();focus(next);}
      };
    }
    button.onclick=e=>{e.preventDefault();open()};
    button.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open()}};
    const row=button.closest('label.row');
    if(row)row.onclick=e=>{if(button.contains(e.target))return;e.preventDefault();open()};
  }
})();
