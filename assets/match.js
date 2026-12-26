/* Денежные значения в копейках, проценты в сотых долях процента.
   Функция compare не меняет входные таблицы и не имеет внешних зависимостей. */
const Prices=(()=>{
  const defaults={tolerance:50,limit:30,markup:0,round:1,fold:false,brand:false,
    target:'generic',bands:[],aliases:[],out:['ID','Цена'],exclude:[]};
  const err=m=>{throw Error(m)};
  const str=v=>v==null?'':String(v);
  const maxMoney=99999999999;
  function cents(input,zero=false){
    let s=str(input).replace(/[\u00a0\u202f]/g,' ').trim().replace(/\s*(?:₽|руб\.?|р\.?|RUB)$/iu,'');
    if(!/^(?:\d{1,3}(?: \d{3})+|\d+)(?:[,.]\d{1,2})?$/.test(s)) return null;
    const [whole,fract='']=s.replace(/ /g,'').split(/[,.]/);
    const n=Number(whole)*100+Number(fract.padEnd(2,'0'));
    return Number.isSafeInteger(n)&&n<=maxMoney&&n>=(zero?0:1)?n:null;
  }
  function validate(r){
    const safe=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
    if(!safe(r.tolerance,0,maxMoney)||!safe(r.limit,1,10000)||!safe(r.markup,0,100000)||![1,100,500,1000,5000,10000].includes(r.round))
      err('Проверьте порог, наценку и округление.');
    if(typeof r.fold!=='boolean'||typeof r.brand!=='boolean'||!['generic','insales'].includes(r.target))err('Неизвестный формат сверки.');
    if(!Array.isArray(r.bands)||!Array.isArray(r.aliases)||!Array.isArray(r.exclude))err('Ошибка профиля.');
    if(!Array.isArray(r.out)||r.out.length!==2||r.out.some(x=>typeof x!=='string'||!x.trim())||r.out[0]===r.out[1])err('Нужны два разных заголовка обновления.');
    let last=-1;
    for(const [from,markup] of r.bands){
      if(!safe(from,last+1,maxMoney)||!safe(markup,0,100000))err('Проверьте диапазоны наценки профиля.');
      last=from;
    }
    if(r.exclude.some(x=>typeof x!=='string'||!x.trim()))err('В исключениях нужны непустые артикулы.');
    const keys=new Set();
    for(const [a,b] of r.aliases){
      if(typeof a!=='string'||typeof b!=='string'||!a.trim()||!b.trim()||keys.has(normal(a,r)))err('Проверьте соответствия артикулов в профиле.');
      keys.add(normal(a,r));
    }
  }
  const normal=(s,r)=>r.fold?str(s).trim().replace(/[а-яёa-z]/g,c=>c.toUpperCase()):str(s);
  function sale(price,r){
    let m=r.markup;
    for(const [from,markup] of r.bands)if(price>=from)m=markup;
    // Округление до копейки по математическому правилу. Для целых шагов всегда вверх.
    const n=BigInt(price)*(10000n+BigInt(m)),step=BigInt(r.round);
    return Number((r.round===1?(n+5000n)/10000n:((n+10000n*step-1n)/(10000n*step))*step));
  }
  function compare(shop,supplier,input={}){
    const r={...defaults,...input};validate(r);
    const aliases=new Map(r.aliases.map(([a,b])=>[normal(a,r),b])),forbidden=new Set(r.exclude.map(x=>normal(x,r)));
    const idCount=new Map(),count=new Map(),index=new Map(),fallback=new Map();
    const add=(m,k)=>m.set(k,(m.get(k)||0)+1);
    function product(a,right){
      const sku=normal(a.sku,r);
      return right&&aliases.has(sku)?normal(aliases.get(sku),r):sku;
    }
    function key(a,right){
      const v=product(a,right);
      return !v.trim()||r.brand&&!str(a.brand).trim()?'':JSON.stringify([v,r.brand?normal(a.brand,r):'']);
    }
    for(const s of shop){
      add(count,key(s,false));
      add(idCount,str(s.id).trim().toUpperCase());
    }
    for(const p of supplier){
      const k=key(p,true);
      if(!index.has(k))index.set(k,[]);
      index.get(k).push(p);
      if(!k&&str(p.sku).trim())fallback.set(product(p,true),true);
    }
    const result=[];
    function decide(s,list){
      const k=key(s,false),id=str(s.id),old=cents(s.price),p=list.length===1?list[0]:null;
      const incoming=p?cents(p.price):null;
      const calc=incoming!==null?sale(incoming,r):null;
      const value=calc>maxMoney?null:calc;
      const delta=old!==null&&value!==null?value-old:null;
      const pct=delta===null?null:100*delta/old;
      const base={s,list,old,incoming,value,delta,pct};
      const review=reason=>({...base,status:'review',reason});
      if(s.issue)return review(s.issue);
      if(!str(s.sku).trim())return review('Нет артикула');
      if(!k)return review('Нет бренда');
      if(!id.trim())return review('Нет ID');
      if(id.trim()!==id||/[\u0000-\u001f]/.test(id))return review('Пробел или перенос в ID');
      if(idCount.get(id.trim().toUpperCase())>1)return review('Повтор ID');
      if(r.target==='insales'&&!str(s.name).trim())return review('Нет названия');
      if(count.get(k)>1)return review('Дубль в каталоге');
      if(forbidden.has(normal(s.sku,r)))return review('Исключён правилами');
      if(old===null)return review('Проверьте старую цену');
      if(fallback.has(normal(s.sku,r)))return review('Нет бренда у поставщика');
      if(!list.length)return review('Нет в прайсе');
      if(!p)return review('Дубль в прайсе');
      if(p.issue)return review(p.issue);
      if(value===null)return review('Проверьте новую цену');
      if(Math.abs(delta)<=r.tolerance)return {...base,status:'same',reason:delta?'В пределах допуска':'Без изменений'};
      if(Math.abs(delta)*100>old*r.limit)return review('Изменение больше '+r.limit+'%');
      return {...base,status:'ready',reason:'К обновлению'};
    }
    for(const s of shop){
      const k=key(s,false),data=k?index.get(k)||[]:[];
      result.push(decide(s,data));
    }
    for(const p of supplier){
      const k=key(p,true);
      if(!k||!count.has(k)){
        const price=cents(p.price);
        result.push({s:null,list:[p],incoming:price,old:null,value:null,delta:null,pct:null,status:'review',
          reason:p.issue||(!str(p.sku).trim()?'Нет артикула':!k?'Нет бренда':index.get(k).length>1?'Дубль вне каталога':'Только в прайсе')});
      }
    }
    return result;
  }
  function changes(rows,r,back=false){
    const insales=r.target==='insales';
    const out=[insales?['ID варианта','Название товара','Цена продажи']:r.out];
    for(const row of rows){
      if(row.status!=='ready'||row.skip)continue;
      const c=(back?row.old:row.value)/100;
      out.push(insales?[str(row.s.id),str(row.s.name),c]:[str(row.s.id),c]);
    }
    return out;
  }
  function counts(rows){
    const c={all:rows.length,ready:0,review:0,same:0,picked:0};
    for(const row of rows){c[row.status]++;if(row.status==='ready'&&!row.skip)c.picked++}
    return c;
  }
  function summary(rows){
    const stats={...counts(rows),up:0,down:0,before:0,after:0,causes:[],sharp:[]};
    const reasons=new Map();
    for(const row of rows){
      if(row.status==='ready'&&!row.skip){
        if(row.delta>0)stats.up++;else stats.down++;
        stats.before+=row.old;stats.after+=row.value;
      }
      if(row.status==='review'){
        reasons.set(row.reason,1+(reasons.get(row.reason)||0));
        if(row.pct!==null&&row.reason.startsWith('Изменение больше'))stats.sharp.push(row);
      }
    }
    stats.sharp=stats.sharp.sort((a,b)=>Math.abs(b.pct)-Math.abs(a.pct)).slice(0,5);
    stats.causes=[...reasons.entries()].sort((a,b)=>b[1]-a[1]);
    return stats;
  }
  return {defaults,cents,validate,compare,changes,counts,summary};
})();
if(typeof module!=='undefined')module.exports=Prices;
