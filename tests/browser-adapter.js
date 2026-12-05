(() => {
  const source=location.pathname.startsWith("/c/");
  const directory="https://chatgpt.com/test-addon/",id="threadfolio-ci";
  const listener=()=>({callbacks:[],addListener(fn){this.callbacks.push(fn);},removeListener(fn){this.callbacks=this.callbacks.filter(x=>x!==fn);}});
  const storageEvent=listener(),messages=listener(),downloadsEvent=listener();
  const tab=()=>({id:source?1:2,url:location.href,windowId:1,active:true});
  const getSource=()=>source?window:window.opener;
  function area(key){
    return {get:async keys=>{
      const all=JSON.parse(localStorage.getItem(key)||"{}");return Object.fromEntries((keys??Object.keys(all)).filter(k=>Object.hasOwn(all,k)).map(k=>[k,all[k]]));
    },remove:async k=>{const all=JSON.parse(localStorage.getItem(key)||"{}");delete all[k];localStorage.setItem(key,JSON.stringify(all));},set:async values=>{
      const all=JSON.parse(localStorage.getItem(key)||"{}");localStorage.setItem(key,JSON.stringify({...all,...values}));
      for(const cb of storageEvent.callbacks) cb(Object.fromEntries(Object.entries(values).map(([k,newValue])=>[k,{oldValue:all[k],newValue}])),key);
    }};
  }
  async function send(q,to) {
    const receivers=to.__messages.callbacks;
    const sender={id,url:location.href,tab:tab()};
    return new Promise((resolve,reject)=>{
      let kept=false,done=false;
      const reply=v=>{done=true;resolve(v);};
      for(const fn of receivers){if(fn(q,sender,reply)===true)kept=true;}
      if(!kept&&!done)reject(Error("No receiver "+q.type));
    });
  }
  window.__messages=messages;
  const api={
    runtime:{id,getURL:path=>directory+path,onMessage:messages,onInstalled:listener(),sendMessage:q=>send(q,window)},
    tabs:{
      sendMessage:(_id,q)=>send(q,getSource()),create:async spec=>{window.open(spec.url,"_blank");return {id:2};},
      getCurrent:async()=>tab(),update:async()=>{},query:async()=>[{id:1,active:true,windowId:1}]
    },
    scripting:{executeScript:async()=>{}},action:{onClicked:listener()},commands:{onCommand:listener()},
    storage:{sync:area("sync"),local:area("local"),onChanged:storageEvent},downloads:{onChanged:downloadsEvent,
      download:async options=>{const a=document.createElement("a");a.href=options.url;a.download=options.filename;document.body.append(a);a.click();a.remove();return 2;}
    }
  };
  Object.defineProperty(window,"chrome",{value:api,configurable:true});
})();
