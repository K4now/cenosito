/* Общие действия с таблицами. Ни один файл пользователя не покидает вкладку. */
const LocalFiles=(()=>{
  const path=document.currentScript?.src;
  let loading;
  function excel(){
    if(globalThis.XLSX)return Promise.resolve();
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=new URL('vendor/xlsx.full.min.js',path).href;
      s.onload=()=>resolve();
      s.onerror=()=>{loading=null;s.remove();reject(Error('Не открылась библиотека Excel. Проверьте папку assets и повторите попытку.'))};
      document.head.append(s);
    });
    return loading;
  }
  async function bytes(file){
    if(file.size>10000000)throw Error('Файл больше 10 МБ. Удалите лишние листы и изображения.');
    if(!file.size)throw Error('Файл пуст.');
    if(/\.xlsx$/i.test(file.name))await excel();
    return new Uint8Array(await file.arrayBuffer());
  }
  function save(blob,name){
    const u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),60000);
  }
  function workbook(sheets,name){
    const type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    save(new Blob([Tables.exportFile(sheets)],{type}),name+'.xlsx');
  }
  const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  return {excel,bytes,workbook,save,esc};
})();
