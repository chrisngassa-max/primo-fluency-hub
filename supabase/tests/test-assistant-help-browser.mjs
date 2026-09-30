import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'../..');
const server=await createServer({root,configFile:false,envDir:false,plugins:[react(),{
 name:'local-help-pilot',configureServer(s){s.middlewares.use(async(req,res,next)=>{
  if(req.url!=='/help-pilot')return next();
  res.setHeader('Content-Type','text/html');
  res.end(await s.transformIndexHtml('/help-pilot','<!doctype html><html lang="fr"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/supabase/tests/assistant-help-pilot.tsx"></script></body></html>'));
 });},
}],resolve:{alias:[{find:'@/lib/assistantHelp',replacement:resolve(root,'supabase/tests/assistant-help-pilot-api.ts')},{find:'@',replacement:resolve(root,'src')}]},server:{host:'127.0.0.1',port:0}});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'help-pilot');
 await page.getByLabel('Objectif élève',{exact:true}).waitFor();
 await page.getByLabel('Objectif élève',{exact:true}).focus();await page.keyboard.press('Tab');
 assert.equal(await page.getByLabel('Consigne simplifiée',{exact:true}).evaluate(el=>el===document.activeElement),true);
 await page.getByRole('button',{name:'Enregistrer le brouillon',exact:true}).focus();await page.keyboard.press('Enter');
 await page.getByText('Brouillon enregistré. La validation reste une action séparée.',{exact:true}).waitFor();
 assert.equal(await page.getByText('Statut : brouillon',{exact:true}).count(),1);
 await page.getByRole('button',{name:'Valider cette révision',exact:true}).focus();await page.keyboard.press('Enter');
 await page.getByText('Statut : validée',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Prévisualiser l’expérience élève'}).click();
 const next=page.getByRole('button',{name:'Demander le prochain indice'});
 await next.click();await page.getByText('Indice 1 : Repère le passage utile.',{exact:true}).waitFor();
 await page.getByLabel('Mode du pilote').selectOption('devoir');assert(await next.isDisabled());
 await page.getByLabel('Mode du pilote').selectOption('entrainement');await next.click();await next.click();assert(await next.isDisabled());
 await page.getByLabel('Mode du pilote').selectOption('evaluation');assert(await next.isDisabled());
 assert.equal(await page.getByText('Indice 1 : Repère le passage utile.',{exact:true}).count(),0);
 await page.getByLabel('Remise simulée').check();await page.getByLabel('Correction libérée (simulation)').check();
 const preview=page.getByLabel('Prévisualisation élève',{exact:true});
 assert.equal(await preview.getByText('Explication de la fixture locale.',{exact:true}).count(),0);
 await page.getByLabel('Mode du pilote').selectOption('devoir');await preview.getByText('Explication de la fixture locale.',{exact:true}).waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 assert(await page.locator('button').evaluateAll(buttons=>buttons.every(b=>b.getBoundingClientRect().height>=44)));
 assert.deepEqual(errors,[]);
 await mkdir(resolve(root,'.local-security-evidence/assistant-help-ui'),{recursive:true});
 await page.screenshot({path:resolve(root,'.local-security-evidence/assistant-help-ui/mobile.png'),fullPage:true});
 console.log('PASS local browser: keyboard, separate save/validate, 390px no overflow, 44px buttons, training/homework/evaluation preview, release gating. Remote requests blocked.');
}finally{await browser?.close();await server.close();}
