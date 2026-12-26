/* Суммы в копейках, ставки в сотых долях процента. Округление на границе расчёта. */
const Retail=(()=>{
  const P=typeof module==='undefined'?Prices:require('./match.js');
  const fail=text=>{throw Error(text)};
  const max=99999999999;
  function money(v,zero=false){
    const value=P.cents(v,zero);
    if(value===null)fail('Укажите сумму '+(zero?'от нуля':'больше нуля')+' с точностью до двух знаков.');
    return value;
  }
  function rate(v,limit){
    const s=String(v).trim().replace(/%$/,'').trim();
    if(!/^\d+(?:[,.]\d{1,2})?$/.test(s)||P.cents(s,true)===null||P.cents(s,true)>limit)
      fail('Укажите процент от 0 до '+(limit/100).toLocaleString('ru-RU')+' с точностью до двух знаков.');
    return P.cents(s,true);
  }
  function ratio(a,b,c,ceil=false){
    const n=BigInt(a)*BigInt(b),d=BigInt(c);
    const v=Number((n+(ceil?d-1n:d/2n))/d);
    if(v>max)fail('Результат больше 999 999 999,99 ₽. Уменьшите значения.');
    return v;
  }
  function margin({cost,extra=0,mode='price',value}){
    const sum=money(cost)+money(extra,true);
    if(sum>max)fail('Проверьте сумму затрат.');
    let price;
    if(mode==='price')price=money(value);
    else if(mode==='margin')price=ratio(sum,10000,10000-rate(value,9999),true);
    else if(mode==='markup')price=ratio(sum,10000+rate(value,1000000),10000,true);
    else fail('Неизвестный режим.');
    const gain=price-sum;
    return {sum,price,gain,margin:gain*100/price,markup:gain*100/sum};
  }
  function discount({mode='percent',original,value,cost=''}){
    const base=money(original);
    let price;
    if(mode==='percent')price=ratio(base,10000-rate(value,10000),10000);
    else if(mode==='price')price=money(value,true);
    else if(mode==='amount')price=base-money(value,true);
    else fail('Неизвестный режим.');
    if(price<0||price>base)fail('Итоговая цена и сумма скидки должны быть от нуля до исходной цены.');
    const gain=String(cost).trim()===''?null:price-money(cost,true);
    return {base,price,saved:base-price,pct:100*(base-price)/base,gain};
  }
  function gtin(body){
    if(!/^\d{12}$/.test(body))fail('Для расчёта нужны первые 12 цифр.');
    let sum=0;
    for(let i=0;i<12;i++)sum+=Number(body[i])*(i%2===0?1:3);
    return body+String((10-sum%10)%10);
  }
  function ean(raw){
    const n=String(raw).trim();
    if(!/^\d{13}$/.test(n))fail('Нужно ровно 13 цифр EAN-13, включая начальные нули.');
    if(gtin(n.slice(0,12))!==n)fail('Контрольная цифра не совпадает. Сверьте номер с упаковкой.');
    return n;
  }
  function bars(raw){
    const n=ean(raw);
    const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'][Number(n[0])];
    const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
    const right=left.map(bits=>bits.replace(/[01]/g,v=>v==='1'?'0':'1'));
    const other=right.map(bits=>[...bits].reverse().join(''));
    let bits='101';
    for(let i=1;i<=6;i++)bits+=(parity[i-1]==='L'?left:other)[Number(n[i])];
    bits+='01010';
    for(let i=7;i<=12;i++)bits+=right[Number(n[i])];
    return bits+'101';
  }
  function svg(raw){
    const n=ean(raw),bits=bars(n);
    const guards=new Set([0,2,46,48,92,94]);
    const d=[...bits].map((v,i)=>v==='1'?'M'+(11+i)+' 0h1v'+(guards.has(i)?74.24:69.24)+'h-1Z':'').join('');
    return '<svg class="ean" viewBox="0 0 113 79" width="37.29mm" height="26.07mm" role="img" aria-label="EAN-13 '+n+'" xmlns="http://www.w3.org/2000/svg"><rect width="113" height="79" fill="white"/><path fill="black" d="'+d+'"/><g fill="black" font-family="monospace" font-size="9.5" text-anchor="middle"><text x="5" y="77.6">'+n[0]+'</text><text x="35" y="77.6" textLength="40" lengthAdjust="spacing">'+n.slice(1,7)+'</text><text x="82" y="77.6" textLength="40" lengthAdjust="spacing">'+n.slice(7)+'</text></g></svg>';
  }
  function tags(rows,unit='шт.'){
    const out=[];
    const field=(v,n,name)=>{
      const s=String(v??'').trim();
      if(!s||s.length>n)fail(name+' должно содержать от 1 до '+n+' знаков.');
      return s;
    };
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(!row.some(x=>String(x??'').trim()))continue;
      try{
        if(row.length>6)fail('Оставьте не больше шести столбцов.');
        const [name,price,sku='',u,barcode='',count='']=row;
        const copies=String(count).trim()||'1';
        if(!/^[1-9]\d{0,2}$/.test(copies)||Number(copies)>300)fail('Укажите от 1 до 300 копий целым числом.');
        const item={name:field(name,68,'Название'),price:money(price),sku:String(sku).trim(),unit:field(String(u??'').trim()||unit,9,'Поле единицы'),code:String(barcode).trim()};
        if(item.price>999999999||item.sku.length>25)fail('Лимит цены 9 999 999,99 ₽, артикула — 25 знаков.');
        if(item.code)ean(item.code);
        if(out.length+Number(copies)>300)fail('Можно подготовить до 300 ценников за раз.');
        for(let j=0;j<Number(copies);j++)out.push(item);
      }catch(e){fail('Строка '+(i+1)+' · '+e.message)}
    }
    if(!out.length)fail('Введите товары по одному в каждой строке.');
    return out;
  }
  return {money,rate,margin,discount,ean,gtin,bars,svg,tags};
})();
if(typeof module!=='undefined')module.exports=Retail;
