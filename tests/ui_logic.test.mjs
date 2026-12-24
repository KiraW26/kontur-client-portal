import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Test browser-side logic with minimal stand-ins for DOM elements. Not a real browser.
class Element {
  value=''; textContent=''; hidden=false; dataset={}; children=[]; events={};
  replaceChildren(...items){this.children=items;this.textContent='';}
  append(...items){this.children.push(...items);}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(){} focus(){} reset(){this.value='';}
}
const elements=new Map();
const document={getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id)},createElement(){return new Element()}};
const sandbox=vm.createContext({document,fetch:()=>new Promise(()=>{}),AbortController,setTimeout:()=>0,clearTimeout(){},console});
const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
vm.runInContext(source,sandbox);
const exec=s=>vm.runInContext(s,sandbox);
const elem=id=>document.getElementById(id);
let passed=0;
function test(name,fn){fn();passed++;console.log('PASS '+name)}
exec(`user={role:'client'}; records=[{id:1,title:'Лендинг студии',status:'new',updated_at:0},{id:12,title:'Дизайн презентации',status:'in_progress',updated_at:0},{id:3,title:'Обновление сайта',status:'done',updated_at:0}]; renderList()`);
const ids=()=>Array.from(exec('records.filter(isVisible).map(r=>r.id)'));
const counts=()=>['count-new','count-in-progress','count-done'].map(k=>elem(k).textContent);
const query=q=>{elem('request-search').value=q;elem('request-search').events.input()};
const filter=f=>{elem('filter').value=f;elem('filter').events.change()};
test('all own records and no client summary',()=>{assert.deepEqual(ids(),[1,12,3]);assert.deepEqual(counts(),['0','0','0']);assert.equal(elem('request-stats').hidden,true);assert.equal(elem('request-list').children.length,3)});
test('case-insensitive substring',()=>{query('ЛЕНДИНГ');assert.deepEqual(ids(),[1])});
test('trim spaces',()=>{query('  презентации  ');assert.deepEqual(ids(),[12])});
test('request number with #',()=>{query('#12');assert.deepEqual(ids(),[12])});
test('request number exact',()=>{query('1');assert.deepEqual(ids(),[1])});
test('status filter combines with search',()=>{query('лендинг');filter('done');assert.deepEqual(ids(),[])});
test('operator totals independent of filters; client summary hidden',()=>{exec("enter({role:'operator',label:'Оператор'});renderList()");assert.equal(elem('request-stats').hidden,false);assert.deepEqual(counts(),['1','1','1']);exec("enter({role:'client',label:'Клиент'});renderList()");assert.deepEqual(counts(),['0','0','0']);assert.equal(elem('request-stats').hidden,true)});
test('unrelated selected detail closes and draft remains',()=>{filter('');query('');exec("selected=1;current=records[0];drafts.set(1,'Черновик');$('detail').hidden=false");query('сайт');assert.equal(exec('selected'),null);assert.equal(elem('detail').hidden,true);assert.equal(exec('drafts.get(1)'),'Черновик')});
test('empty result hint',()=>{query('неизвестно');assert.equal(elem('request-list').children.length,0);assert.match(elem('list-state').textContent,/Не найдено/)});
test('reset search restores list',()=>{query('');assert.deepEqual(ids(),[1,12,3])});
test('status change refreshes operator counters',()=>{exec("enter({role:'operator',label:'Оператор'});records[0].status='in_progress';reconcileList()");assert.deepEqual(counts(),['0','2','1'])});
test('logout clears filter, query, counts, records and drafts',()=>{query('студии');filter('new');exec('loggedOut()');assert.equal(elem('request-search').value,'');assert.equal(elem('filter').value,'');assert.deepEqual(counts(),['0','0','0']);assert.equal(elem('request-stats').hidden,true);assert.equal(exec('records.length'),0);assert.equal(exec('drafts.size'),0);assert.equal(elem('request-list').children.length,0)});
test('next client gets own fresh records without counters',()=>{exec("enter({role:'client',label:'Клиент Б'});records=[{id:2,title:'Другая заявка',status:'new',updated_at:0}];renderList()");assert.deepEqual(counts(),['0','0','0']);assert.equal(elem('request-stats').hidden,true);assert.deepEqual(ids(),[2])});
// Dedicated /operator page uses another script; test both entry points.
elements.clear();
const operatorSandbox=vm.createContext({document,fetch:()=>new Promise(()=>{}),AbortController,setTimeout:()=>0,clearTimeout(){},console});
vm.runInContext(readFileSync(new URL('../web/operator.js',import.meta.url),'utf8'),operatorSandbox);
const op=s=>vm.runInContext(s,operatorSandbox);
test('operator page shows overall summary to operator',()=>{op("enter({role:'operator',label:'Оператор'});records=[{id:1,title:'A',status:'new',updated_at:0},{id:2,title:'B',status:'new',updated_at:0},{id:3,title:'C',status:'done',updated_at:0}];renderList()");assert.equal(elem('request-stats').hidden,false);assert.deepEqual(counts(),['2','0','1'])});
test('operator page updates status totals and ignores filter',()=>{op("records[0].status='in_progress';$('filter').value='done';renderList()");assert.deepEqual(counts(),['1','1','1']);assert.equal(elem('request-list').children.length,1)});
test('operator page logout and client entry hide and reset all counters',()=>{op("loggedOut();enter({role:'client',label:'Клиент Б'});records=[{id:2,title:'B',status:'new',updated_at:0}];renderList()");assert.equal(elem('request-stats').hidden,true);assert.deepEqual(counts(),['0','0','0'])});
console.log(`OK — ${passed} checks with DOM stand-ins`);
