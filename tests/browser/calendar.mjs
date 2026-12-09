// Navegador aislado, API ficticia en loopback y bloqueo de toda red externa.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
const evidenceDir=process.env.CALENDAR_EVIDENCE_DIR||'/tmp/calendar-browser-evidence';
await fs.mkdir(evidenceDir,{recursive:true});
const uid='10000000-0000-4000-8000-000000000002',company='20000000-0000-4000-8000-000000000001';
const linkedCompany='20000000-0000-4000-8000-000000000003';
const linkedName='Empresa paralela para pruebas de calendario, S. de R.L. de C.V.';
const linkedTask='Tarea de la empresa paralela';
const oid=n=>`40000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const cid=n=>`50000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const base='http://127.0.0.1:5179';
async function setup({deny=false,loseResponse=false,linked=false}={}){
 const context=await browser.newContext({viewport:{width:1360,height:1050},timezoneId:'America/Mexico_City',acceptDownloads:true});
 await context.routeWebSocket('**/*',socket=>socket.close());
 const calls=[];let uploads=0;
 const companyRow={id:company,razon_social:'Empresa ficticia',rfc:'EJE000000AAA'};
 const obligations=[['Entrega mensual ficticia',1],['Entrega cumplida ficticia',2],['Entrega de diciembre ficticia',3],['Revisión de control ficticia',4]].map(([nombre,n])=>({id:oid(n),empresa_id:company,nombre,categoria:'immex',presentacion:'mensual',activa:true,catalogo_id:null,responsable_id:null,articulos:'Referencia ficticia',descripcion:'Obligación de prueba local',fecha_vencimiento:'2026-01-01',empresas:companyRow}));
 const occurrences=[['2026-11-07',1],['2026-11-10',2],['2026-12-01',3]].map(([date,n])=>({id:cid(n),obligacion_id:oid(n),empresa_id:company,periodo_key:date.slice(0,7),fecha_vencimiento:date,origen_fecha:'heredada',estado:'pendiente',evento_id:null,regla_id:null,obligaciones:obligations.find(o=>o.id===oid(n)),empresas:companyRow}));
 const completions=[{id:'60000000-0000-4000-8000-000000000002',obligacion_id:oid(2),empresa_id:company,ocurrencia_id:cid(2),periodo_key:'2026-11',completada:true,vigente:true,completada_por:uid,created_at:'2026-11-01T12:00:00Z'}];
 const rules=obligations.map((o,n)=>({id:`rule-${n}`,obligacion_id:o.id,catalogo_id:null,clasificacion_estado:'aprobada',normativa_estado:'pendiente',tipo_control:n===3?'condicion':'periodica',version:1,aplicabilidad:{},parametros:{}}));
 const companies=[companyRow];
 if(linked){
  const linkedRow={id:linkedCompany,razon_social:linkedName,rfc:'PAR000000AAA',domicilio_fiscal:'Domicilio de la empresa paralela',immex_numero:'102-2016'};
  const linkedObligation={...obligations[0],id:oid(5),empresa_id:linkedCompany,nombre:'Entrega de empresa paralela',empresas:linkedRow};
  companies.unshift(linkedRow); // La empresa principal no tiene que aparecer primero.
  obligations.push(linkedObligation);
  occurrences.push({...occurrences[0],id:cid(5),obligacion_id:oid(5),empresa_id:linkedCompany,obligaciones:linkedObligation,empresas:linkedRow});
  rules.push({...rules[0],id:'rule-linked',obligacion_id:oid(5)});
 }
 const tareas=linked ? [
  {id:'80000000-0000-4000-8000-000000000001',empresa_id:company,titulo:'Tarea de la empresa principal',estado:'pendiente',prioridad:'media',created_at:'2026-11-04T00:00:00Z'},
  {id:'80000000-0000-4000-8000-000000000002',empresa_id:linkedCompany,titulo:linkedTask,estado:'pendiente',prioridad:'media',created_at:'2026-11-04T00:00:00Z'},
 ] : [];
 const agentes=linked ? [
  {id:'agente-primary',empresa_id:company,nombre_agente:'Agente de la empresa principal',numero_patente:'1111'},
  {id:'agente-linked',empresa_id:linkedCompany,nombre_agente:'Agente de la empresa paralela',numero_patente:'2222'},
 ] : [];
 const poderes=linked ? [{id:'poder-linked',empresa_id:linkedCompany,nombre:'Apoderado de la empresa paralela',poder_notarial_instrumento:'123'}] : [];
 const domicilios=linked ? [
  {id:'immex-linked',empresa_id:linkedCompany,programa:'immex',domicilio:'Planta autorizada por IMMEX'},
  {id:'prosec-linked',empresa_id:linkedCompany,programa:'prosec',domicilio:'Planta autorizada por PROSEC'},
  {id:'operacion-primary',empresa_id:company,programa:null,domicilio:'Planta de la empresa principal'},
 ] : [];
 const reviews=[{id:'70000000-0000-4000-8000-000000000004',obligacion_id:oid(4),empresa_id:company,revisada_en:'2026-11-01T12:00:00Z',proxima_revision:'2026-11-08',resultado:'verificada'}];
 const user={id:uid,email:'cliente@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-10-01T12:00:00Z'};
 const avisos=linked ? [
  {id:'aviso-primary',user_id:uid,titulo:'Aviso de la empresa principal',referencia_tipo:'obligacion',referencia_id:oid(1),leida:false,created_at:'2026-11-04T00:00:00Z'},
  {id:'aviso-linked',user_id:uid,titulo:'Aviso de la empresa paralela',referencia_tipo:'obligacion',referencia_id:oid(5),leida:false,created_at:'2026-11-04T00:00:00Z'},
 ] : [];
 const exp=Date.parse('2026-11-05T12:00:00Z')/1000;
 const token=[Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',exp})).toString('base64url'),'fixture'].join('.');
 await context.addInitScript(({token,user,exp,company})=>{localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',expires_in:86400,expires_at:exp,token_type:'bearer',user}));localStorage.setItem('selectedEmpresaId',company);localStorage.setItem(`compliance_onboarding_done_${user.id}`,'true');},{token,user,exp,company});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='127.0.0.1')return route.abort();
  if(url.port==='5179')return route.continue();
  if(url.port!=='54321')return route.abort();
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data),headers:{'Access-Control-Allow-Origin':'*'}});
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}});
  const table=url.pathname.split('/').pop();calls.push({table,method:req.method(),body:req.postData(),query:url.search});
  if(url.pathname.includes('/auth/v1/'))return json({user});
  if(url.pathname.includes('/storage/v1/object/')){uploads++;assert.ok(url.pathname.includes(company));return json({Key:'fixture'});}
  if(table==='get_my_role')return json('cliente');
  if(table==='obligacion_v2_puede_registrar')return json(!deny);
  if(table==='asegurar_horizonte_calendario')return json(0);
  if(table==='dias_recordatorio_calendario')return json([{empresa_id:company,tipo:'immex',dias_antes:[7,15]}]);
  if(table==='registrar_cumplimiento_obligacion'){
   const body=JSON.parse(req.postData());assert.equal(body.p_obligacion_id,oid(1));assert.equal(body.p_ocurrencia_id,cid(1));assert.equal(body.p_periodo_key,'2026-11');assert.equal(body.p_notas,'Folio PRUEBA-001');assert.ok(body.p_evidencia_path.startsWith(`${company}/${oid(1)}/2026-11/`));
   if(!completions.some(c=>c.ocurrencia_id===cid(1)))completions.push({id:'60000000-0000-4000-8000-000000000001',obligacion_id:oid(1),empresa_id:company,ocurrencia_id:cid(1),periodo_key:'2026-11',completada:true,vigente:true,completada_por:uid,notas:body.p_notas,evidencia_url:body.p_evidencia_path,created_at:'2026-11-04T18:00:00Z'});
   if(loseResponse){loseResponse=false;return json({message:'Respuesta perdida después de guardar'},503);}return json('60000000-0000-4000-8000-000000000001');
  }
  if(url.pathname.includes('/rpc/'))return json(null);
  let rows=table==='profiles'?[{id:uid,empresa_id:company,nombre_completo:'Persona ficticia',notificaciones_activas:false}]:table==='empresas'?companies:table==='obligaciones'?obligations:table==='obligacion_ocurrencias'?occurrences:table==='obligacion_cumplimientos'?completions:table==='obligacion_reglas'?rules:table==='obligacion_revisiones'?reviews:table==='tareas'?tareas:table==='agentes_aduanales'?agentes:table==='apoderados_legales'?poderes:table==='notificaciones'?avisos:table==='domicilios_operacion'?domicilios:[];
  for(const [key,value] of url.searchParams){
   if(value.startsWith('eq.'))rows=rows.filter(row=>String(key==='obligaciones.activa'?row.obligaciones?.activa:row[key])===value.slice(3));
   if(value.startsWith('in.')){const ids=value.slice(4,-1).split(',');rows=rows.filter(row=>ids.includes(String(row[key])));}
  }
  // FullCalendar carga la unión de la vista abierta y los próximos 30 días.
  const ranges=url.searchParams.get('or');if(ranges)rows=rows.filter(row=>{
   return [...ranges.matchAll(/and\(fecha_vencimiento.gte.([\d-]+),fecha_vencimiento.(lt|lte).([\d-]+)\)/g)].some(([,start,op,end])=>row.fecha_vencimiento>=start&&(op==='lt'?row.fecha_vencimiento<end:row.fecha_vencimiento<=end));
  });
  const range=req.headers().range;if(range){const [from,to]=range.split('-').map(Number);rows=rows.slice(from,to+1);}
  else {const offset=Number(url.searchParams.get('offset')??0),limit=Number(url.searchParams.get('limit')??1000);rows=rows.slice(offset,offset+limit);}
  return json((req.headers().accept??'').includes('application/vnd.pgrst.object+json')?rows[0]??null:rows);
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.clock.setFixedTime(new Date('2026-11-04T18:00:00Z'));
 await page.goto(`${base}/calendario`);
 await page.locator('.fc-dayGridMonth-view').waitFor();
 await page.locator('.fc-event').filter({hasText:'Entrega mensual ficticia'}).first().waitFor();
 await page.waitForTimeout(650); // termina la transición de entrada antes de capturar evidencia
 return {context,page,calls,completions,errors,get uploads(){return uploads;}};
}
try{
 const app=await setup({loseResponse:true});const {page}=app;
 assert.ok(await page.locator('.fc-toolbar-title').innerText().then(t=>t.toLowerCase().includes('noviembre')));
 await page.screenshot({path:`${evidenceDir}/calendario-mes.png`,fullPage:true});
 const event=title=>page.locator('.fc-event').filter({hasText:title}).first();
 assert.equal(await event('Entrega cumplida ficticia').count(),1);
 await page.getByRole('button',{name:'Ocultar cumplidas',exact:true}).click();
 await event('Entrega cumplida ficticia').waitFor({state:'hidden'});
 await event('Entrega mensual ficticia').click();
 const sheet=page.getByRole('dialog');
 await sheet.getByRole('heading',{name:'Entrega mensual ficticia'}).waitFor();
 await sheet.getByText('Cae en fin de semana',{exact:true}).waitFor();
 assert.equal(new URL(page.url()).pathname,'/calendario');
 await sheet.getByLabel('Folio y notas (opcional)').fill('Folio PRUEBA-001');
 await sheet.getByLabel('Archivo de evidencia (opcional)').setInputFiles({name:'evidencia.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nFixture')});
 await page.screenshot({path:`${evidenceDir}/calendario-panel.png`,fullPage:true});
 await sheet.getByRole('button',{name:'Marcar como cumplida'}).click();
 await page.getByText('Error al guardar: Respuesta perdida después de guardar',{exact:false}).first().waitFor();
 await sheet.getByRole('button',{name:'Marcar como cumplida'}).click();
 await sheet.getByRole('button',{name:'Desmarcar cumplimiento'}).waitFor();
 assert.equal(app.uploads,1,'Un reintento no sube otra copia de la evidencia');
 assert.equal(app.completions.filter(c=>c.ocurrencia_id===cid(1)).length,1,'Un reintento no duplica el cumplimiento');
 await sheet.getByRole('button',{name:'Close',exact:true}).click();
 await event('Entrega mensual ficticia').waitFor({state:'hidden'});
 assert.ok((await page.locator('.fc-toolbar-title').innerText()).toLowerCase().includes('noviembre'));
 // Las revisiones virtuales no deben completar una ocurrencia antigua de la condición.
 await event('Revisión interna: Revisión de control ficticia').click();
 await sheet.getByRole('button',{name:'Registrar revisión',exact:true}).waitFor();
 assert.equal(await sheet.getByRole('button',{name:'Marcar como cumplida'}).count(),0);
 await sheet.getByRole('button',{name:'Close',exact:true}).click();
 assert.equal(new URL(page.url()).pathname,'/calendario');
 await page.locator('.fc-next-button').click();
 await event('Entrega de diciembre ficticia').waitFor();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar .ics',exact:true}).click();
 const result=await download;const text=await fs.readFile(await result.path(),'utf8');
 assert.ok(text.includes('SUMMARY:Entrega de diciembre ficticia'));
 assert.ok(!text.includes('Entrega cumplida ficticia'));
 assert.ok(!text.includes('Entrega mensual ficticia'));
 assert.ok(text.includes('DTSTART;VALUE=DATE:20261201'));
 assert.ok(text.includes('TRIGGER:-P7D')&&text.includes('TRIGGER:-P15D'));
 await result.saveAs(`${evidenceDir}/obligaciones-pendientes.ics`);
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>{const table=document.querySelector('.fc-daygrid-body table');return table&&table.getBoundingClientRect().width<350;});
 await page.screenshot({path:`${evidenceDir}/calendario-movil.png`,fullPage:true});
 const controls=await page.locator('.fc-header-toolbar .fc-toolbar-chunk').evaluateAll(elements=>elements.map(e=>({left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})));
 assert.ok(controls.every(rect=>rect.left>=0&&rect.right<=390),'La barra del calendario cabe en móvil');
 assert.deepEqual(app.errors,[]);
 await app.context.close();
 const denied=await setup({deny:true});
 await denied.page.locator('.fc-event').filter({hasText:'Entrega mensual ficticia'}).first().click();
 await denied.page.getByText('Solo consulta: no tienes permiso para registrar en esta obligación.').waitFor();
 assert.equal(await denied.page.getByRole('button',{name:'Marcar como cumplida'}).count(),0);
 await denied.context.close();
 const linked=await setup({linked:true});
 const selector=linked.page.locator('aside').getByRole('combobox',{name:'Empresa activa'});
 await selector.getByText('Empresa ficticia',{exact:true}).waitFor();
 assert.equal(await linked.page.locator('main').getByRole('combobox',{name:'Empresa activa'}).count(),0);
 const primaryEvent=linked.page.locator('.fc-event').filter({hasText:'Entrega mensual ficticia'}).first();
 const linkedEvent=linked.page.locator('.fc-event').filter({hasText:'Entrega de empresa paralela'}).first();
 assert.equal(await linkedEvent.count(),0);
 await selector.click();
 assert.equal(await linked.page.getByRole('option',{name:'Todas las empresas'}).count(),0);
 await linked.page.getByRole('option',{name:linkedName}).click();
 await linkedEvent.waitFor();
 const selectedName=selector.getByText(linkedName,{exact:true});
 await selectedName.waitFor();
 const nameBox=await selectedName.boundingBox();
 const selectorBox=await selector.boundingBox();
 assert.ok(nameBox.y>=selectorBox.y && nameBox.y+nameBox.height<=selectorBox.y+selectorBox.height,'La razón social completa cabe en el selector');
 assert.equal(await primaryEvent.count(),0);
 assert.ok(linked.calls.some(call=>call.table==='asegurar_horizonte_calendario'&&JSON.parse(call.body).p_empresa_id===linkedCompany));
 await selector.click();
 await linked.page.getByRole('option',{name:'Empresa ficticia',exact:true}).click();
 await primaryEvent.waitFor();
 assert.equal(await linkedEvent.count(),0);
 await linked.page.setViewportSize({width:390,height:844});
 await linked.page.getByRole('button',{name:'Abrir menú'}).click();
 await linked.page.getByRole('dialog').getByRole('combobox',{name:'Empresa activa'}).click();
 await linked.page.getByRole('option',{name:linkedName}).click();
 await linked.page.keyboard.press('Escape');
 await linkedEvent.waitFor();
 assert.equal(await primaryEvent.count(),0);
 await linked.page.setViewportSize({width:1360,height:1050});
 const sidebar=linked.page.locator('aside');
 await sidebar.getByRole('button',{name:'Mi Empresa',exact:true}).click();
 await linked.page.getByRole('heading',{name:linkedName,exact:true}).waitFor();
 await linked.page.getByText('Domicilio de la empresa paralela',{exact:true}).waitFor();
 await linked.page.getByRole('tab',{name:'Contactos'}).click();
 const contactos=linked.page.getByRole('tabpanel',{name:'Contactos'});
 await contactos.getByText('Domicilio fiscal',{exact:true}).waitFor();
 await contactos.getByText('Domicilio de la empresa paralela',{exact:true}).waitFor();
 await contactos.getByText('Domicilio autorizado · IMMEX',{exact:true}).waitFor();
 await contactos.getByText('Planta autorizada por IMMEX',{exact:true}).waitFor();
 await contactos.getByText('Domicilio autorizado · PROSEC',{exact:true}).waitFor();
 assert.equal(await contactos.getByText('Planta de la empresa principal',{exact:true}).count(),0);
 assert.equal(await contactos.getByText('No hay domicilios registrados',{exact:true}).count(),0);
 await linked.page.getByText('Agente de la empresa paralela',{exact:true}).waitFor();
 await linked.page.getByText('Apoderado de la empresa paralela',{exact:true}).waitFor();
 assert.equal(await linked.page.getByText('Agente de la empresa principal',{exact:true}).count(),0);
 await linked.page.getByRole('button',{name:'Notificaciones'}).click();
 await linked.page.getByText('Aviso de la empresa paralela',{exact:true}).waitFor();
 assert.equal(await linked.page.getByText('Aviso de la empresa principal',{exact:true}).count(),0);
 await linked.page.keyboard.press('Escape');
 await linked.page.reload();
 await linked.page.getByRole('heading',{name:linkedName,exact:true}).waitFor();
 await selector.click();
 await linked.page.getByRole('option',{name:'Empresa ficticia',exact:true}).click();
 await linked.page.getByRole('heading',{name:'Empresa ficticia',exact:true}).waitFor();
 await selector.click();
 await linked.page.getByRole('option',{name:linkedName}).click();
 await linked.page.getByRole('heading',{name:linkedName,exact:true}).waitFor();
 await sidebar.getByRole('button',{name:'Pendientes',exact:true}).click();
 await linked.page.waitForURL('**/pendientes');
 await linked.page.waitForFunction(name => document.querySelector('aside [role=combobox]')?.textContent.includes(name),linkedName);
 await linked.page.getByText('Entrega de empresa paralela',{exact:true}).first().waitFor();
 assert.equal(await linked.page.getByText('Entrega mensual ficticia',{exact:true}).count(),0);
 await linked.page.getByRole('button',{name:'Ver calendario',exact:true}).click();
 await linkedEvent.waitFor();
 await linked.page.goto(`${base}/tareas`);
 await linked.page.getByText(linkedTask,{exact:true}).first().waitFor();
 assert.equal(await linked.page.getByText('Tarea de la empresa principal',{exact:true}).count(),0);
 await selector.click();
 await linked.page.getByRole('option',{name:'Empresa ficticia',exact:true}).click();
 await linked.page.getByText('Tarea de la empresa principal',{exact:true}).first().waitFor();
 assert.equal(await linked.page.getByText(linkedTask,{exact:true}).count(),0);
 assert.deepEqual(linked.errors,[]);
 await linked.context.close();
 console.log(`PASS: mes inicial, filtro de cumplidas, panel V2 sin navegación, evidencia/reintento, revisión correcta, exportación filtrada con alarmas y permisos. Evidencia: ${evidenceDir}`);
}finally{await browser.close();}
