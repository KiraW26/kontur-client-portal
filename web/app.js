'use strict';
const $=id=>document.getElementById(id);
const labels={new:'Новая',in_progress:'В работе',done:'Готово'};
const next={new:'in_progress',in_progress:'done'};
let user=null, records=[], selected=null, current=null;
const date=n=>new Date(n*1000).toLocaleString('ru-RU');
function notice(text,error=false){$('notice').textContent=text;$('notice').dataset.error=String(error);}
const drafts=new Map();
let session=0, view=0, listVersion=0;
$('text').addEventListener('input',()=>{
 if(selected) drafts.set(selected,$('text').value);
});
function closeDetail(){
 view++;
 selected=current=null;
 $('detail').hidden=true;
 $('create-panel').hidden=user?.role!=='client';
 $('message-form').reset();
 $('status-panel').hidden=true;
 $('closed').hidden=true;
 delete $('detail-status').dataset.status;
 for(const id of ['messages','history','detail-title','detail-body','owner','detail-status','advance','text-error'])
  $(id).replaceChildren();
}
function loggedOut(){
 session++;
 listVersion++;
 user=null;
 records=[];
 drafts.clear();
 closeDetail();
 clearErrors();
 notice('');
 $('dashboard').hidden=true;
 $('login-view').hidden=false;
 $('logout').hidden=true;
 $('filter').value='';
 $('request-search').value='';
 $('request-stats').hidden=true;
 for(const id of ['count-new','count-in-progress','count-done']) $(id).textContent='0';
 $('dash-title').textContent='Мои заявки';
 for(const id of ['identity','request-list','list-state']) $(id).replaceChildren();
 for(const id of ['login-form','create-form']) $(id).reset();
 $('password').value='';
 $('login').focus();
}
function reportError(error){
 if(!error.stale) notice(error.message,true);
}
async function api(path,body){
 const started=session;
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
 try{const response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal});
 if(started!==session) throw {stale:true};
 if(response.status===401 && path!=='/login'){
  loggedOut();
  throw Object.assign(new Error('Сеанс завершён. Войдите снова.'),{status:401});
 }
 const data=await response.json();
 if(started!==session) throw {stale:true};
 if(!response.ok) throw Object.assign(new Error(data.error||'Запрос не выполнен.'),{field:data.field,status:response.status});
 return data;
 }catch(error){
  if(error.status===401) throw error;
  if(started!==session) throw {stale:true};
  if(error.name==='AbortError'||error instanceof TypeError||error instanceof SyntaxError){
   const hint=body && path.startsWith('/requests') ? 'Сначала нажмите «Обновить» и проверьте, сохранились ли изменения.' : 'Повторите действие.';
   throw new Error('Нет ответа сервера. Проверьте, запущен ли сервер. '+hint);
  }
  throw error;
 }finally{clearTimeout(timer);}
}
function badge(status){const el=document.createElement('span');el.className='badge';el.dataset.status=status;el.textContent=labels[status]||status;return el;}
function searchQuery(){return $('request-search').value.trim().toLocaleLowerCase('ru-RU');}
function matchesSearch(r,query=searchQuery()){
 if(!query) return true;
 if(/^#?\d+$/.test(query)) return String(r.id)===query.replace(/^#/,'')||(!query.startsWith('#')&&r.title.toLocaleLowerCase('ru-RU').includes(query));
 return r.title.toLocaleLowerCase('ru-RU').includes(query);
}
function isVisible(r){const filter=$('filter').value;return (!filter||r.status===filter)&&matchesSearch(r);}
function renderSummary(){
 const allowed=user?.role==='operator';
 $('request-stats').hidden=!allowed;
 for(const [status,id] of [['new','count-new'],['in_progress','count-in-progress'],['done','count-done']])
  $(id).textContent=allowed?String(records.filter(r=>r.status===status).length):'0';
}
function renderList(){const list=$('request-list');list.replaceChildren();const filter=$('filter').value;const query=searchQuery();const visible=records.filter(isVisible);renderSummary();$('list-state').textContent=visible.length?'Найдено: '+visible.length:query?'Не найдено заявок. Измените поиск или статус.':filter?'Нет заявок с выбранным статусом. Выберите «Все статусы».':'Здесь пока нет заявок.';
 for(const r of visible){const button=document.createElement('button');button.className='request-item';button.setAttribute('aria-current',String(r.id===selected));const title=document.createElement('strong');title.textContent='#'+r.id+' · '+r.title;const meta=document.createElement('small');meta.textContent=(user.role==='operator'?r.owner_label+' · ':'')+date(r.updated_at);button.append(title,badge(r.status),meta);button.addEventListener('click',()=>openRequest(r.id,true).catch(reportError));list.append(button);}}
function reconcileList(){
 if(selected&&!records.some(r=>r.id===selected&&isVisible(r))) closeDetail();
 renderList();
}
async function refresh(){
 const version=++listVersion;
 const before=view;
 const data=await api('/requests');
 if(version!==listVersion) return;
 records=data.requests;
 reconcileList();
 if(selected&&before===view) await openRequest(selected);
}
async function openRequest(id,focus=false){
 const version=++view;
 const data=await api('/requests/'+id);
 if(version!==view) return;
 if(!isVisible(data.request)){
  records=records.map(r=>r.id===id?data.request:r);
  reconcileList();
  return;
 }
 if(selected!==id) $('text-error').textContent='';
 selected=id;
 current=data.request;
 if(current.status==='done') drafts.delete(id);
 $('text').value=drafts.get(id)||'';
 renderList();
 $('create-panel').hidden=true;
 $('detail').hidden=false;
 $('detail-title').textContent='#'+id+' · '+current.title;$('detail-status').textContent=labels[current.status];$('detail-status').dataset.status=current.status;$('detail-body').textContent=current.body;$('owner').textContent='Клиент: '+current.owner_label;
 $('history').replaceChildren();for(const h of data.history){const li=document.createElement('li');li.textContent=labels[h.status]+' · '+h.actor_label+' · '+date(h.created_at);$('history').append(li);}
 $('messages').replaceChildren();if(!data.messages.length){const p=document.createElement('p');p.className='hint';p.textContent='Сообщений пока нет. Можно задать вопрос по этой заявке.';$('messages').append(p);}
 for(const m of data.messages){const wrap=document.createElement('article');wrap.className='message';const who=document.createElement('strong');who.textContent=m.author_label;const text=document.createElement('p');text.textContent=m.text;const time=document.createElement('small');time.textContent=date(m.created_at);wrap.append(who,text,time);$('messages').append(wrap);}
 $('message-form').hidden=current.status==='done';$('closed').hidden=current.status!=='done';$('status-panel').hidden=user.role!=='operator'||!next[current.status];$('advance').textContent=next[current.status]?'Перевести: '+labels[next[current.status]]:''; 
 if(focus) $('detail-title').focus();
}
function clearErrors(){for(const id of ['login-error','title-error','body-error','text-error'])$(id).textContent='';}
async function formAction(form,action){clearErrors();const button=form.querySelector('button');button.disabled=true;try{await action();}catch(error){if(error.stale)return;const field=error.field&&$(error.field+'-error');if(field){field.textContent=error.message;$(error.field).focus();}else if(form.id==='login-form'&&!user)$('login-error').textContent=error.message;else notice(error.message,true);}finally{button.disabled=false;}}
function enter(u){user=u;$('login-view').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;$('identity').textContent=u.label;$('dash-title').textContent=u.role==='operator'?'Заявки клиентов':'Мои заявки';$('create-panel').hidden=u.role!=='client';$('new-request').hidden=u.role!=='client';$('password').value='';renderSummary();}
async function afterSave(message,id){
 try{
  await refresh();
  if(id) await openRequest(id,true);
  notice(message);
 }catch(error){
  if(error.stale||error.status===401) return reportError(error);
  notice(message+' Не удалось загрузить данные. Нажмите «Обновить».',true);
 }
}
$('login-form').addEventListener('submit',event=>{
 event.preventDefault();
 session++;
 formAction(event.currentTarget,async()=>{
  notice('');
  const data=await api('/login',{login:$('login').value.trim(),password:$('password').value});
  enter(data.user);
  notice('Вход выполнен.');
  $('filter').focus();
  await refresh();
 });
});
$('create-form').addEventListener('submit',event=>{
 event.preventDefault();
 formAction(event.currentTarget,async()=>{
  const data=await api('/requests',{title:$('title').value.trim(),body:$('body').value.trim()});
  $('create-form').reset();
  $('filter').value='';
  $('request-search').value='';
  await afterSave('Заявка #'+data.id+' сохранена.',data.id);
 });
});
$('message-form').addEventListener('submit',event=>{
 event.preventDefault();
 const id=selected, value=$('text').value;
 formAction(event.currentTarget,async()=>{
  await api('/requests/'+id+'/messages',{text:value.trim()});
  if(drafts.get(id)===value) drafts.delete(id);
  if(selected===id&&$('text').value===value) $('message-form').reset();
  await afterSave('Сообщение по заявке #'+id+' сохранено.');
 });
});
$('filter').addEventListener('change',()=>{view++;reconcileList();});
$('request-search').addEventListener('input',()=>{view++;reconcileList();});
$('new-request').addEventListener('click',()=>{closeDetail();renderList();$('title').focus();});
$('refresh').addEventListener('click',()=>refresh().then(()=>notice('Список обновлён.')).catch(reportError));
$('advance').addEventListener('click',async()=>{const button=$('advance');button.disabled=true;try{await api('/requests/'+selected+'/status',{status:next[current.status]});await afterSave('Статус сохранён.');}catch(e){reportError(e);}finally{button.disabled=false;}});
$('logout').addEventListener('click',async()=>{try{await api('/logout',{});loggedOut();notice('Вы вышли из портала.');$('login').focus();}catch(e){reportError(e);}});
async function restore(){
 try{
  const data=await api('/me');
  enter(data.user);
  await refresh();
 }catch(error){
  if(error.stale||(!user&&error.status===401)) return;
  if(user) notice(error.message+' Нажмите «Обновить».',true);
  else notice(error.message+' Обновите страницу или войдите снова.',true);
 }
}
restore();
