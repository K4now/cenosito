/* Функции сравнения, преобразования и объединения без доступа к странице. */
const SheetOps=(()=>{
  const C=typeof module==='undefined'?Prices:require('./match.js');
  const fail=text=>{throw Error(text)};
  const txt=v=>v==null?'':String(v);
  const label=v=>txt(v).trim().replace(/\s+/g,' ');
  const key=v=>label(v).toLowerCase();
  const maxRows=20000;
  function lists(a,b=null,{trim=true,ignoreCase=false}={}){
    const map=new Map(),length=[0,0],onlyOne=b===null;
    for(const [side,text] of [a,b].entries()){
      if(text===null)continue;
      if(text.length>2000000)fail('В списке больше 2 млн символов. Разделите его на части.');
      const lines=text.split(/\r\n?|\n/);
      if(lines.length>50001)fail('Проверьте размер списка. Лимит — 50 000 строк.');
      for(let i=0;i<lines.length;i++){
        const raw=lines[i];
        if(!raw.trim())continue;
        if(raw.includes('\t'))fail('Вставьте один столбец. В строке '+(i+1)+' списка '+(side+1)+' есть табуляция.');
        if(raw.length>32000)fail('Значение длиннее 32 000 символов. Проверьте строку '+(i+1)+'.');
        const value=trim?raw.trim():raw;
        const id=ignoreCase?value.toLowerCase():value;
        if(!map.has(id))map.set(id,{value,a:[],b:[]});
        map.get(id)[side?'b':'a'].push(i+1);length[side]++;
      }
      if(length[side]>50000)fail('Лимит — 50 000 строк на список.');
      if(!length[side])fail(onlyOne?'Вставьте столбец или выберите файл.':'Заполните '+(side?'второй':'первый')+' список.');
    }
    const items=[...map.values()],stats={items:items.length,lines:length,extra:length[0]-items.filter(r=>r.a.length).length};
    const groups=onlyOne?
      {dupes:items.filter(r=>r.a.length>1),clean:items,single:items.filter(r=>r.a.length===1)}:
      {both:items.filter(r=>r.a.length&&r.b.length),left:items.filter(r=>!r.b.length),right:items.filter(r=>!r.a.length),all:items};
    const refs=arr=>arr.length>4200?arr.slice(0,4200).join(', ')+' … ('+arr.length+')':arr.join(', ');
    const data=(group,short=false)=>{
      const head=onlyOne?['Значение','Раз','Строки']:['Значение','Строки 1','Строки 2','Раз в 1','Раз в 2'];
      return [head,...(short?group.slice(0,8):group).map(v=>onlyOne?[v.value,v.a.length,refs(v.a)]:[v.value,refs(v.a),refs(v.b),v.a.length,v.b.length])];
    };
    return {stats,groups,data};
  }
  function csvData(rows,{header=true,numeric=[]}={}){
    if(!rows.length||rows.length>maxRows+Number(header)||!rows.some(a=>a.some(v=>txt(v).trim())))fail('Нужны данные, максимум 20 000 строк.');
    const numbers=new Set(numeric);
    return rows.map((row,i)=>row.map((raw,j)=>{
      const v=txt(raw);
      if(!numbers.has(j)||header&&i===0||!v.trim())return v;
      const s=v.trim().replace(/[\u00A0\u202F]/g,' ');
      if(!/^-?(?:\d{1,3}(?: \d{3})+|\d+)(?:[,.]\d+)?$/.test(s)||s.replace(/[^\d]/g,'').length>15||/^-?0\d/.test(s))
        fail('Строка '+(i+1)+', столбец '+(j+1)+'. Проверьте число или оставьте столбец текстом, чтобы сохранить исходное значение.');
      return Number(s.replace(/ /g,'').replace(',','.'));
    }));
  }
  function cell(row,j,{asCode=false}={}){
    const c=row.cells?.[j],v=row[j]??'';
    if(c?.f||c?.F)fail('формула, вставьте результат как значение');
    if(c?.t==='e')fail('ошибка в ячейке');
    if(c?.t==='d'||c?.t==='b'){
      if(asCode)fail('дата или логическое значение вместо кода');
      return c.w||txt(v);
    }
    if(typeof v==='number'){
      if(asCode&&(!Number.isSafeInteger(v)||v<0||String(v).length>15))fail('проверьте точность кода и сохраните его текстом');
      if(c?.w&&/^0+\d+$/.test(c.w))return c.w;
      if(asCode&&c?.w&&c.w!==String(v))fail('код отформатирован как число, переведите его в текст');
    }
    return v;
  }
  function header(source){
    const {rows,h}=source;
    if(!Number.isInteger(h)||h<0||h>=50||!rows[h]?.length)fail('Укажите заполненную строку заголовков от 1 до 50.');
    if(rows[h].hidden)fail('Строка заголовков скрыта.');
    const width=rows.slice(h).reduce((n,r)=>Math.max(n,r.length),0);
    return Array.from({length:width},(_,j)=>label(rows[h][j]));
  }
  function fields(source){
    const names=header(source),indexes=new Map();
    for(let i=0;i<names.length;i++){
      const n=key(names[i]);
      if(!n){
        if(source.rows.slice(source.h).some(r=>txt(r[i]).trim()))fail(source.name+' · заполните название столбца '+(i+1)+'.');
        continue;
      }
      if(indexes.has(n))fail(source.name+' · повторяется заголовок «'+names[i]+'». Переименуйте один из столбцов.');
      indexes.set(n,i);
    }
    if(!indexes.size)fail('Не найдены названия столбцов.');
    return {names,indexes};
  }
  function records(source,callback){
    let n=0;
    for(let i=source.h+1;i<source.rows.length;i++){
      const row=source.rows[i];
      if(!row||!row.some(v=>txt(v).trim()))continue;
      if(row.hidden)fail(source.name+' · строка '+(i+1)+' скрыта. Раскройте строки или скопируйте только видимые значения.');
      try{callback(row,i+1)}catch(e){fail(source.name+' · строка '+(i+1)+' · '+e.message)}
      if(++n>maxRows)fail('Не более 20 000 строк данных.');
    }
    if(n===0)fail(source.name+' · под заголовками нет записей.');
    return n;
  }
  function column(source,index){
    const out=[];
    records(source,row=>{
      const v=txt(cell(row,index,{asCode:true}));
      if(/[\r\n\t]/.test(v))fail('внутри ячейки перенос строки или табуляция');
      out.push(v);
    });
    return out.join('\n');
  }
  function merge(sources,origin=true){
    if(sources.length<2||sources.length>10)fail('Выберите от 2 до 10 файлов.');
    const columns=new Map(),dict=sources.map(fields);
    for(const {names,indexes} of dict)for(const [k,i] of indexes)if(!columns.has(k))columns.set(k,names[i]);
    if(columns.size>100)fail('В объединённой таблице больше 100 разных столбцов.');
    const head=[...columns.values()];
    if(origin)for(const v of ['Файл-источник','Лист-источник','Строка источника']){
      let n=v;
      while(columns.has(key(n)))n+=' (исходный)';
      head.push(n);
    }
    const out=[head],counts=[['Файл','Лист','Строк данных','Полей в файле','Отсутствующие столбцы']];
    sources.forEach((s,i)=>{
      const {indexes}=dict[i],map=[...columns.keys()].map(k=>indexes.get(k));
      const n=records(s,(r,line)=>{
        if(out.length>maxRows||(out.length+1)*head.length>550000)fail('итог больше 20 000 строк или 550 000 ячеек');
        const a=map.map(j=>j===undefined?'':cell(r,j));
        if(origin)a.push(s.name,s.sheetName,line);
        out.push(a);
      });
      counts.push([s.name,s.sheetName,n,indexes.size,head.slice(0,columns.size).filter((_,j)=>map[j]===undefined).join(', ')||'—']);
    });
    return {out,counts};
  }
  function diff(sources,keys,trim=false,fold=false){
    if(sources.length!==2)fail('Выберите два файла.');
    const dict=sources.map(fields),all=new Map(),union=new Map();
    for(let i=0;i<2;i++){
      const {names,indexes}=dict[i];
      if(!indexes.has(key(names[keys[i]])))fail('Укажите ключ в обеих таблицах.');
      for(const [k,j] of indexes)if(j!==keys[i]&&!union.has(k))union.set(k,names[j]);
      records(sources[i],(row,line)=>{
        const id=txt(cell(row,keys[i],{asCode:true}));
        if(!id.trim())fail('нет значения ключа');
        const v=trim?id.trim():id;
        const k=fold?v.toLowerCase():v;
        if(!all.has(k))all.set(k,{id,slots:[[],[]]});
        all.get(k).slots[i].push({row,line});
      });
    }
    const plan=[...union].map(([k,name])=>({name,idx:dict.map(({indexes},i)=>indexes.get(k)===keys[i]?undefined:indexes.get(k))}));
    const matches=plan.filter(p=>p.idx.every(j=>j!==undefined));
    if(!matches.length)fail('Нет общих полей кроме ключа. Проверьте написание заголовков или используйте сравнение списков.');
    const schema=[['Поле','Первый файл','Второй файл'],...plan.map(p=>[p.name,...p.idx.map(j=>j===undefined?'Нет':'Есть')])];
    const change=[['Ключ','Столбец','Было','Стало','Строка 1','Строка 2']];
    const out=[['Ключ','Статус','Полей изменено','Строки 1','Строки 2']];
    const counts={same:0,changed:0,onlyA:0,onlyB:0,duplicates:0};
    const numberList=list=>list.slice(0,4000).map(v=>v.line).join(', ')+(list.length>4000?' …':'');
    for(const {id,slots:[a,b]} of all.values()){
      let label,n=0;
      if(a.length>1||b.length>1){label='Дубль ключа';counts.duplicates++}
      else if(!a.length){label='Только во втором';counts.onlyB++}
      else if(!b.length){label='Только в первом';counts.onlyA++}
      else{
        for(const {name,idx} of matches){
          let old,now;
          try{old=cell(a[0].row,idx[0]);now=cell(b[0].row,idx[1])}catch(e){fail('Ключ '+id+' · '+name+' · '+e.message)}
          if(txt(old)!==txt(now)){
            if(change.length>80000)fail('Найдено больше 80 000 различий. Разбейте таблицы на части.');
            change.push([id,name,old,now,a[0].line,b[0].line]);n++;
          }
        }
        label=n?'Изменено':'Совпадает';counts[n?'changed':'same']++;
      }
      out.push([id,label,a.length===1&&b.length===1?n:'',numberList(a),numberList(b)]);
    }
    return {out,change,counts,schema,common:matches.length};
  }
  function suppliers(sources,{brand=true,stock=true,mode='min'}={}){
    if(sources.length<2||sources.length>10)fail('Для сводки нужно от двух до десяти прайсов.');
    if(!['min','max'].includes(mode))fail('Неизвестный способ отбора.');
    const all=new Map(),bad=new Set(),details=[['Источник','Строка','Артикул','Бренд','Цена, ₽','Остаток','Проверка']],warnings=[];
    const fields=['sku','price',...(brand?['brand']:[]),...(stock?['stock']:[])];
    let input=0;
    for(const [i,s] of sources.entries()){
      const cols=fields.map(k=>s.map[k]);
      if(cols.some(n=>!Number.isInteger(n)||n<0)||new Set(cols).size!==cols.length)fail(s.name+' · проверьте назначения обязательных столбцов.');
      records(s,(row,line)=>{
        if(++input>20000)fail('больше 20 000 строк суммарно');
        const sku=txt(cell(row,s.map.sku,{asCode:true})),manufacturer=brand?txt(cell(row,s.map.brand,{asCode:true})):'';
        const raw=cell(row,s.map.price),price=C.cents(raw);
        const q=stock?txt(cell(row,s.map.stock)).trim():'';
        const qty=stock&&/^\d{1,9}$/.test(q)?Number(q):null;
        let reason=!sku.trim()?'Нет артикула':brand&&!manufacturer.trim()?'Нет бренда':price===null?'Неверная цена':stock&&qty===null?'Проверьте остаток':'';
        if(sku!==sku.trim()||manufacturer!==manufacturer.trim())reason='Уберите пробелы по краям кода и бренда';
        if(brand&&!manufacturer.trim()||sku!==sku.trim()||manufacturer!==manufacturer.trim())bad.add(sku.trim());
        const ref=[s.name,line,sku,manufacturer,price===null?txt(raw):price/100,qty??q,reason];
        details.push(ref);
        if(!sku.trim()||brand&&!manufacturer.trim()){warnings.push(ref);return}
        const k=JSON.stringify([sku,manufacturer]);
        if(!all.has(k))all.set(k,[]);
        all.get(k).push({i,name:s.name,price,qty,sku,manufacturer,reason,ref});
      });
    }
    const head=['Артикул',...(brand?['Бренд']:[]),mode==='min'?'Мин. цена, ₽':'Макс. цена, ₽','Источник цены',...(stock?['Сумма остатков']:[]),'Предложений','Решение'];
    const out=[head],approved=[head];let checks=warnings.length;
    for(const items of all.values()){
      const first=items[0],seen=new Set();
      let why=bad.has(first.sku.trim())?'Проверьте ключ во всех прайсах':'',best=null,sum=0,ties=[];
      for(const v of items){
        if(seen.has(v.i))why='Повтор в одном прайсе';
        seen.add(v.i);
        if(v.reason)why=v.reason;
        if(stock&&!v.qty||v.price===null)continue;
        sum+=v.qty||0;
        if(best===null||(mode==='min'?v.price<best:v.price>best)){best=v.price;ties=[v.name]}
        else if(v.price===best)ties.push(v.name);
      }
      if(best===null&&!why)why='Нет в наличии';
      if(why){
        checks++;
        for(const v of items){v.ref[6]=v.reason||why;warnings.push(v.ref)}
      }
      const result=[first.sku,...(brand?[first.manufacturer]:[]),why?'':best/100,why?'':ties.join(' / '),...(stock?[why?'':sum]:[]),items.length,why||'Сопоставлено'];
      out.push(result);
      if(!why)approved.push(result);
    }
    return {out,details,approved,checks,warnings:[details[0],...warnings],input};
  }
  return {lists,csvData,header,column,merge,diff,suppliers,records,cell,key};
})();
if(typeof module!=='undefined')module.exports=SheetOps;
