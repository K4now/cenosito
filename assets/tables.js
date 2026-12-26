const Tables=(()=>{
  const book=()=>globalThis.XLSX;
  const fail=m=>{throw Error(m)};
  const MAX_ROWS=20000,MAX_COLS=100;
  const decode=(buf,enc)=>{
    if(enc==='auto'&&buf[0]===255&&buf[1]===254)enc='utf-16le';
    const read=encoding=>({encoding,text:new TextDecoder(encoding,{fatal:true}).decode(buf)});
    try{return read(enc==='auto'?'utf-8':enc)}
    catch{
      if(enc==='auto')return read('windows-1251');
      fail('Не удалось прочитать символы. Смените кодировку CSV.');
    }
  };
  // Считаем разделители вне кавычек, в том числе в записях с переносами строк.
  function delimiter(s){
    const types=[';','\t',',','|'],stats=types.map(()=>[]);
    let quoted=false,record=0;
    for(let i=0;i<Math.min(s.length,131072)&&record<30;i++){
      const ch=s[i];
      if(ch==='"'&&quoted&&s[i+1]==='"'){i++;continue}
      if(ch==='"'){quoted=!quoted;continue}
      if(quoted)continue;
      if(ch==='\r'||ch==='\n'){record++;if(ch==='\r'&&s[i+1]==='\n')i++;continue}
      const k=types.indexOf(ch);
      if(k>=0)stats[k][record]=(stats[k][record]||0)+1;
    }
    return types.map((ch,i)=>{
      const values=stats[i].filter(Boolean),freq=new Map();
      for(const v of values)freq.set(v,(freq.get(v)||0)+1);
      const repeats=Math.max(0,...freq.values());
      const score=repeats*100+values.length*20+Number(!!stats[i][0])*50+Math.min(10,values[0]||0);
      return {ch,score};
    }).sort((a,b)=>b.score-a.score)[0].ch;
  }
  function csv(s,separator='auto'){
    s=s.replace(/^\uFEFF/,'');
    if(s.includes('\0'))fail('Неизвестная кодировка CSV. Сохраните файл в UTF-8.');
    if(separator==='auto')separator=delimiter(s);
    const rows=[];let row=[],v='',q=false,after=false,n=0;
    function put(){row.push(v);v='';after=false;n++;if(row.length>MAX_COLS||n>550000)fail('Слишком много столбцов или ячеек в CSV. Оставьте нужные поля.')}
    for(let i=0;i<s.length;i++){
      const ch=s[i];
      if(q){
        if(ch==='"'&&s[i+1]==='"'){v+='"';i++}
        else if(ch==='"'){q=false;after=true}
        else v+=ch;
      }else if(ch===separator)put();
      else if(ch==='\r'||ch==='\n'){
        put();rows.push(row);row=[];if(ch==='\r'&&s[i+1]==='\n')i++;
        if(rows.length>MAX_ROWS+50)fail('Лимит файла — 20 000 строк данных.');
      }else if(ch==='"'&&!v&&!after)q=true;
      else if(after||ch==='"')fail('Ошибка кавычек в CSV. Проверьте разделитель или используйте XLSX.');
      else v+=ch;
      if(v.length>32000)fail('В файле есть слишком длинная ячейка.');
    }
    if(q)fail('В CSV есть незакрытые кавычки.');
    if(v||row.length||after){put();rows.push(row)}
    return rows;
  }
  function zipLimits(data){
    const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
    if(data.length<22||v.getUint32(0,true)!==0x04034b50)fail('Нужен файл XLSX без пароля или CSV.');
    let i=data.length-22;
    while(i>Math.max(0,data.length-65558)&&v.getUint32(i,true)!==0x06054b50)i--;
    if(i<=0||v.getUint32(i,true)!==0x06054b50)fail('Не читается архив XLSX.');
    const n=v.getUint16(i+10,true);let offset=v.getUint32(i+16,true),sum=0;
    if(n>2000)fail('Слишком сложная книга. Сохраните нужный лист отдельно.');
    for(let j=0;j<n;j++){
      if(offset+46>i||v.getUint32(offset,true)!==0x02014b50)fail('Нарушена структура XLSX.');
      sum+=v.getUint32(offset+24,true);
      if(sum>55000000)fail('Распакованная книга больше 55 МБ. Удалите картинки и лишние листы.');
      offset+=46+v.getUint16(offset+28,true)+v.getUint16(offset+30,true)+v.getUint16(offset+32,true);
    }
  }
  function open(data,name,enc='auto',sep='auto'){
    if(data.length>10000000)fail('Размер файла должен быть до 10 МБ.');
    if(/\.csv$/i.test(name)){
      const {encoding,text}=decode(data,enc);
      const separator=sep==='auto'?delimiter(text):sep;
      const rows=csv(text,separator);
      return {names:['CSV'],rows,separator,encoding};
    }
    if(!/\.xlsx$/i.test(name))fail('Поддерживаются только .xlsx и .csv. Старую книгу .xls сохраните в формате .xlsx.');
    zipLimits(data);
    let wb;
    try{wb=book().read(data,{type:'array',dense:true,cellFormula:true,cellText:true,cellHTML:false,cellStyles:true,cellDates:true,sheetRows:MAX_ROWS+51})}
    catch{fail('Не удалось открыть XLSX. Сохраните книгу без пароля или используйте CSV.')}
    const names=wb.SheetNames.filter((n,i)=>!wb.Workbook?.Sheets?.[i]?.Hidden);
    if(!names.length)fail('В книге нет видимых листов.');
    return {wb,names};
  }
  function matrix(source,index){
    if(source.rows)return source.rows;
    const sheet=source.wb.Sheets[source.names[index]];
    if(!sheet?.['!ref'])return [];
    const size=book().utils.decode_range(sheet['!fullref']||sheet['!ref']);
    if(size.e.r>=MAX_ROWS+50||size.e.c>=MAX_COLS||(size.e.r+1)*(size.e.c+1)>550000)fail('Лист слишком большой. Оставьте до 20 000 строк, 100 столбцов и 550 000 ячеек.');
    const rows=[];
    for(let i=0;i<=size.e.r;i++){
      const a=sheet['!data']?.[i]||[];
      const line=a.map(c=>c?.f||c?.F?'[формула]':c?.t==='e'?'[ошибка Excel]':c?.v??'');
      if(sheet['!rows']?.[i]?.hidden)line.hidden=true;
      line.cells=a;rows.push(line);
    }
    return rows;
  }
  const synonyms={
    id:['id варианта','вариант id','variant id','variant_id','id товара','id','идентификатор','внутренний id','код товара','product id','ид'],
    sku:['артикул','артикул товара','sku','артикул варианта','арт','код поставщика','артикул поставщика','код','article','vendorcode','vendor code','part number','модель'],
    brand:['бренд','производитель','brand','марка','изготовитель'],
    name:['название товара','наименование товара','наименование','товар','название','name','title','модель товара','позиция'],
    price:['цена продажи','цена','новая цена','старая цена','цена за единицу','цена поставщика','розничная цена','цена розничная','ррц','закупка','закупочная цена','цена закупки','прайс','стоимость','price','retail price','розница','опт']
  };
  const clean=s=>String(s??'').toLowerCase().replace(/\s*[,(/]?\s*(руб\.?|р\.|₽|rub)\)?$/iu,'').replace(/[.:]+$/,'').replace(/\s+/g,' ').trim();
  function guess(rows,role){
    let h=0,max=-1;
    rows.slice(0,50).forEach((a,i)=>{
      if(a.hidden||!a.some(v=>String(v??'').trim()))return;
      const labels=a.map(clean);
      const score=Object.keys(synonyms).reduce((n,k)=>n+(labels.some(l=>synonyms[k].includes(l))?k==='sku'||k==='price'?5:1:0),0);
      if(score>max){max=score;h=i}
    });
    return {h,map:mapColumns(rows,h,role)};
  }
  function mapColumns(rows,h,role){
    const labels=(rows[h]||[]).map(clean),map={};
    for(const k of Object.keys(synonyms)){
      if(k==='id'&&role===1){map.id=-1;continue}
      const matches=labels.map((v,i)=>synonyms[k].includes(v)?i:-1).filter(i=>i>=0);
      map[k]=matches.length===1?matches[0]:-1;
    }
    return map;
  }
  function preset(rows,role,columns){
    if(!columns||!Object.keys(columns).length)return null;
    const keys=Object.values(columns);
    const h=rows.slice(0,50).findIndex(a=>!a.hidden&&keys.every(k=>a.filter(v=>String(v)===k).length===1));
    if(h<0)return null;
    const map=mapColumns(rows,h,role);
    for(const [k,v] of Object.entries(columns))map[k]=rows[h].findIndex(x=>String(x)===v);
    // Указанные магазином столбцы имеют приоритет перед необязательными догадками.
    const assigned=new Set(Object.keys(columns).map(k=>map[k]));
    for(const k of Object.keys(map))if(!Object.hasOwn(columns,k)&&assigned.has(map[k]))map[k]=-1;
    return {h,map};
  }
  function extract(rows,h,map,role,settings){
    if(!Number.isInteger(h)||h<0||h>=rows.length||h>=50)fail('Укажите строку заголовков от 1 до 50.');
    if(rows[h].hidden)fail('Строка заголовков скрыта. Выберите видимую строку.');
    const required=['sku','price'];
    if(role===0){required.push('id');if(settings.target==='insales')required.push('name')}
    if(settings.brand)required.push('brand');
    if(required.some(k=>!Number.isInteger(map[k])||map[k]<0))fail('Выберите столбцы для всех обязательных полей.');
    const indexes=Object.values(map).filter(a=>a>=0);
    if(new Set(indexes).size!==indexes.length)fail('Для разных полей нужны разные столбцы.');
    const result=[];
    for(let i=h+1;i<rows.length;i++){
      const row=rows[i];
      if(!row||!row.some(v=>String(v??'').trim()!==''))continue;
      let issue=row.hidden?'Скрытая строка':'';
      function value(k){
        const col=map[k],raw=row[col]??'',c=row.cells?.[col];
        if(!c)return String(raw);
        if(c.f||c.F||c.t==='e'||c.t==='d'||c.t==='b'){
          if(k!=='name'||role===0&&settings.target==='insales')issue=c.f||c.F?'Формула Excel':c.t==='e'?'Ошибка Excel':'Дата или логическое значение';
          return c.f||c.F?'[формула]':String(c.w??raw);
        }
        if((k==='id'||k==='sku'||k==='brand')&&c.t==='n'){
          if(!Number.isSafeInteger(raw)||raw<0||String(raw).length>15)issue='Проверьте точность кода';
          if(c.w&&/^0+\d+$/.test(c.w))return c.w;
          if(c.w&&c.w!==String(raw)&&!issue)issue='Числовой формат кода';
        }
        return String(raw);
      }
      const s={line:i+1,id:role?'':value('id'),sku:value('sku'),price:value('price'),name:value('name'),brand:settings.brand?value('brand'):'',issue};
      result.push(s);
      if(result.length>MAX_ROWS)fail('Не более 20 000 строк данных на файл.');
    }
    if(!result.length)fail('Под строкой заголовков нет данных.');
    return result;
  }
  function column(n){
    let a='';
    for(n=n+1;n>0;n=Math.floor((n-1)/26))a=String.fromCharCode(65+(n-1)%26)+a;
    return a;
  }
  function exportFile(sheets){
    const x=book(),wb=x.utils.book_new();
    for(const [name,rows,filter=true] of sheets){
      if(!rows.length)fail('Нет данных для выгрузки.');
      for(const row of rows)for(const v of row)if(typeof v==='string'&&v.length>32767)fail('Есть ячейка длиннее 32 767 символов. Сократите её в исходнике.');
      const ws=x.utils.aoa_to_sheet(rows);
      ws['!cols']=Array.from({length:rows.reduce((n,a)=>Math.max(n,a.length),0)},(_,i)=>({wch:Math.max(14,Math.min(58,Math.max(...rows.slice(0,100).map(row=>String(row[i]??'').length))+4))}));
      if(filter&&rows.length>1)ws['!autofilter']={ref:ws['!ref']};
      x.utils.book_append_sheet(wb,ws,name);
    }
    return new Uint8Array(x.write(wb,{type:'array',bookType:'xlsx',compression:true}));
  }
  return {open,matrix,guess,mapColumns,preset,extract,exportFile,csv,column};
})();
if(typeof module!=='undefined')module.exports=Tables;
