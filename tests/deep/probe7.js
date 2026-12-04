const { chromium, openDeep, deep, api } = require('./helpers');
(async () => {
  const browser = await chromium.launch();
  const h = await openDeep(browser); const page = h.page;
  console.log(await deep(page, `(()=>{
    const tr={},modes={},pats={};let finals=0,bosses=0,minis=0,jefes=0,shots=0;
    for(const k in KIND){const K=KIND[k];if(K.tr)tr[K.tr]=(tr[K.tr]|0)+1;modes[K.mode]=(modes[K.mode]|0)+1;if(K.pat)pats[K.pat]=(pats[K.pat]|0)+1;if(K.pats)K.pats.forEach(p=>pats['multi:'+p]=(pats['multi:'+p]|0)+1);
      if(K.final)finals++;if(K.boss&&!K.final)bosses++;if(K.mini)minis++;if(K.jefe)jefes++;if(K.shot)shots++;}
    return JSON.stringify({tr,modes,pats,finals,bosses,minis,jefes,shots, sample:KIND['lobo'], final:KIND['fin_bosque'], guardian:KIND['m_rey_ciervo']},null,2)
  })()`));
  await h.ctx.close(); await browser.close();
})();
