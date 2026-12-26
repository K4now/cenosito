(()=>{
  const $=id=>document.getElementById(id);
  if(location.protocol==='file:')for(const a of document.querySelectorAll('a[download][data-local]')){
    const bytes=Uint8Array.from(atob(a.dataset.local),s=>s.charCodeAt(0));
    a.download=a.pathname.split('/').pop();
    a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
    delete a.dataset.local;
  }
  for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{
    if(e.target!==d)return;
    const rect=d.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close();
  }));
  if($('copyFormula'))$('copyFormula').onclick=async()=>{
    const node=$('excelFormula');
    try{
      await navigator.clipboard.writeText(node.textContent);
      $('formulaResult').textContent='Формула скопирована.';
    }catch{
      const sel=getSelection(),range=document.createRange();range.selectNodeContents(node);
      sel.removeAllRanges();sel.addRange(range);
      $('formulaResult').textContent='Скопируйте выделенную формулу.';
    }
  };
  if($('trial')){
    const form=$('trial');form.onsubmit=e=>e.preventDefault();
    form.oninput=()=>{
      const val=k=>form.elements.namedItem(k).value;
      const out=$('trialResult');
      try{
        const [r]=Prices.compare([{sku:'1',id:'1',price:val('old')}],[{sku:'1',price:val('cost')}],
          {markup:Prices.cents(val('markup'),true),round:+val('round')});
        if(r.pct===null)throw Error();
        out.textContent=(r.value/100).toLocaleString('ru-RU')+' ₽ · '+(r.pct>0?'+':'')+r.pct.toLocaleString('ru-RU',{maximumFractionDigits:2})+'% · '+r.reason;
      }catch{out.textContent='Укажите положительные цены и наценку от 0 до 1 000%.'}
    };
  }
  if($('request')){
    const main=$('discuss'),dest=main.href;
    const email=$('request').querySelector('.address'),mail=email?.href;
    const source=()=>location.hash.match(/^#from-([a-z]+)$/)?.[1];
    const tools=({orbit:'Сверка прайсов',lists:'Сравнить списки',duplicates:'Найти дубликаты',suppliers:'Сравнить поставщиков',merge:'Объединить файлы',diff:'Сравнить файлы',tags:'Ценники',barcode:'Проверить EAN-13',margin:'Маржа и наценка',discount:'Рассчитать скидку',csv:'CSV в Excel'});
    let tool=tools[source()];
    const calculator=$('payback');
    const amount=v=>Math.round(v).toLocaleString('ru-RU')+' ₽';
    function payoff(){
      const inputs=['runs','minutes','hour'].map($);
      const r=$('paybackResult');
      if(inputs.some(el=>!el.value||!el.checkValidity())){r.textContent='Проверьте число проверок, время и стоимость часа.';return}
      const [runs,min,hour]=inputs.map(el=>Number(el.value));
      const gross=runs*min*hour/60;
      const net=gross-Number($('service').value)*Number(calculator.dataset.service);
      const fee=Number(calculator.dataset.fee);
      const months=net>0?Math.ceil(fee/net):null;
      r.textContent=months?'Стоимость времени за месяц '+amount(gross)+'. После сопровождения '+amount(net)+'. Окупаемость в месяцах — '+months+'.':'При таких вводных настройка не окупается за счёт времени. Попробуйте бесплатную сверку.';
      if(months&&!Number($('service').value))r.textContent='Стоимость времени за месяц '+amount(gross)+'. Окупаемость в месяцах — '+months+'.';
    }
    calculator.oninput=payoff;calculator.onchange=payoff;payoff();
    let message;
    const update=()=>{
      message='Здравствуйте! Хочу проверить, подойдёт ли Ценосито для нашего магазина. Формат — '+$('shopType').value+'. Обновление цен — '+$('freq').value.toLowerCase()+'. Какие примеры столбцов нужны для оценки?';
      if(typeof tool==='string')message+=' На сайте использую «'+tool+'».';
      $('draft').textContent=message;
      main.href=dest+'?text='+encodeURIComponent(message);$('status').textContent='';
      if(email)email.href=mail+'?subject='+encodeURIComponent('Настройка сверки прайсов')+'&body='+encodeURIComponent(message);
    };
    window.addEventListener('hashchange',()=>{if(location.hash!=='#request'){tool=tools[source()];update()}});
    $('shopType').onchange=$('freq').onchange=update;update();
    $('copyRequest').onclick=async()=>{
      try{await navigator.clipboard.writeText(message);$('status').textContent='Текст скопирован.'}
      catch{$('status').textContent=message}
    };
  }
})();
