(()=>{
  const $=id=>document.getElementById(id);
  const controls=$('compareControl');
  const prepared=[Control.stock,Control.vendor].map((rows,i)=>{
    const {map,h}=Tables.guess(rows,i);
    return Tables.extract(rows,h,map,i,Prices.defaults);
  });
  const result=$('controlResult'),table=$('casesBody');
  let verified=false;
  function show(){
    try{
      const tolerance=Prices.cents($('checkTolerance').value,true);
      if(!$('checkLimit').checkValidity()||tolerance===null)throw Error('Проверьте допуск и целый процент от 1 до 10 000.');
      const limit=Number($('checkLimit').value);
      const rows=Prices.compare(...prepared,{tolerance,limit});
      let changes=0;
      const stats=Prices.counts(rows);
      [...table.rows].forEach((tr,i)=>{
        const value=rows[i].reason,changed=value!==Control.cases[i][4];
        if(changed)changes++;
        tr.cells[3].textContent=value;
        tr.classList.toggle('changed',changed);
      });
      const base=limit===30&&tolerance===50;
      result.textContent='К обновлению '+stats.ready+' · проверить '+stats.review+' · без изменений '+stats.same+'. '+
        (base&&!changes?'Все 20 решений совпадают с эталоном.':'Отличий от эталона — '+changes+'.');
      $('controlTable').hidden=false;
      $('caseTitle').textContent=base?'Решение':'Новое решение';
      $('testBooks').disabled=verified;
    }catch(error){result.textContent=error.message;$('controlTable').hidden=true}
  }
  controls.oninput=show;controls.onsubmit=e=>e.preventDefault();
  $('controlReset').onclick=()=>{controls.reset();show()};
  $('testBooks').onclick=async e=>{
    e.currentTarget.disabled=true;
    const label=$('verifyResult');label.textContent='Проверяем запись и чтение Excel…';
    try{
      await LocalFiles.excel();
      const test=[Control.stock,Control.vendor].map((book,i)=>{
        const data=Tables.exportFile([['Цены',book]]);
        const matrix=Tables.matrix(Tables.open(data,'Проверка.xlsx'),0);
        const {map,h}=Tables.guess(matrix,i);
        return Tables.extract(matrix,h,map,i,Prices.defaults);
      });
      const rows=Prices.compare(...test);
      if(rows.length!==Control.cases.length||rows.some((r,i)=>r.reason!==Control.cases[i][4])||
        [false,true].some(back=>JSON.stringify(Prices.changes(rows,Prices.defaults,back))!==JSON.stringify(Control.updates(back))))throw Error('В этом браузере получено расхождение с эталоном. Проверьте файлы вручную.');
      label.textContent='При стандартных правилах совпали 20 из 20 решений, все четыре цены обновления и четыре прежние цены для возврата.';
      verified=true;
    }catch(error){label.textContent=error.message}
    $('testBooks').disabled=verified;
  };
  show();
})();
