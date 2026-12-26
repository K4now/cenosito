// The text layer is decorative. Screen readers always get the final label.
(()=>{
 const $=id=>document.getElementById(id);
 const main=$('gameMenu'),open=$('openMenu');
 if(!main||!open)return;
 const root=document.body;
 const quiet=matchMedia('(prefers-reduced-motion: reduce)');
 const frozen=quiet.matches||new URLSearchParams(location.search).has('screenshot')||new URLSearchParams(location.search).has('reducedMotion');
 const eligible=()=>!quiet.matches&&(!root.classList.contains('overview')||root.classList.contains('film'));
 const tabs=Array.from(main.querySelectorAll('.rig-tabs button'));
 const modules=[...main.querySelectorAll('.nav-item')];
 const sounds='ЙЯЭФГМСПРЛШУЛНДКВСЗЖИБТЕЧХЩАЮ';
 const scramble=new Map(),fixed=new Map();
 let frame=0;
 function rolling(now){
  frame=0;
  if(document.hidden)return;
  for(const [span,start] of scramble){
    const value=fixed.get(span),progress=(now-start)/335;
    if(progress>=1||!eligible()){span.textContent=value;scramble.delete(span);continue}
    if(progress<0)continue;
    const k=progress*(value.length+3);
    const step=Math.floor(progress*8);
    span.textContent=Array.from(value).map((ch,i)=>{
      if(!/[А-Яа-я]/.test(ch)||i<k-3||i>k)return ch;
      let v=sounds[(step*11+23*i+value.length)%sounds.length];return ch===ch.toUpperCase()?v:v.toLowerCase();
    }).join('');
  }
  if(scramble.size)frame=requestAnimationFrame(rolling);
 }
 const decode=(el,delay=0)=>{
   if(!el||frozen||!eligible())return;
   const node=el.matches('[data-code]')?el:el.querySelector('[data-code]');
   if(!node||!node._ink)return;
   scramble.set(node._ink,performance.now()+delay);
   if(!frame)frame=requestAnimationFrame(rolling);
 };
 for(const el of document.querySelectorAll('[data-code]')){
   const copy=el.textContent;
   const label=document.createElement('span'),ink=document.createElement('span');
   label.textContent=ink.textContent=copy;
   label.className='sr';ink.setAttribute('aria-hidden','true');
   el.replaceChildren(label,ink);el._ink=ink;fixed.set(ink,copy);
   el.addEventListener('pointerenter',()=>decode(el));
 }
 const layers=()=>modules.filter(e=>!e.parentElement.hidden);
 function aim(current){
   if(!current)return;
   if(current.classList.contains('aimed')&&main.dataset.shot===current.dataset.shot&&main.open&&main._engaged)return;
   main._engaged=true;
   main.dataset.shot=current.dataset.shot;
   const monitor=main.querySelector('.readout');
   const [title,note]=monitor.children;
   title.textContent=current.dataset.title;note.textContent=current.dataset.note;
   const ready=$('num-ready'),review=$('num-review');
   if(['0','10'].includes(current.dataset.shot)&&ready?.textContent&&$('results')&&!$('results').hidden){
     title.textContent=$('mode').textContent||'Ваши прайсы';
     const matched=$('amount')?.textContent||ready.textContent;
     note.textContent='К выгрузке '+matched+' · проверить '+review.textContent;
   }else if(current.dataset.shot==='8'&&$('itemSku')?.textContent){
     title.textContent=$('itemSku').textContent.slice(0,32);
     note.textContent=$('before').textContent+' → '+$('after').textContent+' · '+$('itemResult').textContent;
   }
   if(!frozen&&eligible()){
     monitor.getAnimations().forEach(x=>x.cancel());
     monitor.animate([{opacity:.25,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.17,.79,.2,1)'});
   }
   for(const e of modules)e.classList.toggle('aimed',e===current);
   decode(current);
 }
 function page(n){
   tabs.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===n));$(b.getAttribute('aria-controls')).hidden=i!==n});
   const items=layers();aim(items[0]);items.forEach((el,i)=>decode(el,73*i+125));
 }
 tabs.forEach((b,i)=>b.onclick=()=>page(i));
 modules.forEach(el=>{el.addEventListener('focus',()=>aim(el));el.addEventListener('pointerenter',()=>aim(el))});
 const assets=new URL('.',document.currentScript.src);
 let borrowed=false;
 function attach(){
   if($('tour')||$('machine')||borrowed||!eligible())return;
   borrowed=true;
   for(const f of ['celestial','orbit']){
     const tag=document.createElement('script');tag.async=false;tag.src=new URL(f+'.js',assets).href;document.head.append(tag);
   }
 }
 main.addEventListener('close',()=>{root.classList.remove('has-deck');open.setAttribute('aria-expanded','false')});
 function show(){
   if(main.open)return;
   attach();main._engaged=false;main.showModal();
   root.classList.add('has-deck');page(0);open.setAttribute('aria-expanded','true');
   main.dispatchEvent(new Event('engage'));
   tabs[0].focus({preventScroll:true});
 }
 open.onclick=show;
 if(location.hash==='#menu'){
   let n=0;
   const enter=()=>{
     if($('tour')&&document.body.id!=='screenshot-ready'&&n++<160)requestAnimationFrame(enter);
     else{show();history.replaceState(null,'',location.pathname+location.search)}
   };
   requestAnimationFrame(enter);
 }
 main.addEventListener('keydown',e=>{
   const codes=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];
   if(!codes.includes(e.key)||e.ctrlKey||e.altKey||e.metaKey)return;
   e.preventDefault();e.stopPropagation();
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){page(e.key==='ArrowRight'?1:0);layers()[0].focus({preventScroll:true});return}
   const items=layers(),i=items.indexOf(document.activeElement);
   const target=e.key==='Home'?0:e.key==='End'?items.length-1:i<0?0:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
   items[target].focus({preventScroll:true});
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Tab'&&main.open)return;
   if(e.code!=='KeyM'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea,select,[contenteditable=true]'))return;
   if(main.open)main.close();else if(!document.querySelector('dialog[open]'))show();
 });
 const route=$('nav');
 function cycle(){
   if(!frozen&&!document.hidden&&eligible()&&!document.querySelector('dialog[open]:not(#gameMenu)')){
     const target=main.open?main.querySelector('.aimed'):route?.querySelector('[aria-current]')||document.querySelector('.intro-art [data-code]');
     if(target&&(main.open||target.getBoundingClientRect().bottom>=0))decode(target);
   }
 }
 if(!frozen){
  setTimeout(cycle,920);
  setInterval(cycle,4550);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!frame&&scramble.size)frame=requestAnimationFrame(rolling);cycle()}});
 }
})();
