(()=>{
  const el=id=>document.getElementById(id);
  const field=el('link'),go=el('go'),msg=el('feedback'),pane=el('wxPane'),clear=el('clear'),retry=el('replaceLink');
  const caption=go.querySelector('span'),feedback=msg.parentElement;
  const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const send=message=>chrome.runtime.sendMessage(message).catch(()=>null);
  let busy=false,last=0,completed=0,restored=false;
  const show=(text,error=false,yuanbao=false)=>{
    const entering=error&&!msg.hasAttribute('data-error');
    msg.textContent=text||'';msg.toggleAttribute('data-error',error);
    retry.hidden=!error||busy||yuanbao;
    retry.firstChild.textContent=SZwx.parse(field.value)?'改用视频直链':'重新输入';
    field.setAttribute('aria-invalid',String(error&&!yuanbao));
    if(!entering||!feedback.offsetHeight)return;
    feedback.getAnimations().forEach(a=>a.cancel());
    const from={opacity:0},to={opacity:1};
    if(!reduced()){
      if(!yuanbao)el('wxForm').querySelector('.linkBox').animate([0,-4,4,-4,4,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:260,easing:'linear'});
      Object.assign(from,{height:'0px',paddingBlock:'0px',marginTop:'0px',overflow:'clip'});
      Object.assign(to,{height:feedback.offsetHeight+'px',paddingBlock:'10px',marginTop:'10px',overflow:'clip'});
    }
    feedback.animate([from,to],{duration:reduced()?150:220,easing:'linear'});
  };
  function controls(state={}){
    const url=SZwx.parse(field.value);
    const percent=state.text?.match(/(\d+(?:\.\d+)?)%/);
    const saved=!!state.complete;
    go.disabled=busy||!url;
    go.classList.toggle('busy',busy);go.classList.toggle('saved',saved);
    go.style.setProperty('--fraction',saved?1:busy&&percent?Math.min(1,Number(percent[1])/100):0);
    const value=saved?'已保存':busy?(percent?'下载中 '+percent[0]:/保存|写入/.test(state.text)?'保存中':'解析中'):'解析下载';
    if(caption.textContent!==value){
      caption.textContent=value;
      caption.animate([{opacity:0},{opacity:1}],{duration:150,easing:'linear'});
    }
    field.readOnly=busy;el('wxPrivacy').hidden=!!(url&&!SZwx.short(url));
    clear.hidden=!field.value&&!busy;
    clear.classList.toggle('busy',busy);
    clear.title=busy?'取消':'清空';clear.setAttribute('aria-label',clear.title);
    return url;
  }
  function render(state){
    if(!state||state.at<last||Date.now()-state.at>600000)return;
    restored=!!state.retryId&&!chrome.extension?.inIncognitoContext;
    if(restored&&!field.value&&/^[\w-]{3,100}$/.test(state.retryId)){
      field.value='https://weixin.qq.com/sph/'+state.retryId;
    }
    last=state.at;busy=!!state.busy;
    el('workTitle').textContent=state.title||'';
    if(state.complete){
      field.value='';
      const folder=el('folder');
      if(folder&&state.at!==completed&&Date.now()-state.at<5000){
        completed=state.at;folder.classList.add('new');
        if(!reduced())folder.animate([1,1.15,1].map(x=>({transform:'scale('+x+')'})),{duration:360,easing:'linear'});
      }
    }
    controls(state);show(state.text,state.error,state.yuanbao);
  }
  function input(){
    if(busy)return;
    if(restored){restored=false;send({type:'wx-clear'})}
    last=Date.now();el('workTitle').textContent='';
    const cleaned=field.value.replace(/\[[^\]\n]*\]\((https:\/\/[^\s)]+)\)/gi,'$1');
    if(cleaned!==field.value)field.value=cleaned;
    const url=controls();
    if(field.value.trim()&&!url)show('请粘贴一条有效的视频号链接。',true);
    else show('');
  }
  const refresh=()=>send({type:'wx-status'}).then(render);
  if(pane){
    document.addEventListener('tab-switch',e=>{if(e.detail==='wxTab')refresh()});
    pane.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){
        e.preventDefault();el('dlTab').click();el('dlTab').focus({preventScroll:true});
      }
    });
  }else{field.focus();refresh()}
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&changes.wxStatus)render(changes.wxStatus.newValue);
  });
  field.oninput=e=>{if(!e.isComposing)input()};
  field.oncompositionend=input;
  retry.onclick=()=>{field.focus();field.select()};
  el('wxForm').onreset=e=>{
    e.preventDefault();
    if(busy){send({type:'wx-stop'});return}
    field.value='';input();field.focus();send({type:'wx-clear'});
  };
  el('wxForm').onsubmit=async e=>{
    e.preventDefault();
    const url=SZwx.parse(field.value);
    if(!url||busy)return;
    busy=true;controls();show('正在解析…');
    const result=await send({type:'wx-start',url});
    if(result)render(result);
    else{busy=false;controls();show('未能启动解析，请重新加载扩展。',true)}
  };
})();
