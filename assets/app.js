(()=>{
'use strict';
const $=id=>document.getElementById(id);
const all=s=>Array.from(document.querySelectorAll(s));
const profile=JSON.parse($('profile').textContent);
const base={...Prices.defaults,...profile?.rules};
let settings=structuredClone(base);
const ico=(k,n=16)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><use href="#i-'+k+'"/></svg>';
const esc=LocalFiles.esc;
const number=(n,d=2)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d});
const price=n=>n==null?'—':number(n/100);
const money=n=>n==null?'—':price(n)+' ₽';
const signed=n=>n>0?'+':n<0?'−':'';
const percent=p=>p==null?'—':p===0?'0%':signed(p)+(Math.abs(p)<.005?'<0,01':number(Math.abs(p),2))+'%';
const getFileName=i=>i?'Прайс поставщика':'Каталог магазина';
const labels={id:'ID товара',sku:'Артикул',price:'Цена',name:'Название',brand:'Бренд'};
const pageSize=20;
let sources=[],rows=[],filtered=[],filter='all',page=0,sort='',desc=false,pending,reading=false,timer;
const machine=$('machine');
const tour=$('tour');
let ticketIndex=0;
const quiet=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function motion(el,frames,duration=210){
  if(!quiet()&&el.animate)el.animate(frames,{duration,easing:'cubic-bezier(.22,1,.36,1)'});
}
function ticket(row){
  if(!machine)return;
  const item=row?.s||row?.list[0],sku=String(item?.sku||'').trim();
  const label=!row?'':row.status==='review'?'Проверить':money(row.value);
  machine.dataset.sku=sku.slice(0,80);machine.dataset.price=label;
  machine.dataset.old=money(row?.old);
  machine.dataset.delta=String(row?.status==='review'?0:(row?.pct||0)/100);
  machine.title=sku?sku+' · '+money(row?.old)+' → '+label+' · Следующий товар':'Загрузите две таблицы';
  machine.querySelector('.plain-price').textContent=sku?sku+' · '+money(row?.old)+' → '+label:'';
  machine.setAttribute('aria-label',machine.title);
  machine.disabled=!rows.length;
  machine.classList.toggle('original',isExample()&&sku==='EL-104'&&row?.value===46500);
  machine.dispatchEvent(new Event('price-ticket'));
}
if(machine)machine.onclick=()=>{
  const list=rows.filter(r=>r.status==='ready'&&!r.skip);
  const choices=list.length?list:rows;
  if(!choices.length)return;
  const selected=choices.findIndex(r=>(r.s||r.list[0])?.sku===machine.dataset.sku);
  ticketIndex=(selected+1)%choices.length;ticket(choices[ticketIndex]);
};
const isExample=()=>sources.some(s=>s?.example);
const showError=error=>{ $('problemText').textContent=error.message||String(error);$('problem').showModal() };
function toast(s){clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=s;timer=setTimeout(()=>$('toast').hidden=true,3600)}
function guess(input){
  const preset=!input.example&&profile?.columns?.[input.role];
  const match=preset&&Tables.preset(input.rows,input.role,preset);
  Object.assign(input,match||Tables.guess(input.rows,input.role));
  const expected=profile?.sheets?.[input.role];
  const otherSheet=!input.example&&expected&&!input.book.rows&&expected!==input.book.names[input.sheet];
  input.warning=otherSheet?'Ожидался лист «'+expected+'». Проверьте выбранный лист и столбцы.':
    preset&&!match?'Заголовки изменились. Проверьте столбцы перед сверкой.':'';
}
function example(){
  sources=DemoData.map((data,role)=>{
    const rows=data.map(a=>[...a]);
    rows[0].push('Бренд');
    for(let i=1;i<rows.length;i++)rows[i].push('Пример');
    const src={role,rows,example:true,name:role?'Поставщик.xlsx':'Каталог.xlsx',book:{names:['Пример'],rows},sheet:0};
    guess(src);return src;
  });
  settings=structuredClone(base);recalculate();
}
function parse(s,r){
  const map={...s.map};
  if(!r.brand)map.brand=-1;
  return Tables.extract(s.rows,s.h,map,s.role,r);
}
function recalculate(next=sources,r=settings){
  const data=next.map(src=>src?parse(src,r):null);
  const updated=data[0]&&data[1]?Prices.compare(data[0],data[1],r):[];
  sources=next;settings=r;rows=updated;
  for(const id of ['itemDetail','h-detail','digestBody','ruleError','profileRules','problemText'])$(id).replaceChildren();
  [0,1].forEach(i=>{
    const f=sources[i];
    $('name'+i).disabled=!f;
    $('name'+i).textContent=f?f.name+' · '+data[i].length+' '+noun(data[i].length):'Перетащите XLSX или CSV';
    $('name'+i).title=f?'Настроить столбцы · '+f.name:'';
    $('name'+i).setAttribute('aria-label',f?'Настроить столбцы файла '+f.name:'Файл не выбран');
    $('name'+i).closest('.slot').classList.toggle('blank',!f);
    $('upload'+i).querySelector('span').textContent=(!f||f.example)?'Выбрать':'Заменить';
  });
  $('restart').innerHTML=ico('reset')+(profile||isExample()?'Очистить':'Вернуть пример');
  $('restart').disabled=!!profile&&!sources.some(Boolean);
  $('missing').hidden=!!rows.length;
  $('results').hidden=!rows.length;
  $('mode').textContent=isExample()?'Учебные данные':'';
  $('waiting').textContent=!sources[0]&&!sources[1]?'Выберите две таблицы':'Добавьте '+(!sources[0]?'каталог магазина':'прайс поставщика');
  $('missingHelp').textContent='Для сверки понадобятся артикул и цена в каждом файле, а также ID в каталоге.';
  $('facts').textContent=rows.length||profile?rulesText():'';
  filter='all';sort='';desc=false;page=0;$('query').value='';draw();
  ticketIndex=0;ticket(rows.find(r=>r.status==='ready')||rows[0]);
  if(rows.length)motion($('lines'),[{opacity:.44,transform:'translateY(6px)'},{opacity:1,transform:'none'}],340);
}
function noun(n){return n%100>=11&&n%100<=14?'строк':n%10===1?'строка':n%10>1&&n%10<5?'строки':'строк'}
function rulesText(){
  const terms=[settings.brand?'Артикул и бренд':'Артикул',settings.fold?'без учёта регистра и краевых пробелов':'точное совпадение','допуск '+money(settings.tolerance),'на проверку свыше '+settings.limit+'%'];
  if(settings.markup||settings.bands.length)terms.push(settings.bands.length?'наценка по диапазонам':'наценка '+number(settings.markup/100)+'%');
  if(settings.round>1)terms.push('округление вверх до '+money(settings.round));
  if(settings.target==='insales')terms.push('InSales');
  return terms.join(' · ');
}
function rowField(row,k){return typeof row[k]==='number'?row[k]:row[k]??row.s?.[k]??row.list[0]?.[k]??''}
function draw(){
  const cnt=Prices.counts(rows);
  for(const b of all('[data-filter]')){
    b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    $('num-'+b.dataset.filter).textContent=number(cnt[b.dataset.filter]);
  }
  all('[data-sort]').forEach(b=>b.parentElement.setAttribute('aria-sort',sort===b.dataset.sort?(desc?'descending':'ascending'):'none'));
  const term=$('query').value.toLowerCase().trim();
  filtered=rows.filter(row=>{
    if(filter!=='all'&&row.status!==filter)return false;
    return !term||[row.s?.name,row.s?.sku,row.s?.id,row.s?.brand,row.reason,row.list[0]?.sku,row.list[0]?.name].join(' ').toLowerCase().includes(term);
  });
  if(sort){
    const collator=new Intl.Collator('ru',{numeric:true});
    filtered.sort((a,b)=>{
      const x=rowField(a,sort),y=rowField(b,sort);
      if(x===''||y==='')return (x==='')-(y==='');
      return (desc?-1:1)*(typeof x==='number'&&typeof y==='number'?x-y:collator.compare(x,y));
    });
  }
  const total=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,total-1);
  const start=page*pageSize,end=Math.min(filtered.length,start+pageSize);
  $('lines').innerHTML=filtered.slice(start,end).map((row,idx)=>{
    const item=row.s||row.list[0],ready=row.status==='ready',dir=row.delta>0?'plus':row.delta<0?'minus':'';
    const dif=row.pct==null?'—':(row.delta===0?'':ico(row.delta>0?'up':'down',15))+esc(percent(row.pct));
    const status=ready&&row.skip?'Пропущено':row.reason;
    const icon=ready?(row.skip?'minus':'done'):row.status==='same'?'minus':'warn';
    return '<tr data-row="'+(start+idx)+'" class="'+row.status+(row.skip?' skipped':'')+'">'+
      '<td class="cb">'+(ready?'<input type="checkbox" aria-label="Включить '+esc(item.sku)+' в файл" '+(row.skip?'':'checked')+'>':'<span class="dash"></span>')+'</td>'+
      '<td class="sku"><button class="rowOpen" aria-label="Открыть '+esc(item.sku||'строку')+'">'+esc(item.sku||'—')+'</button></td>'+
      '<td class="name" title="'+esc(item.name)+'">'+esc(item.name||'Без названия')+'</td>'+
      '<td class="old"><span class="mob">Было </span>'+price(row.old)+'</td>'+
      '<td class="value"><span class="mob">Стало </span>'+price(row.value)+'</td>'+
      '<td class="pct"><span class="diff '+dir+'">'+dif+'</span></td>'+
      '<td class="status"><span>'+ico(icon)+esc(status)+'</span></td><td class="more">'+ico('chev',16)+'</td></tr>';
  }).join('');
  $('empty').hidden=filtered.length>0;
  $('pagination').textContent=(page+1)+' / '+total;
  $('prev').disabled=page===0;$('next').disabled=page>=total-1;
  selection();
}
function selection(){
  const counts=Prices.counts(rows);
  const {ready,picked}=counts,vis=filtered.filter(r=>r.status==='ready'),n=vis.filter(r=>!r.skip).length;
  if(tour)tour.dispatchEvent(new CustomEvent('comparison',{detail:{
    rows,counts,limit:settings.limit,example:isExample(),files:sources.map(src=>src?.name||'')
  }}));
  $('checkAll').disabled=!vis.length;$('checkAll').checked=!!n&&n===vis.length;$('checkAll').indeterminate=n>0&&n<vis.length;
  $('selection').hidden=picked===ready;
  $('selection').textContent='К выгрузке отмечено '+picked+' из '+ready+'. Фильтр и поиск не меняют выбор.';
  $('count').textContent=(filtered.length?number(1+page*pageSize)+'–'+number(Math.min(filtered.length,(page+1)*pageSize))+' из ':'')+number(filtered.length)+' · к выгрузке '+number(picked);
}
$('lines').onclick=e=>{
  const tr=e.target.closest('tr');if(!tr)return;
  const row=filtered[+tr.dataset.row];
  if(e.target.matches('input')){
    row.skip=!e.target.checked;
    tr.classList.toggle('skipped',row.skip);
    tr.querySelector('.status span').innerHTML=ico(row.skip?'minus':'done')+(row.skip?'Пропущено':row.reason);selection();
  }else if(!e.target.closest('.cb'))detail(row);
};
function detail(row){
  ticket(row);
  if(tour)$('pinPrice').onclick=()=>{
    $('detail').close();$('tourReport').close();
    tour.dispatchEvent(new CustomEvent('pin-price',{detail:row}));
  };
  const s=row.s,it=s||row.list[0];
  const info=(a,b)=>'<div class="detail-line"><span>'+a+'</span><b>'+esc(b)+'</b></div>';
  $('h-detail').textContent=it.sku||'Нет артикула';
  $('itemDetail').innerHTML='<p>'+esc(it.name||'Без названия')+'</p>'+
    info('Статус',row.reason)+info('ID магазина',s?.id||'—')+
    (settings.brand?info('Бренд',it.brand||'—'):'')+
    info('Строка каталога',s?.line||'—')+info('Цена в каталоге',s?.price||'—')+
    row.list.slice(0,20).map(p=>info('Прайс, строка '+p.line,(p.sku||'—')+' · '+(p.price||'цена не задана'))).join('')+
    (row.list.length>20?'<p>Всего строк в прайсе с таким ключом '+row.list.length+'. Полный список в отчёте.</p>':'')+
    info('Расчётная цена',money(row.value))+info('Разница',row.delta==null?'—':signed(row.delta)+money(Math.abs(row.delta))+' ('+percent(row.pct)+')')+
    '<p class="note">'+(row.status==='review'?'Эта позиция исключена. Уточните данные в исходных файлах и повторите сверку.':row.status==='same'?'Изменение не превышает допуск. Строка не попадёт в обновление.':row.skip?'Вы убрали строку из обновления.':'Строка попадёт в обновление и в файл возврата.')+'</p>';
  $('detail').showModal();
}
$('query').oninput=()=>{page=0;draw()};
$('checkAll').onchange=e=>{for(const r of filtered)if(r.status==='ready')r.skip=!e.target.checked;draw()};
$('prev').onclick=()=>{if(page>0)page--;draw();$('results').scrollIntoView()};
$('next').onclick=()=>{page++;draw();$('results').scrollIntoView()};
all('[data-filter]').forEach(b=>b.onclick=()=>{
  filter=b.dataset.filter;page=0;draw();ticket(filtered[0]||rows[0]);
  motion($('lines'),[{opacity:.55,transform:'translateY(4px)'},{opacity:1,transform:'none'}]);
});
all('[data-sort]').forEach(b=>b.onclick=()=>{desc=sort===b.dataset.sort?!desc:false;sort=b.dataset.sort;page=0;draw()});
$('restart').onclick=()=>{
  if(profile){
    if(confirm('Очистить файлы и вернуться к сохранённым правилам магазина?'))recalculate([null,null],structuredClone(base));
  }else if(isExample())recalculate([null,null],structuredClone(base));
  else if(!sources.some(Boolean)||confirm('Заменить текущие файлы учебным примером?'))example();
};
function options(arr){return arr.map((v,i)=>'<option value="'+i+'">'+esc(v)+'</option>').join('')}
function showMap(data,load=false){
  pending=data;
  $('h-mapping').textContent=getFileName(data.role);$('fileTitle').textContent=data.name;
  $('excelOpts').hidden=!!data.book.rows;$('csvOpts').hidden=!data.bytes||!data.book.rows;
  $('sheet').innerHTML=options(data.book.names);$('sheet').value=data.sheet;
  $('enc').value=data.enc||'auto';$('sep').value=data.sep||'auto';
  $('head').disabled=$('applyMap').disabled=false;
  if(load)reparse();
  else{$('head').value=data.h+1;mapFields()}
  $('mapping').showModal();
}
function mapFields(){
  const {h,rows,role,map}=pending;
  const max=rows.slice(h,h+24).reduce((a,b)=>Math.max(a,b.length),0);
  const names=Array.from({length:max},(_,i)=>Tables.column(i)+' · '+String(rows[h]?.[i]||'без заголовка').slice(0,70));
  $('mappings').innerHTML=Object.entries(labels).filter(([k])=>k!=='id'||role===0).map(([k,label])=>{
    const mandatory=k==='sku'||k==='price'||k==='id'||k==='brand'&&settings.brand||k==='name'&&role===0&&settings.target==='insales';
    if(k==='id'&&settings.target==='insales')label='ID варианта';
    return '<label>'+label+(mandatory?' *':'')+'<select data-key="'+k+'"><option value="-1">Не выбран</option>'+options(names)+'</select></label>';
  }).join('');
  for(const s of all('#mappings select')){
    s.value=map[s.dataset.key]??-1;
    s.onchange=()=>{map[s.dataset.key]=Number(s.value);mapPreview()};
  }
  mapPreview();
}
function mapPreview(){
  const {h,rows,map}=pending;
  const a=rows.slice(h+1).find(r=>r.some(v=>String(v??'').trim()));
  $('mapError').textContent='';
  $('preview').innerHTML=a?'<small>Первая строка данных</small><p>'+esc([a[map.id],a[map.sku],a[map.name],a[map.price]].filter(x=>x!=null).join(' · ').slice(0,220))+'</p>':'<p>Нет данных. Проверьте лист и заголовки.</p>';
  if(pending.warning)$('preview').insertAdjacentHTML('beforeend','<p class="mapWarning">'+esc(pending.warning)+'</p>');
}
$('head').oninput=e=>{
  const h=Number(e.target.value)-1;
  if(!Number.isInteger(h)||h<0||h>=50||h>=pending.rows.length){$('mapError').textContent='Выберите существующую строку от 1 до 50.';return}
  pending.h=h;pending.map=Tables.mapColumns(pending.rows,h,pending.role);mapFields();
};
function reparse(){
  $('head').disabled=$('applyMap').disabled=true;
  try{
    const enc=$('enc').value,sep=$('sep').value,sheet=Number($('sheet').value);
    const book=pending.book.rows?Tables.open(pending.bytes,pending.name,enc,sep==='tab'?'\t':sep):pending.book;
    const rows=Tables.matrix(book,sheet);
    if(!rows.length)throw Error('На листе нет данных.');
    Object.assign(pending,{sheet,book,rows,enc,sep});
    guess(pending);$('head').value=pending.h+1;mapFields();$('head').disabled=$('applyMap').disabled=false;
  }catch(e){
    $('head').value='';$('preview').replaceChildren();$('mappings').replaceChildren();
    $('mapError').textContent=e.message+(pending.book.names.length>1?' Выберите другой лист.':'');
  }
}
$('sheet').onchange=$('enc').onchange=$('sep').onchange=reparse;
function acceptReset(){return !rows.some(r=>r.skip)||confirm('После пересчёта подходящие строки снова будут отмечены. Продолжить?')}
tour?.addEventListener('threshold',e=>{
  if(![30,50].includes(e.detail)||e.detail===settings.limit||!acceptReset()){selection();return}
  try{recalculate(sources,{...settings,limit:e.detail})}
  catch(error){selection();showError(error)}
});
$('applyMap').onclick=()=>{
  try{
    if(+$('head').value!==pending.h+1)throw Error('Проверьте строку заголовков.');
    parse(pending,settings);if(!acceptReset())return;
    const next=!pending.example&&isExample()?[null,null]:[...sources];
    next[pending.role]=pending;
    recalculate(next);$('mapping').close();
    if(tour&&!$('tourReport').open)tour.dispatchEvent(new Event('file-selected'));
    if(rows.length)toast('Сверка завершена. Проверьте отмеченные позиции.');
  }catch(e){$('mapError').textContent=e.message}
};
$('mapping').onclose=()=>{
  if($('mapping').open)return;
  pending=null;
  for(const id of ['fileTitle','mappings','sheet','preview','mapError'])$(id).replaceChildren();
};
async function readFile(file,role){
  if(reading||!file)return;reading=true;
  toast('Читаем таблицу…');
  try{
    const bytes=await LocalFiles.bytes(file);
    // Выбор листа или разделителя доступен даже при ошибке первого разбора.
    const book=/\.csv$/i.test(file.name)?{names:['CSV'],rows:[]}:Tables.open(bytes,file.name);
    const suggested=book.names.indexOf(profile?.sheets?.[role]);
    const sheet=suggested<0?0:suggested;
    showMap({bytes:book.rows?bytes:null,role,book,name:file.name,sheet},true);
  }catch(e){showError(e)}
  finally{reading=false;$('toast').hidden=true}
}
for(const i of [0,1]){
  const slot=$('name'+i).closest('.slot');
  if(tour){
    const pick=$('pick'+i);
    pick.onclick=()=>$('file'+i).click();
    pick.ondragover=e=>{e.preventDefault();pick.classList.add('over')};
    pick.ondragleave=e=>{if(!pick.contains(e.relatedTarget))pick.classList.remove('over')};
    pick.ondrop=e=>{
      e.preventDefault();pick.classList.remove('over');
      if(e.dataTransfer.files.length!==1){toast('Выберите один файл для каждой таблицы.');return}
      readFile(e.dataTransfer.files[0],i);
    };
  }
  $('name'+i).onclick=()=>{if(sources[i]){$('applyMap').disabled=false;showMap({...sources[i],map:{...sources[i].map}})}};
  $('file'+i).onchange=e=>{readFile(e.target.files[0],i);e.target.value=''};
  $('upload'+i).onclick=()=>$('file'+i).click();
  slot.ondragover=e=>{e.preventDefault();slot.classList.add('over')};
  slot.ondragleave=e=>{if(!slot.contains(e.relatedTarget))slot.classList.remove('over')};
  slot.ondrop=e=>{
    e.preventDefault();slot.classList.remove('over');
    if(e.dataTransfer.files.length!==1){toast('Перетащите один файл в каждую область.');return}
    readFile(e.dataTransfer.files[0],i);
  };
}
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>e.preventDefault());
function targetNote(){
  $('targetNote').textContent=$('target').value==='insales'?'Выберите ID варианта и название в каталоге. При импорте отключите обнуление остатков.':'Сохраняем ID как текст. Они должны быть уникальными и уже существовать в магазине.';
}
function fillRules(r){
  $('target').value=r.target;$('brand').checked=r.brand;$('fold').checked=r.fold;
  $('tolerance').value=String(r.tolerance/100).replace('.',',');$('markup').value=String(r.markup/100).replace('.',',');
  $('limit').value=r.limit;$('round').value=r.round;
  $('ruleError').textContent='';targetNote();
  $('profileRules').textContent=(r.bands.length?'Особые наценки на закупку. '+r.bands.map(([n,v])=>'От '+money(n)+' → '+number(v/100)+'%').join(', ')+'. ':'')+(r.aliases.length?'Задано соответствий артикулов '+r.aliases.length+'. ':'')+(r.exclude.length?'Исключений '+r.exclude.length+'.':'');
}
$('target').onchange=targetNote;
$('rulesBtn').onclick=()=>{fillRules(settings);$('rules').showModal()};
$('emptyRules').onclick=$('rulesBtn').onclick;
$('resetRules').onclick=()=>fillRules(base);
$('applyRules').onclick=()=>{
  try{
    const r={...settings,brand:$('brand').checked,fold:$('fold').checked,target:$('target').value,
      tolerance:Prices.cents($('tolerance').value,true),limit:Number($('limit').value),markup:Prices.cents($('markup').value,true),round:Number($('round').value)};
    Prices.validate(r);
    for(const src of sources.filter(Boolean)){
      if(r.brand&&src.map.brand<0)throw Error('Сначала нажмите на имя файла «'+src.name+'» и выберите столбец бренда.');
      if(r.target==='insales'&&src.role===0&&src.map.name<0)throw Error('Сначала выберите столбец названия в настройках каталога.');
    }
    if(!acceptReset())return;
    recalculate(sources,r);$('rules').close();
  }catch(e){$('ruleError').textContent=e.message}
};
function digest(){
 const s=Prices.summary(rows);
 const delta=s.after-s.before;
 const relative=s.before===0?'':percent(delta*100/s.before);
 const length=n=>100*n/Math.max(1,s.all);
 const parts=[[s.picked,'К выгрузке','#1d664a'],[s.review,'Проверить','#da5a20'],[s.same,'Без изменений','#a4a6a7'],[s.ready-s.picked,'Пропущено','#595b5e']].filter(v=>v[0]);
 let x=0;
 const bar=parts.map(([n,,color])=>{
   const w=length(n),r=`<rect x="${x}" y="0" height="8" width="${w}" fill="${color}"/>`;
   x+=w;return r;
 }).join('');
 const keyValue=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
 const changes=delta===0?'0 ₽':signed(delta)+money(Math.abs(delta));
 return `<p class="meta">${isExample()?'Учебные данные · ':''}${new Date().toLocaleDateString('ru-RU')} · Всего позиций ${number(s.all)}</p>
 <svg aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none" class="distribution">${bar}</svg>
 <dl class="breakdown">${parts.map(([n,l])=>keyValue(l,number(n))).join('')}</dl>
 ${s.picked?`<h3>Если взять по одной штуке</h3>
 <div class="totals"><span>${money(s.before)}</span>${ico('arrow',18)}<strong>${money(s.after)}</strong></div>
 <p>Разница ${esc(changes)} (${esc(relative)}). Цены выросли у ${s.up}, снизились у ${s.down}. В расчёте только отмеченные позиции, без объёмов продаж.</p>`:'<p>Для обновления ничего не выбрано.</p>'}
 ${s.review?`<h3>Почему строки исключены</h3><dl class="breakdown">${s.causes.map(([reason,n])=>keyValue(reason,n)).join('')}</dl>`:''}
 ${s.sharp.length?`<h3>Самые резкие изменения</h3><div class="changes">${s.sharp.map(row=>`<button data-review-row="${rows.indexOf(row)}"><span>${esc(row.s.sku)}</span><span>${money(row.old)} → ${money(row.value)}</span><b>${esc(percent(row.pct))}</b></button>`).join('')}</div>`:''}
 <p class="meta">${sources.map(src=>esc(src.name)).join(' · ')}</p><p class="meta">${esc(rulesText())}</p>`;
}
$('digestBtn').onclick=()=>{
 $('digestBody').innerHTML=digest();
 $('toReview').hidden=!rows.some(r=>r.status==='review');
 $('digest').showModal();
};
$('digestBody').onclick=e=>{
 const b=e.target.closest('[data-review-row]');if(!b)return;
 $('digest').close();detail(rows[+b.dataset.reviewRow]);
};
$('toReview').onclick=()=>{
 $('digest').close();$('query').value='';document.querySelector('[data-filter=review]').click();
 $('results').scrollIntoView({block:'start'});$('query').focus({preventScroll:true});
};
$('printDigest').onclick=()=>{
 $('digest').close();
 const page=document.createElement('section');page.id='printSummary';
 page.innerHTML='<h2>Ценосито · Итоги сверки</h2>'+digest();
 document.body.append(page);
 const cleanup=()=>page.remove();
 window.addEventListener('afterprint',cleanup,{once:true});window.print();
 if(!matchMedia('print').matches)cleanup();
};
function report(){
  const out=[['ID','Артикул','Товар','Бренд','Было, ₽','В прайсе, ₽','Расчёт, ₽','Изменение, ₽','Статус','Строка каталога','Строки прайса','В обновлении']];
  const links=new Map();
  for(const row of rows){
    const it=row.s||row.list[0],key=it.sku;
    const included=row.status==='ready'&&!row.skip;
    let refs=links.get(row.list);
    if(refs===undefined){refs=row.list.length<=40?row.list.map(x=>x.line).join(', '):row.list.length+' шт. См. лист поставщика';links.set(row.list,refs)}
    out.push([row.s?.id||'',key,it.name,it.brand,...[row.old,row.incoming,row.value,row.delta].map(n=>n==null?'':n/100),row.reason,row.s?.line||'',refs,included?'Да':'Нет']);
  }
  const audit=[['Правила','Значение'],['Источники',isExample()?'Учебные таблицы':'Пользовательские таблицы'],['Сверка',rulesText()],['Наценка, %',settings.markup/100],['Правила диапазонов',JSON.stringify(settings.bands)],['Соответствий артикулов',settings.aliases.length],['Исключений',settings.exclude.length],['Валюта','RUB'],['Формат',settings.target]];
  const files=sources.map((src,i)=>{
    const data=parse(src,settings);
    audit.push([getFileName(i),src.name],['Лист',src.book.names[src.sheet]],['Номер строки заголовка',src.h+1]);
    for(const [k,v] of Object.entries(src.map))if(v>=0)audit.push([labels[k],Tables.column(v)+' · '+String(src.rows[src.h][v]||'')]);
    return [getFileName(i),[['Строка','ID','Артикул','Товар','Бренд','Цена из файла','Замечание'],...data.map(s=>[s.line,s.id,s.sku,s.name,s.brand,s.price,s.issue])]];
  });
  return [['Сверка',out],['На проверку',[out[0],...out.slice(1).filter((_,i)=>rows[i].status==='review')]],...files,['Параметры',audit]];
}
function guard(){
  const amount=Prices.counts(rows).picked;
  $('update').disabled=$('rollback').disabled=!amount||(!isExample()&&!$('agree').checked);
}
$('agree').onchange=guard;
$('export').onclick=()=>{
  const {picked,review}=Prices.counts(rows);
  $('what').textContent=(isExample()?'Учебный пример. ':'')+'Выбрано для обновления '+picked+'. На проверке '+review+'. Поиск не ограничивает экспорт.';
  $('newInfo').textContent=settings.target==='insales'?'ID варианта, название товара, цена продажи':settings.out.join(' · ');
  $('checklist').textContent=isExample()?'Демонстрационные файлы нельзя импортировать в магазин.':'Сделайте свежий резервный экспорт. Протестируйте несколько строк и отключите обнуление остатков для отсутствующих товаров. Возврат цен не восстанавливает остатки.';
  $('guard').hidden=isExample()||!picked;$('agree').checked=false;guard();
  if($('repeatPrice'))$('repeatPrice').hidden=true;
  $('exportStatus').textContent='';$('outputs').showModal();
};
for(const id of ['update','rollback','report'])$(id).onclick=async()=>{
  $('exportStatus').textContent='Готовим файл…';
  all('.option').forEach(b=>b.disabled=true);
  try{
    const current=rows;
    await LocalFiles.excel();
    if(current!==rows||!$('outputs').open||(!isExample()&&id!=='report'&&!$('agree').checked))return;
    const sheets=id==='report'?report():[[id==='update'?'Обновление':'Возврат',Prices.changes(rows,settings,id==='rollback')]];
    LocalFiles.workbook(sheets,(isExample()?'DEMO-':'')+'cenosito-'+id);
    $('exportStatus').textContent='Файл подготовлен. Проверьте загрузки браузера.';
    if($('repeatPrice'))$('repeatPrice').hidden=false;
  }catch(e){$('exportStatus').textContent='Не удалось создать файл. '+e.message}
  finally{guard();$('report').disabled=false}
};
if(profile)recalculate([null,null],structuredClone(base));
else example();
})();
