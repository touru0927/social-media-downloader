(() => {
  const defaults={mode:'ask',quality:0,format:'source',folder:'',pattern:'{标题}'};
  const segment=s=>s.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/\s+/g,' ').trim().replace(/^[. ]+|[. ]+$/g,'').replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i,'_$1');
  function folder(input){
    const s=String(input||'').trim().replace(/\\/g,'/');
    if(!s)return '';
    const parts=s.split('/');
    if(parts.length>5 || s.length>82 || parts.some(p=>!p || segment(p)!==p))return null;
    return parts.join('/');
  }
  const read=async()=>{
    const v=await chrome.storage.local.get(defaults);
    if(v.mode!=='direct')v.mode='ask';
    if(![0,2160,1440,1080,720,480].includes(+v.quality))v.quality=0;
    if(!['source','mp4','m4a'].includes(v.format))v.format='source';
    v.folder=folder(v.folder)||'';
    if(typeof v.pattern!=='string'||!v.pattern.trim())v.pattern=defaults.pattern;
    return v;
  };
  function filename(options,info){
    const d=new Date(),p=n=>String(n).padStart(2,'0');
    const fields={'标题':info.title,'平台':info.platform,'作者':info.author,'编号':info.id,'日期':d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
    const raw=options.pattern.replace(/\{(标题|平台|作者|编号|日期)\}/g,(_,key)=>fields[key]||'');
    let safe=segment(raw.replace(/^\s*[-_|]\s*|\s*[-_|]\s*$/g,'').replace(/\.(mp4|m4a|webm|mov|zip|jpe?g|png|webp)$/i,''))||'作品';
    const enc=new TextEncoder();
    while(safe.length>110 || enc.encode(safe).length>218)safe=safe.slice(0,-1);
    return safe.replace(/[. \ud800-\udbff]+$/g,'')||'作品';
  }
  const sort=(rows,quality)=>{
    const target=Number(quality)||Infinity;
    const score=v=>{
      const side=v.width&&v.height?Math.min(v.width,v.height):v.height||0;
      return !side?-100000:side<=target?side:-side;
    };
    return rows.sort((a,b)=>score(b)-score(a)||Number(!!a.audio)-Number(!!b.audio));
  };
  globalThis.SZprefs={read,folder,filename,sort,defaults};
})();
