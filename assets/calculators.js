(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const type=document.querySelector('[data-tool]').dataset.tool;
 const n=v=>v.toLocaleString('ru-RU',{maximumFractionDigits:2}),money=v=>n(v/100)+' ₽',pct=numb=>n(numb)+'%';
 if(type==='barcode'){
   let current='';
   function update(){
     $('issue').textContent='';$('codeoutput').hidden=true;current='';
     const value=$('gtin').value.replace(/[\s-]/g,'');
     if(!value)return;
     try{
       current=value.length===12?Retail.gtin(value):Retail.ean(value);
       $('codeoutput').hidden=false;
       $('codeimage').innerHTML=Retail.svg(current);
       $('codeinfo').textContent=(value.length===12?'Контрольная цифра — '+current[12]+'. Полный код '+current+'.':'Контрольная цифра совпадает. Это не подтверждает подлинность товара.');
     }catch(e){$('issue').textContent=e.message}
   }
   $('svg').onclick=()=>{if(current)LocalFiles.save(new Blob([Retail.svg(current)],{type:'image/svg+xml'}),'EAN-'+current+'.svg')};
   $('gtin').oninput=update;
   $('demo').onclick=()=>{$('gtin').value='4006381333931';update()};
   $('reset').onclick=()=>{$('gtin').value='';update();$('gtin').focus()};
   update();return;
 }
 const m=type==='margin';
 const fields=m?['cost','extra','value']:['original','cost','value'];
 const modes=m?{price:['Цена продажи, ₽','400'],margin:['Целевая маржа, %','20'],markup:['Целевая наценка, %','25']}:
   {percent:['Скидка, %','15'],price:['Цена по акции, ₽','680'],amount:['Сумма скидки, ₽','120']};
 const item=(text,v)=>`<div><dt>${text}</dt><dd>${v}</dd></div>`;
 let last;
 function render(){
   const value=$('value').value,mode=$('calcMode').value,cost=$('cost').value;
   $('issue').textContent='';$('totals').textContent='';last=null;
   if(fields.every(id=>!$(id).value)){$('totals').textContent='Введите значения для расчёта.';return}
   try{
     if(m){
       const r=Retail.margin({cost,extra:$('extra').value||0,value,mode});
       last={price:r.price/100,margin:r.margin,markup:r.markup};
       $('totals').innerHTML='<dl>'+item('Цена продажи',money(r.price))+item('Разница после затрат',money(r.gain))+item('Маржинальность',pct(r.margin))+item('Наценка',pct(r.markup))+'</dl>';
     }else{
       const r=Retail.discount({original:$('original').value,cost,value,mode});
       last={percent:r.pct,price:r.price/100,amount:r.saved/100};
       $('totals').innerHTML='<dl>'+item('Цена со скидкой',money(r.price))+item('Экономия',money(r.saved))+item('Фактическая скидка',pct(r.pct))+(r.gain===null?'':item('Остаток после затрат',money(r.gain)))+'</dl>';
     }
   }catch(e){$('issue').textContent=e.message;$('totals').textContent='Проверьте исходные значения.'}
 }
 function choose(reset=false){
   const k=$('calcMode').value;
   $('label-value').textContent=modes[k][0];
   $('value').value=reset?modes[k][1]:last&&last[k]>=0?n(last[k]).replace(/\s/g,''):'';
   render();
 }
 for(const id of fields)$(id).oninput=render;
 $('calcMode').onchange=()=>choose();
 $('reset').onclick=()=>{fields.forEach(id=>$(id).value='');render();$(fields[0]).focus()};
 $('demo').onclick=()=>{$('calcMode').selectedIndex=0;fields.forEach(id=>$(id).value=$(id).defaultValue);choose(true)};
 render();
})();
