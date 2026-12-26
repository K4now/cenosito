(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const modal=$('tourReport'),menu=$('gameMenu'),stage=$('tour'),holo=$('holo');
 const video=()=>document.body.classList.contains('film');
 const money=n=>n==null?'—':(n/100).toLocaleString('ru-RU')+' ₽';
 const number=n=>n.toLocaleString('ru-RU');
 const pct=n=>n==null?'':(n>0?'+':'')+n.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%';
 const noun=n=>n%100>=11&&n%100<=14?'позиций':n%10===1?'позицию':n%10>1&&n%10<5?'позиции':'позиций';
 const stops=[0,.21,.39,.775,.839,1];
 for(const [i,pick] of [...stage.querySelectorAll('.pick')].entries()){
   for(const kind of ['pointerenter','focus','dragenter'])pick.addEventListener(kind,()=>{stage.dataset.focus=i});
   for(const kind of ['pointerleave','blur','drop'])pick.addEventListener(kind,()=>{if(+stage.dataset.focus===i)delete stage.dataset.focus});
 }
 let rows=[],order=[],index=0,demo=false;
 function travel(p){
   if(video())stage.dispatchEvent(new CustomEvent('fly',{detail:p}));
   else $('scene-'+stops.indexOf(p)).scrollIntoView({block:'start'});
 }
 function select(n){
    const changed=index!==n;
    index=order.length?(n+order.length)%order.length:0;
    const r=rows[order[index]],item=r?.s||r?.list[0];
    const label=String(item?.name||'').trim();
    const name=demo&&order[index]<3?['Розетка','Выключатель','Кабель'][order[index]]:label||'Товар';
    $('itemTitle').textContent=r?name:'Два файла для сверки';
    $('itemTitle').title=label;
    $('itemSku').textContent=r?String(item.sku||'Нет артикула'):'';
    $('before').textContent=money(r?.old);
    $('toLabel').textContent=r?.value!=null&&r.value!==r.incoming?'Расчёт':'Прайс';
    $('after').textContent=r?.list?.length>1?'Дубль':money(r?.value??r?.incoming);
    $('itemPct').textContent=pct(r?.pct);
    $('itemResult').textContent=!r?'Добавьте недостающие данные':r.skip?'Пропущено':r.status==='review'&&r.pct!=null&&r.reason.startsWith('Изменение больше')?'Проверить':r.reason;
    holo.dataset.delta=String((r?.pct||0)/100);
    holo.dataset.move=r?.pct<0?'down':'up';
    holo.disabled=order.length<2;
    if(changed&&!new URLSearchParams(location.search).has('screenshot')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!modal.open){
      for(const k of ['before','after','itemPct','itemResult','itemTitle','itemSku']){
        const el=$(k);el.getAnimations().forEach(x=>x.cancel());
        el.animate([{opacity:.18,clipPath:'inset(0 90% 0 0)'},{opacity:1,clipPath:'inset(0 -5% 0 -3%)'}],{duration:285,easing:'ease-out'});
      }
    }
    holo.setAttribute('aria-label',[name,$('itemSku').textContent,$('before').textContent,$('after').textContent,$('itemResult').textContent,'Сменить товар'].join('. '));
 }
 function comparison(e){
    const {rows:next,counts:c,limit,example,files}=e.detail;
    if(rows!==next){
      const previous=rows[order[index]];
      const keep=previous?.s;
      rows=next;demo=example;
      order=rows.map((r,j)=>j);
      if(example&&rows.length>2)[order[1],order[2]]=[2,1];
      index=keep?Math.max(0,order.findIndex(i=>rows[i].s?.id===keep.id&&rows[i].s?.sku===keep.sku)):0;
    }
    for(const i of [0,1]){
      const pick=$('pick'+i),file=files[i];
      pick.classList.toggle('chosen',!!file&&!example);
      pick.querySelector('small').textContent=file&&!example?file:'';
      pick.setAttribute('aria-label',(i?'Прайс поставщика':'Каталог магазина')+'. Выбрать XLSX или CSV'+(file&&!example?'. '+file:''));
      pick.classList.toggle('required',!file&&!example);
      pick.title=(file?file+' · ':'')+'Выбрать XLSX или CSV';
    }
    $('filePlan').textContent=example?'Замените примеры своими XLSX или CSV.':!rows.length?$('waiting').textContent:'Сверка готова. Файлы остались на устройстве.';
    $('toHolo').lastElementChild.textContent=rows.length?'Сравнить':(!files[0]?'Выбрать каталог':'Выбрать прайс');
    $('toHolo').setAttribute('aria-label',example?'Сравнить на учебном примере':$('toHolo').lastElementChild.textContent);
    $('amount').textContent=number(c.picked);$('total').textContent=number(c.all);
    const check=c.review?'Проверьте '+number(c.review)+' '+noun(c.review)+'.':'Все позиции проверены по заданным правилам.';
    const hold=limit!==30&&limit!==50?'Порог '+number(limit)+'%. ':'';
    const cable=rows.find(r=>r.s?.sku==='CB-315');
    $('decision').textContent=rows.length?hold+(c.review?'Проверить '+number(c.review):'Без ошибок'):$('waiting').textContent;
    $('shot3').textContent=example?'Кабель подорожал на '+pct(cable?.pct).replace(/^\+/,''):c.review?'На проверке '+number(c.review):'Обновление цен';
    $('story').textContent=rows.length?'Изменения свыше '+number(limit)+'% требуют проверки. В обновление попадут только отмеченные позиции.':$('waiting').textContent;
    $('lastWord').textContent=example?'До 20 000 строк в каждом файле. Бесплатно. Таблицы остаются на вашем устройстве.':
     rows.length?'Отмечено для выгрузки '+number(c.picked)+' из '+number(c.all)+'. '+check:$('waiting').textContent;
    $('openBoard').lastElementChild.textContent=!example&&rows.length?'Результат':'Открыть сверку';
    $('shot5').textContent=!example&&rows.length?'Сверка готова':'Сверьте свои прайсы';
    for(const item of document.querySelectorAll('.levels input')){
      item.checked=+item.value===limit;
      item.disabled=!rows.length;
    }
    select(index);
 }
 function report(event){
    event?.preventDefault();
    if(menu.open)menu.close();
    if(!modal.open)modal.showModal();
 }
 stage.addEventListener('comparison',comparison);
 stage.addEventListener('price-next',e=>select(index+(e.detail||1)));
 stage.addEventListener('price-jump',e=>select(e.detail));
 stage.addEventListener('pin-price',e=>{
   const i=order.indexOf(rows.indexOf(e.detail));
   if(i<0)return;
   select(i);travel(.39);
 });
 stage.addEventListener('file-selected',()=>{if(rows.length)travel(.39)});
 for(const item of document.querySelectorAll('.levels input')){
   item.onchange=()=>{if(item.checked)stage.dispatchEvent(new CustomEvent('threshold',{detail:+item.value}))};
 }
 $('boarding').onclick=e=>{e.preventDefault();travel(.21)};
 $('toHolo').onclick=()=>rows.length?travel(.39):document.querySelector('.pick.required')?.click();
 holo.onclick=()=>{if(video())stage.dispatchEvent(new Event('hand-tap'));else select(index+1)};
 for(const b of document.querySelectorAll('[data-report]'))b.onclick=report;
 menu.querySelector('#siteTabs a').onclick=e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&e.button===0)report(e)};
 for(const b of menu.querySelectorAll('[data-seek]'))b.onclick=()=>{menu.close();travel(+b.dataset.seek)};
})();
