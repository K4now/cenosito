(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const root=document.querySelector('[data-tool]'),type=root.dataset.tool;
 const esc=LocalFiles.esc;
 const tags=type==='tags',single=type==='duplicates',list=single||type==='lists',csv=type==='csv',diff=type==='diff',many=diff||type==='merge'||type==='suppliers';
 const listIds=single?[2]:[0,1];
 let sources=[],isDemo=false,sheets=null,views=[],active=0,version=0,loading=false;
 const blank=s=>!String(s??'').trim();
 const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
 const val=id=>$(id)?.value;
 const check=id=>!!$(id)?.checked;
 const status=msg=>{$('issue').textContent=msg||''};
 const showError=e=>status(e.message||String(e));
 const textCell=x=>esc(String(x??'').slice(0,160))+(String(x??'').length>160?'…':'');
 const table=(rows,caption='',n=7)=>{
   const width=rows.slice(0,n+1).reduce((a,r)=>Math.max(a,r.length),0);
   const line=(r,th)=>Array.from({length:Math.min(width,12)},(_,j)=>th?`<th scope="col">${textCell(r[j])}</th>`:`<td>${textCell(r[j])}</td>`).join('');
   return `<div class="matrix" role="region" aria-label="${esc(caption||'Предпросмотр строк')}" tabindex="0"><table><thead><tr>${line(rows[0],true)}</tr></thead><tbody>${rows.slice(1,n+1).map(a=>`<tr>${line(a,false)}</tr>`).join('')}</tbody></table></div>`;
 };
 function invalidate(){
   version++;sheets=null;views=[];status('');
   if(tags){
     $('print-ready').hidden=true;$('tagpreview').textContent='';$('sheets')?.remove();
   }else{
     $('answer').hidden=true;$('sample').textContent='';$('feedback').textContent='';
     $('copybox').hidden=true;$('manual').value='';
   }
 }
 function updateGroup(i){
   active=i;
   const v=views[i];
   $('groups').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
   $('sample').innerHTML=v.count?table(v.rows,v.title)+`<small>${v.count>7?'Первые 7 строк из '+fmt(v.count):'Строк в выборке — '+fmt(v.count)}${v.rows[0].length>12?' · на экране первые 12 столбцов':''}. ${list?'Скачивание включает все выборки.':'Полные данные в файле.'}</small>`:'<p class="note">В этой группе нет строк.</p>';
   $('copy').hidden=!list||!v.count;$('copybox').hidden=true;$('feedback').textContent='';
 }
 function answer(label,sets){
   views=sets;
   $('summary').textContent=label;
   $('exampleNote').textContent=isDemo?'Учебные данные':'';
   $('groups').innerHTML=views.length<2?'':views.map((v,i)=>`<button data-index="${i}" aria-pressed="false">${esc(v.title)} <b>${fmt(v.count)}</b></button>`).join('');
   $('groups').hidden=views.length<2;
   $('answer').hidden=false;
   updateGroup(Math.max(0,views.findIndex(v=>v.count)));
 }
 function reset(){
   invalidate();isDemo=false;sources=[];
   if(list)for(const i of listIds){$('list'+i).value='';$('picked'+i).textContent=''}
   if(tags)$('tagtext').value='';
   if(csv)$('numeric').hidden=true;
   if(!list)$('picked').textContent='';
   root.querySelectorAll('input[type="file"]').forEach(el=>el.value='');
 }
 function option(value,title,selected=false){
   return `<option value="${esc(value)}"${selected?' selected':''}>${esc(title)}</option>`;
 }
 const choose=(k,text,arr,v)=>`<label>${text}<select data-option="${k}">${arr.map(([id,n])=>option(id,n,id===v)).join('')}</select></label>`;
 const encodings=[['auto','Автоматически'],['utf-8','UTF-8'],['windows-1251','Windows-1251'],['utf-16le','UTF-16LE']];
 const separators=[['auto','Автоматически'],[';','Точка с запятой'],[',','Запятая'],['tab','Табуляция'],['|','Вертикальная черта']];
 const matches={stock:['остались','в наличии','наличие','количество','кол-во','остаток','остатки','количество на складе','количество товара','количество шт','остаток на складе','qty','quantity','stock'],sku:['код завода','номер','оригинальный номер','partnumber','артикул производителя'],unit:['ед','ед.','ед. изм.','единица','единица измерения','ед. измерения','ед изм','unit'],code:['штрихкод','штрих-код','ean','ean-13','штрих код','ean13','gtin','gtin-13'],count:['копий','число копий','копии','количество копий','copies']};
 const names={key:'Ключ',column:'Столбец',sku:'Артикул',brand:'Бренд',stock:'Остаток',price:'Цена',name:'Название',unit:'Единица',code:'EAN-13',count:'Копий'};
 function mappings(){
   if(list)return ['column'];
   if(diff)return ['key'];
   if(tags)return ['name','price','sku','unit','code','count'];
   if(type==='suppliers')return ['sku','price',...(check('withBrand')?['brand']:[]),...(check('stock')?['stock']:[])];
   return [];
 }
 function guess(hdr,s){
   const basic=Tables.mapColumns(s.rows,s.h,0);
   for(const [field,variants] of Object.entries(matches)){
     const found=hdr.map((name,i)=>variants.includes(SheetOps.key(name))?i:-1).filter(i=>i>=0);
     if((basic[field]??-1)<0&&found.length===1)basic[field]=found[0];
   }
   s.map={...basic,column:0,key:basic.id>=0?basic.id:basic.sku>=0?basic.sku:0};
 }
 function prepare(s,redetect=true){
   s.error='';
   try{
     if(s.bytes)s.book=Tables.open(s.bytes,s.name,s.encoding,s.separate==='tab'?'\t':s.separate);
     s.sheetName=s.book.names[s.sheet];
     s.rows=Tables.matrix(s.book,s.sheet);
     if(!s.rows.length)throw Error('Лист пуст. Выберите другой лист или файл.');
     if(csv){s.h=0;s.headers=s.rows[0];return}
     if(redetect){
       s.h=Tables.guess(s.rows,0).h;
     }
     s.headers=SheetOps.header(s);
     guess(s.headers,s);
   }catch(e){s.error=e.message}
 }
 function checkHeaders(s){
   if(s.error)throw Error(s.name+' · '+s.error);
   const required=tags?['name','price']:mappings();
   if(required.some(k=>!Number.isInteger(s.map[k])||s.map[k]<0))throw Error(s.name+' · выберите обязательные столбцы.');
   const selected=mappings().map(k=>s.map[k]).filter(n=>n>=0);
   if(new Set(selected).size!==selected.length)throw Error(s.name+' · для каждого поля укажите отдельный столбец.');
 }
 function useColumn(s,index){
   checkHeaders(s);
   if(list){
     const result=SheetOps.column(s,s.map.column);
     if(result.length>2000000)throw Error('Список больше 2 млн символов.');
     $('list'+index).value=result;
   }else if(tags){
     const cols=mappings(),rows=[];
     SheetOps.records(s,row=>{
       if(rows.length>=300)throw Error('не больше 300 строк для печати');
       const line=cols.map(k=>s.map[k]>=0?String(SheetOps.cell(row,s.map[k],{asCode:k==='sku'||k==='code'})):'');
       if(line.some(v=>/[\r\n\t]/.test(v)))throw Error('уберите табуляцию и переносы строк из значений');
       rows.push(line.map(v=>v.includes('"')?'"'+v.replaceAll('"','""')+'"':v).join('\t'));
     });
     $('tagtext').value=rows.join('\n');
   }
 }
 function numeric(s){
   $('numeric').hidden=true;
   if(!s||s.error)return;
   const amount=s.rows.reduce((n,r)=>Math.max(n,r.length),0);
   $('numeric').querySelector('.line').innerHTML=Array.from({length:amount},(_,i)=>`<label class="tick"><input type="checkbox" name="numeric" value="${i}">${Tables.column(i)}${check('hasHead')&&s.rows[0][i]?' · '+esc(String(s.rows[0][i]).slice(0,55)):''}</label>`).join('');
   // WebKit способен восстановить прежние отметки, если названия полей совпали.
   for(const input of $('numeric').querySelectorAll('input'))input.checked=false;
   $('numeric').hidden=false;
 }
 function picker(i){
   const s=sources[i];
   const parent=$('picked'+(list?i:''));
   if(!s)return;
   const isCsv=!!s.bytes,kind=isDemo?'Учебный пример':s.sheetName;
   const top=many?`<div class="source-title"><strong>${i+1}. ${esc(s.name)}</strong><button class="text-btn" data-remove="${i}" aria-label="Убрать ${esc(s.name)}">Убрать</button></div>`:
     `<div class="source-title"><strong>${esc(s.name)}</strong><button data-remove="${i}" class="text-btn">Убрать</button></div>`;
   const read=isCsv?choose('encoding','Кодировка',encodings,s.encoding)+choose('separate','Разделитель',separators,s.separate):
      choose('sheet','Лист',s.book.names.map((n,k)=>[k,n]),s.sheet);
   const header=csv?'':`<label>Строка заголовков<input type="number" min="1" max="50" data-option="head" value="${Number.isInteger(s.h)?s.h+1:1}"></label>`;
   const controls=s.error?'':mappings().map(k=>choose('map-'+k,names[k]+(tags&&!['name','price'].includes(k)?'':' *'),
     [[-1,'Не выбран'],...s.headers.map((v,j)=>[j,Tables.column(j)+' · '+String(v||'без заголовка').slice(0,65)])],s.map[k]??-1)).join('');
   const label=s.error?'':(isCsv?s.book.encoding.toUpperCase()+' · '+separators.find(([sep])=>sep===(s.book.separator==='\t'?'tab':s.book.separator))?.[1]:kind)+' · строк в файле '+fmt(s.rows.length);
   const preview=(csv||type==='merge'||diff)&&!s.error?`<details ${csv?'open':''}><summary>Посмотреть первые строки</summary>${table([csv&&!check('hasHead')?Array.from({length:s.rows[0].length},(_,i)=>Tables.column(i)):s.headers,...s.rows.slice(csv&&!check('hasHead')?0:s.h+1,s.h+5)],'Первые строки файла',4)}</details>`:'';
   const html=`<div class="source" data-source="${i}">${top}<div class="controls">${read+header+controls}</div>${s.error?'<small class="err">'+esc(s.error)+'</small>':'<small>'+esc(label)+'</small>'}${preview}</div>`;
   const existing=parent.querySelector('[data-source="'+i+'"]');
   if(existing)existing.outerHTML=html;else parent.insertAdjacentHTML('beforeend',html);
 }
 function refresh(){
   if(list)for(const i of listIds)$('picked'+i).textContent='';
   else $('picked').textContent='';
   sources.forEach((s,i)=>{if(s)picker(i)});
   if(csv)numeric(sources[0]);
 }
 function syncValue(i){
   if(!(list||tags))return;
   const input=$(list?'list'+i:'tagtext');
   input.value='';
   if(sources[i]&&!sources[i].error)useColumn(sources[i],i);
 }
 root.addEventListener('change',e=>{
   const ctrl=e.target;
   if(ctrl.type==='file')return;
   if(ctrl.dataset.option){
     const index=Number(ctrl.closest('[data-source]').dataset.source),s=sources[index];
     if(!s)return;
     const id=ctrl.dataset.option;
     invalidate();
     try{
       if(id.startsWith('map-'))s.map[id.slice(4)]=Number(ctrl.value);
       else{
         if(id==='head')s.h=Number(ctrl.value)-1;
         else s[id]=id==='sheet'?Number(ctrl.value):ctrl.value;
         prepare(s,id!=='head');picker(index);
         if(csv)numeric(s);
         const next=root.querySelector('[data-source="'+index+'"] [data-option="'+id+'"]');
         next?.focus({preventScroll:true});
       }
       syncValue(index);
     }catch(e){showError(e)}
   }else if(['stock','withBrand'].includes(ctrl.id)){invalidate();refresh()}
   else if(ctrl.id==='hasHead'){invalidate();numeric(sources[0])}
   else if(ctrl.id==='paper'||ctrl.id==='unit'||ctrl.id==='mode'||ctrl.type==='checkbox')invalidate();
 });
 root.addEventListener('click',e=>{
   const b=e.target.closest('button');
   if(!b)return;
   if(b.dataset.open)$(b.dataset.open).click();
   if(b.dataset.remove!==undefined){
     invalidate();
     const i=+b.dataset.remove;
     if(list){sources[i]=null;$('list'+i).value=''}
     else sources.splice(i,1);
     if(tags)$('tagtext').value='';
     refresh();
   }
   if(b.dataset.index!==undefined)updateGroup(+b.dataset.index);
 });
 async function addFiles(files,index=0){
   if(!files.length||loading)return;
   if(isDemo)reset();
   invalidate();
   const token=version;
   try{
     if(!many&&files.length!==1)throw Error('Выберите один файл.');
     if(csv&&!/\.csv$/i.test(files[0].name))throw Error('Выберите файл с расширением .csv.');
     if(many&&files.length+sources.length>(diff?2:10))throw Error(diff?'Нужно два файла. Уберите лишний файл.':'Не больше 10 файлов.');
     const bundle=(many?sources:[]).concat(files);
     if(bundle.reduce((sum,f)=>sum+f.size,0)>20000000)throw Error('Общий размер файлов превышает 20 МБ.');
     if(many&&new Set(bundle.map(f=>f.name)).size!==bundle.length)throw Error('Имена файлов должны отличаться. Переименуйте один из файлов, чтобы различать источники.');
     loading=true;$('run').disabled=true;root.setAttribute('aria-busy','true');
     const incoming=[];
     for(const file of files){
       const bytes=await LocalFiles.bytes(file);
       if(token!==version)return;
       const s={name:file.name,size:file.size,sheet:0,h:0,encoding:'auto',separate:'auto'};
       if(/\.csv$/i.test(s.name))s.bytes=bytes;
       else s.book=Tables.open(bytes,s.name);
       prepare(s);incoming.push(s);
     }
     if(many)sources.push(...incoming);else sources[index]=incoming[0];
     refresh();syncValue(index);
   }catch(e){if(version===token)showError(e)}
   finally{loading=false;$('run').disabled=false;root.removeAttribute('aria-busy')}
 }
 for(const f of root.querySelectorAll('input[type="file"]'))f.onchange=()=>{
   addFiles([...f.files],list?Number(f.id.at(-1)):0);f.value='';
 };
 if($('drop')){
   const target=$('drop');
   document.addEventListener('dragover',e=>e.preventDefault());
   document.addEventListener('drop',e=>e.preventDefault());
   target.ondragover=e=>{e.preventDefault();target.classList.add('over')};
   target.ondragleave=e=>{if(!target.contains(e.relatedTarget))target.classList.remove('over')};
   target.ondrop=e=>{e.preventDefault();target.classList.remove('over');addFiles([...e.dataTransfer.files])};
 }
 if(list||tags){
   const inputs=list?listIds.map(i=>$('list'+i)):[$('tagtext')];
   for(const area of inputs){
     area.addEventListener('focus',()=>{if(isDemo)area.select()});
     area.addEventListener('input',()=>{
       invalidate();
       if(isDemo&&list)for(const other of inputs)if(other!==area)other.value='';
       isDemo=false;
       const i=list?Number(area.id.at(-1)):0;
       if(sources[i]){sources[i]=null;refresh()}
     });
   }
 }
 function renderLists(){
   const data=SheetOps.lists(val(single?'list2':'list0'),single?null:val('list1'),{trim:check('trim'),ignoreCase:check('fold')});
   const names={dupes:'Повторы',clean:'Без дублей',single:'Только один раз',both:'Совпадения',left:'Только в первом',right:'Только во втором',all:'Все значения'};
   const entries=Object.entries(data.groups);
   const sets=entries.map(([key,items])=>({title:names[key],rows:data.data(items,true),count:items.length,items}));
   sheets=()=>entries.map(([k,a])=>[names[k],data.data(a)]);
   const st=data.stats;
   answer(single?`Непустых строк — ${fmt(st.lines[0])}. Разных значений — ${fmt(st.items)}. Лишних повторов — ${fmt(st.extra)}.`:`Проверено строк — ${fmt(st.lines[0])} и ${fmt(st.lines[1])}. Общих значений — ${fmt(data.groups.both.length)}.`,sets);
 }
 function showWorkbook(text,result){
   sheets=()=>result;
   answer(text,result.map(([title,rows,head=true])=>{
     const cols=rows.reduce((n,r)=>Math.max(n,r.length),0);
     return {title,rows:head?rows:[Array.from({length:cols},(_,i)=>Tables.column(i)),...rows.slice(0,7)],count:rows.length-Number(head)};
   }));
 }
 function calculate(){
   invalidate();
   if(list){renderLists();return}
   if(tags){renderTags();return}
   if(!sources.length)throw Error(csv?'Выберите CSV для конвертации.':'Добавьте файлы.');
   for(const s of sources)checkHeaders(s);
   if(csv){
     const rows=SheetOps.csvData(sources[0].rows,{header:check('hasHead'),numeric:[...document.querySelectorAll('[name="numeric"]:checked')].map(e=>Number(e.value))});
     showWorkbook('Строк в файле — '+fmt(rows.length)+'. Столбцов — '+rows.reduce((n,r)=>Math.max(r.length,n),0)+'.',[['Данные',rows,check('hasHead')]]);
   }else if(type==='merge'){
     const d=SheetOps.merge(sources,check('origin'));
     showWorkbook('Собрано строк — '+fmt(d.out.length-1)+'. Файлов — '+sources.length+'. Повторяющиеся строки сохранены.',[['Общий лист',d.out],['Источники',d.counts]]);
   }else if(diff){
     const d=SheetOps.diff(sources,sources.map(s=>s.map.key),check('trim'),check('fold'));
     const c=d.counts;
     showWorkbook(`Общих полей — ${d.common}. Изменено строк — ${fmt(c.changed)}, совпало — ${fmt(c.same)}. Только в первом — ${fmt(c.onlyA)}, только во втором — ${fmt(c.onlyB)}. Дублей ключа — ${fmt(c.duplicates)}.`,[['Изменения',d.change],['Все ключи',d.out],['Состав таблиц',d.schema]]);
   }else{
     const d=SheetOps.suppliers(sources,{brand:check('withBrand'),stock:check('stock'),mode:val('mode')});
     showWorkbook(`Прочитано строк — ${fmt(d.input)}. Сопоставлено позиций — ${fmt(d.approved.length-1)}. Исходных строк для проверки — ${fmt(d.warnings.length-1)}.`,
       [['Сводка',d.out],['Подходящие',d.approved],['Проверить',d.warnings],['Предложения',d.details]]);
   }
 }
 if(!tags){
   $('take').onclick=async()=>{
     const token=version;
     try{
       $('feedback').textContent='Готовим файл…';$('take').disabled=true;
       await LocalFiles.excel();
       if(token!==version||!sheets)return;
       LocalFiles.workbook(sheets(),(isDemo?'DEMO-':'')+'cenosito-'+type);
       $('feedback').textContent='Готово. Проверьте загрузки браузера.';
     }catch(e){$('feedback').textContent=e.message}
     finally{$('take').disabled=false}
   };
   $('copy').onclick=async()=>{
     const text=views[active].items.map(r=>r.value).join('\n'),token=version;
     try{await navigator.clipboard.writeText(text);if(token===version)$('feedback').textContent='Значения скопированы.'}
     catch{if(token===version){$('copybox').hidden=false;$('manual').value=text;$('manual').select()}}
   };
 }
 function tag(item){
   const [whole,kopecks]=(item.price/100).toFixed(2).split('.');
   return `<div class="tag${item.code?' coded':''}"><div class="tag-name">${esc(item.name)}</div>
   <div class="tag-bottom"><div><div class="tag-price">${esc(fmt(Number(whole)))}<span>,${kopecks} ₽</span></div>
   <div class="tag-unit">за 1 ${esc(item.unit)}</div>${item.sku?`<div class="tag-sku">Арт. ${esc(item.sku)}</div>`:''}</div>${item.code?Retail.svg(item.code):''}</div></div>`;
 }
 function renderTags(){
   const s=val('tagtext'),small=val('paper')==='small',per=small?18:10;
   const data=Retail.tags(Tables.csv(s,s.includes('\t')?'\t':';'),val('unit'));
   if(small&&data.some(v=>v.code))throw Error('Для EAN-13 выберите размер 90 × 53 мм.');
   const doc=document.createElement('div');
   doc.id='sheets';doc.className=small?'small':'wide';doc.setAttribute('aria-hidden','true');
   for(let i=0;i<data.length;i+=per){
     const page=document.createElement('div');page.className='a4';
     page.innerHTML=data.slice(i,i+per).map(tag).join('');doc.append(page);
   }
   document.body.append(doc);
   $('tagpreview').className='label-preview '+doc.className;
   $('tagpreview').innerHTML=data.slice(0,2).map(tag).join('');
   $('print-hint').textContent=(isDemo?'Учебные данные. ':'')+`Ценников — ${data.length}. Листов А4 — ${Math.ceil(data.length/per)}.`;
   $('print-ready').hidden=false;
 }
 if(tags)$('print').onclick=async()=>{
   await document.fonts.ready;
   if(!$('sheets'))return;
   const skipped=[...$('sheets').querySelectorAll('.tag')].findIndex(t=>{
     const checks=[t,...t.querySelectorAll('.tag-name,.tag-bottom,.tag-price,.tag-unit,.tag-sku')];
     return checks.some(c=>c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1);
   });
   if(skipped!==-1){
     status('Текст не помещается на ценник № '+(skipped+1)+'. Сократите название или артикул, либо выберите больший размер.');return;
   }
   window.print();
 };
 function demo(){
   reset();isDemo=true;
   if(type==='lists'){$('list0').value='001\n002\n002\n003';$('list1').value='002\n003\n004'}
   if(single)$('list2').value='А\nБ\nА\nВ';
   if(tags){
     $('paper').value='wide';
     $('tagtext').value='Кабель ВВГнг 3 × 1,5;128;CB-315;м;4006381333931;1\nРозетка двойная, белая;465;EL-104;шт.;;1';
   }
   if(csv){
     $('hasHead').checked=true;
     const bytes=new TextEncoder().encode('Артикул;Название;Цена\n00017;Розетка;125,50\n00018;Кабель;149,90\n00019;Лампа;249');
     sources=[{name:'Пример.csv',size:bytes.length,sheet:0,encoding:'auto',separate:'auto',bytes}];
   }
   if(many){
     const scenarios={
       diff:[[['Код','Товар','Цена'],['001','Блок',89],['002','Розетка',420],['003','Кабель',150]],[['Товар','Код','Цена'],['Розетка','002',465],['Блок','001',89],['Лампа','004',210]]],
       merge:[[['Код','Цена'],['01',152.2],['02',309]],[['Цена','Бренд','Код'],[150,'А','01'],[315,'Б','03']]],
       suppliers:[[['Артикул','Бренд','Цена','Остаток'],['001','А',152.2,5],['002','Б',300,0],['003','В',97,1]],[['Код','Цена','Бренд','Количество'],['001',150,'А',6],['002',330,'Б',2],['003',95,'В',1],['003',90,'В',3]]]
     };
     sources=scenarios[type].map((rows,i)=>({name:(diff?['Было','Стало']:['Склад А','Склад Б'])[i]+'.xlsx',size:0,sheet:0,book:{names:['Прайс'],rows}}));
   }
   sources.forEach(s=>prepare(s));refresh();
   if(csv)$('numeric').querySelector('[value="2"]').checked=true;
   try{calculate()}catch(e){showError(e)}
 }
 $('run').onclick=()=>{
   try{
     calculate();
     const el=$(tags?'print-ready':'answer');
     if(el.getBoundingClientRect().bottom>innerHeight)el.scrollIntoView({block:'start'});
   }catch(e){showError(e)}
 };
 $('demo').onclick=demo;
 $('reset').onclick=()=>{reset();if(list)$('list'+listIds[0]).focus();else if(tags)$('tagtext').focus()};
 demo();
})();
