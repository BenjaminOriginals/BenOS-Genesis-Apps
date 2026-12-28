'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const {catalog, start, stop, storeParseListings, checkFolders, handCatalog} = require('./lib');

const source = fs.readFileSync(path.join(__dirname, '..', catalog), 'utf8');
// Also exercise first-time insertion after the workflow has published a block.
const {before, after} = handCatalog(source);
const original = source.includes(start) ? before + after.slice(after.indexOf('\n') + 1) : source;
const apps = storeParseListings(original);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'benos-apps-'));
const env = {...process.env, GITHUB_ACTIONS:'false'};
delete env.GITHUB_TOKEN;
delete env.GITHUB_STEP_SUMMARY;
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE']) delete env[key];
const app = {
  id:'org.example.notes', name:'Pocket Notes', developer:'Example Studio',
  tagline:'Take notes', description:'One\nTwo', category:'Productivity',
  color:'#0a84ff', age:'All', version:'1.9', github_user:'Example-User',
};
const dir = 'community/' + app.id;
const html = '\uFEFF <!--comment-->\n<!DOCTYPE html><title>Notes</title><meta name="viewport" content="width=device-width">';
const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000040000000800806000000','hex');
const write = (file, data) => fs.writeFileSync(file, data);
const read = file => fs.readFileSync(file,'utf8');
const remove = file => fs.rmSync(file,{recursive:true, force:true});
const git = (...args) => execFileSync('git', args, {encoding:'utf8', env}).trim();
let count = 0;

function run(tool, expected, ...args) {
  const {status, stdout, stderr, error} = spawnSync(process.execPath,
    [path.join(__dirname, tool + '.js'), ...args], {encoding:'utf8', env, timeout:10000});
  if (error) throw error;
  assert.equal(status, expected, [tool, ...args, stdout, stderr].join(' '));
  count++;
  return stdout;
}

function repo(name) {
  process.chdir(path.join(root, name));
  git('init','-q');
  git('config','user.name','Submission Test');
  git('config','user.email','test@example.org');
  write(catalog, original);
}

function create(data = app) {
  const folder = 'community/' + data.id;
  fs.mkdirSync(folder,{recursive:true});
  write(folder + '/app.json5', JSON.stringify(data));
  write(folder + '/app.html', html);
}

function validation() {
  create();
  function invalid(changes) {
    write(dir + '/app.json5', JSON.stringify({...app,...changes}));
    assert.ok(checkFolders([app.id], apps)[0].errors.length, JSON.stringify(changes));
    count++;
  }
  for (const key of Object.keys(app)) invalid({[key]:undefined});
  for (const key of ['verified','featured','permissions','price','icon','github','__proto__']) invalid({[key]:true});
  for (const changes of [
    {id:'com.me'}, {name:'A'}, {name:apps[0].name.toUpperCase().split('').join('.')}, {name:'x'.repeat(41)},
    {developer:'x'}, {developer:'x'.repeat(41)}, {developer:'Ben-jamin Originals'},
    {developer:'C.L A U D E'}, {developer:'Ben-OS'}, {developer:'Ben.AI'}, {developer:'Bеn'},
    {tagline:'x'.repeat(81)}, {description:'x'.repeat(2001)}, {category:'Social'},
    {color:'#fff'}, {age:'18+'}, {version:'1..3'}, {version:'1.0-beta'},
    {github_user:'-name'}, {github_user:'foo--bar'}, {github_user:'a'.repeat(40)},
    {name:'New\nline'}, {description:'a\u0000b'}, {tagline:'a\u202eb'},
  ]) invalid(changes);
  for (const id of ['com.benjaminoriginals.test','com.claude.test','UP.foo.bar','only.two','org.me.bad_id']) {
    create({...app,id});
    run('check',1,'community/' + id);
    remove('community/' + id);
  }
  write(dir + '/app.json5', '[]');
  run('check',1,dir);
  write(dir + '/app.json5', 'process.exit(0)');
  run('check',1,dir);
  write(dir + '/app.json5', '/* example */ ' + JSON.stringify(app).replace('"name":','name:').replace(/}$/,',}'));
  assert.ok(checkFolders([app.id], [{...app,id:app.id.toUpperCase(),name:'Other'}])[0].errors.length);
  const file = dir + '/app.html';
  for (const bad of [
    html.slice(html.indexOf('<title>')), html.replace('title','span'), html.replace('viewport','foo'),
    Buffer.concat([Buffer.from(html),Buffer.of(255)]), html + ' '.repeat(1500001),
    ...['<script src="lib.js">','<SCRIPT async SRC = "//evil.test/x">','import "https://x/a"',
      'import {a} from "//x/a"', 'import("http://example.org/a")', 'importScripts("https://x")',
      '<meta http-equiv=refresh>', '<base>', '<link href="https://fonts.googleapis.com.evil.net/a" rel="stylesheet">',
      '<iframe src=https://x>', '<object data="//example.org">','<embed src="http://x">','CoinHive','cryptonight',
    ].map(code => html + code),
  ]) {
    write(file, bad);
    const result = checkFolders([app.id], apps)[0];
    assert.ok(result.errors.length, String(bad).slice(0,200));
    count++;
  }
  write(file, html + '\n<link rel="stylesheet" href="https://fonts.googleapis.com/css">' +
    '\nfetch("https://example.org/x"); XMLHttpRequest WebSocket sendBeacon EventSource RTCPeerConnection eval( new Function ' +
    'atob("' + 'A'.repeat(160) + '") <input type=password> getUserMedia geolocation window.open parent.x top.y postMessage({__benos:true})');
  env.GITHUB_STEP_SUMMARY = path.resolve('summary');
  const log = run('check',0,dir);
  delete env.GITHUB_STEP_SUMMARY;
  assert.equal(read('summary'), log);
  assert.match(log,/line 4 .*fetch/);
  assert.match(log,/example.org/);
  assert.ok(log.split('**Warning**').length >= 18);
  write(file,html);
  // Long runs without closing delimiters must finish in bounded time.
  write(file,html + '<script ' + ' '.repeat(500000) + '>'.repeat(500000));
  run('check',0,dir);
  write(file,html);
  const icon = dir + '/icon.png';
  for (const bad of [Buffer.alloc(40), png.subarray(0,12), Buffer.concat([png,Buffer.alloc(300001)]),
    Buffer.from(png).fill(0,16,20), Buffer.from(png).fill(255,20,24)]) {
    write(icon,bad);
    run('check',1,dir);
  }
  write(icon,png);
  run('check',0,dir);
  fs.mkdirSync(dir + '/sub');
  run('check',1,dir);
  remove(dir + '/sub');
  write(dir + '/other','');
  run('check',1,dir);
  remove(dir + '/other');
  fs.unlinkSync(file);
  run('check',1,dir);
  fs.symlinkSync('app.json5',file);
  run('check',1,dir);
  remove(dir);
  write('input.html','bad');
  const args = ['input.html'];
  for (const key of ['id','name','developer','tagline','description','category','github_user']) {
    args.push('--' + key.replace('_','-'), app[key]);
  }
  run('add',1,...args);
  assert.ok(!fs.existsSync(dir));
  write('input.html',html);
  run('add',0,...args);
  run('add',1,...args);
  assert.equal(read(file),html);
  const other = args.slice();
  other[other.indexOf('--id') + 1] = 'org.example.copy';
  run('add',1,...other);
  assert.ok(!fs.existsSync('community/org.example.copy'));
}

function builder() {
  assert.equal(apps.length,11);
  fs.mkdirSync('community/_template',{recursive:true});
  run('build-catalog',1,'--check');
  assert.equal(read(catalog), original);
  run('build-catalog',0);
  const empty = read(catalog);
  assert.equal(empty,original.replace(/\n\](\s*)$/, '\n' + start + '\n' + stop + '\n]$1'));
  run('build-catalog',0,'--check');
  create();
  const other = {...app, id:'app.example.other', name:'Second App', developer:app.developer};
  create(other);
  write(dir + '/icon.png',png);
  write('curation.json',JSON.stringify({verifiedApps:[app.id], developerOwners:{}}));
  run('build-catalog',1,'--check');
  assert.equal(read(catalog),empty);
  run('build-catalog',0);
  const built = read(catalog);
  const rows = storeParseListings(built);
  assert.deepEqual(rows.slice(0,11),apps);
  assert.deepEqual(rows.slice(11).map(a => a.id),[other.id, app.id]);
  assert.equal(rows[11].verified,false);
  assert.equal(rows[11].icon,null);
  assert.equal(rows[12].verified,true);
  assert.ok(rows[12].icon.endsWith('/main/' + dir + '/icon.png'));
  assert.equal(rows[12].github.path,dir + '/app.html');
  assert.equal(rows[12].price,'Free');
  assert.equal(rows[12].featured,false);
  assert.ok(!built.includes('github_user'));
  run('build-catalog',0);
  assert.equal(read(catalog),built);
  write(dir + '/app.html','broken');
  run('build-catalog',1);
  assert.equal(read(catalog),built);
  remove('community');
  run('build-catalog',0);
  assert.equal(read(catalog),empty);
  write(catalog,"export default [{id:'x',name:'X'} // ]\r\n]; // end ]");
  run('build-catalog',0);
  assert.ok(read(catalog).includes("name:'X'}, // ]\r\n"));
  run('build-catalog',0,'--check');
  const duplicate = "[{id:'A',name:'X'}, {id:'a',name:'Y'}]";
  write(catalog,duplicate);
  run('build-catalog',1);
  assert.equal(read(catalog),duplicate);
}

function commits() {
  function commit() {
    git('add','-A');
    git('commit','-qm','fixture');
    return git('rev-parse','HEAD');
  }
  function pr(base, head, code, author = 'example-USER', authorId = '42') {
    return run('check',code,'--pr','--base',base,'--head',head,'--author',author,'--author-id',authorId);
  }
  const initial = commit();
  create();
  const base = commit();
  write(catalog,'invalid on disk');
  write(dir + '/app.html','invalid on disk');
  pr(initial,base,0);
  pr(initial,base,1,'someone');
  write(catalog,original);
  write(dir + '/app.html',html);
  create({...app,id:'org.example.second'});
  assert.match(pr(base,commit(),1),/Duplicate app name/);
  remove('community/org.example.second');
  write(dir + '/app.html', html + '\nNew');
  pr(base,commit(),1);
  write(dir + '/app.json5',JSON.stringify({...app,version:'1.10'}));
  const update = commit();
  pr(base,update,0);
  pr(base,update,1,'someone');
  write(dir + '/icon.png',png);
  pr(update,commit(),1);
  remove(dir + '/icon.png');
  write(dir + '/app.json5',JSON.stringify({...app,github_user:'someone',version:'2'}));
  pr(base,commit(),1,'someone');
  remove(dir + '/app.html');
  pr(base,commit(),1);
  fs.symlinkSync('../../' + catalog,dir + '/app.html');
  assert.match(pr(base,commit(),1),/symlink/);
  remove(dir + '/app.html');
  write(dir + '/app.html',html);
  git('update-index','--add','--cacheinfo','160000,' + base + ',' + dir + '/icon.png');
  git('commit','-qm','submodule');
  assert.match(pr(base,git('rev-parse','HEAD'),1),/submodule/);
  remove(dir);
  const deleted = commit();
  pr(base,deleted,0);
  pr(base,deleted,1,'someone');
  create({...app, description:'Just metadata'});
  assert.match(pr(base,commit(),1), /higher version/);
  create({...app, github_user:'another', version:'2'});
  assert.match(pr(base,commit(),1), /github/);

  const record = {owner:app.github_user, ownerId:42, version:'2', name:app.name,
    developer:app.developer, removed:false};
  const save = () => write('registry.json',JSON.stringify({[app.id]:record}));
  save();
  create();
  const registered = commit();
  create({...app,version:'2.0.0'});
  pr(registered,commit(),1);
  create({...app,version:'2.1'});
  const edit = commit();
  pr(registered,edit,0,'renamed');
  pr(registered,edit,1,app.github_user,'43');
  remove(dir);
  const removal = commit();
  pr(registered,removal,0,'renamed');
  pr(registered,removal,1,app.github_user,'43');
  record.removed = true;
  save();
  const retired = commit();
  create({...app,version:'2'});
  pr(retired,commit(),1);
  create({...app,version:'3',github_user:'someone'});
  pr(retired,commit(),1,'someone');
  create({...app,version:'3'});
  const restored = commit();
  pr(retired,restored,0,'renamed');
  pr(retired,restored,1,app.github_user,'43');
  remove(dir);
  record.ownerId = null;
  save();
  const offline = commit();
  create({...app,version:'3'});
  const byLogin = commit();
  pr(offline,byLogin,0);
  pr(offline,byLogin,1,'someone');
  remove(dir);
  remove('registry.json');
  const attack = 'outside space 雪\n::error::[click](url)<b>**';
  write(attack,'x');
  const log = pr(deleted,commit(),1);
  assert.doesNotMatch(log,/^::|<b>|\[click\]|::error/m);
  assert.match(log,/Out of scope/);
  remove(attack);
  write('tools.js','x');
  pr(deleted,commit(),1);
  remove('tools.js');
  create({...app,id:'_template'});
  pr(deleted,commit(),1);
  remove('community/_template');
  for (let i=0; i<4; i++) create({...app,id:app.id + i,name:'Notes ' + i});
  assert.match(pr(deleted,commit(),1),/At most 3/);
}

function bounds() {
  assert.match(run('check',1,'community/_template'),/Copy .*community/);
  run('check',1);
  for (const length of [80,81]) {
    const id = 'a.b.' + 'c'.repeat(length-4);
    create({...app,id});
    run('check',length === 80 ? 0 : 1,'community/' + id);
    remove('community/' + id);
  }
  for (const length of [20,21]) {
    create({...app,version:'9'.repeat(length)});
    run('check',length === 20 ? 0 : 1,dir);
  }
  create();
  const listing = JSON.stringify(app);
  const padded = listing + ' '.repeat(10000 - Buffer.byteLength(listing));
  write(dir + '/app.json5',padded);
  run('check',0,dir);
  write(dir + '/app.json5',padded + ' ');
  run('check',1,dir);
  create();
  const file = dir + '/app.html';
  const urls = Array.from({length:100}, (_,i) => 'https://host' + i + '.test/').join('\n');
  write(file,html + '\n' + 'fetch()\n'.repeat(100000) + urls + '<base>'.repeat(50000));
  const log = run('check',1,dir);
  assert.equal(log.match(/\*\*Error\*\*/g).length,20);
  assert.equal(log.match(/External host/g).length,20);
  assert.equal(log.match(/fetch/g).length,1);
  assert.match(log,/line 3, 4, 5, 6, 7 .*fetch.*100000 total/);
  assert.ok(Buffer.byteLength(log) < 50000);
  for (const pattern of ['<title ', '<script a="', '<meta / ', '</title ', 'postMessage(', 'import( ', 'fetch ']) {
    const prefix = pattern === '<title ' ? html.replace('<title>', '') : html;
    write(file,prefix + pattern.repeat(Math.floor((1500000 - Buffer.byteLength(prefix)) / pattern.length)));
    const started = performance.now();
    run('check',pattern === '<title ' ? 1 : 0,dir);
    assert.ok(performance.now() - started < 5000, 'Slow scan for ' + pattern);
  }
}

function names() {
  for (const data of [
    {name:'Ben Osterman',developer:'José'}, {name:'Записки',developer:'Иван'},
    {name:'MySettings',developer:'Ben Osterman'}, {name:'C++'}, {name:'C#'},
    {name:'Claude'}, {name:'BenOSaurus'}, {name:'Mod Store Plus'},
  ]) {
    create({...app,...data});
    run('check',0,dir);
  }
  for (const data of [
    {name:'BenOS Settings'}, {name:'Bén AI'}, {name:'BènID tools'}, {name:'App Store'},
    {name:'Mód Store'}, {name:'Fíles'}, {name:'BenOS'}, {name:'Sèttings'},
    {name:'Benjamín Originals'}, {developer:'Cláude'}, {developer:'BenAI Studio'},
    {name:'Nоtes'}, {name:'Nοtes'}, {developer:'Jοsé'}, {developer:'Рaul'},
    {tagline:' Replace with anything'}, {description:'Replace with a sentence'},
  ]) {
    create({...app,...data});
    run('check',1,dir);
  }
  const second = {...app,id:'org.example.second',name:'C#'};
  create({...app,name:'C++'});
  create(second);
  run('check',0,dir);
  create({...app,name:"S.e_c-o:n'd’!"});
  create({...second,name:'SECOND'});
  assert.match(run('check',1,dir),/Duplicate app name/);
  create({...second,github_user:'Someone',name:'Guest'});
  create(app);
  assert.match(run('check',1,dir),/Developer name/);
  remove('community/' + second.id);
  create({...app,developer:'saturn-64'});
  run('build-catalog',1);
  write('curation.json',JSON.stringify({verifiedApps:[],developerOwners:{'Saturn 64':'EXAMPLE-user'}}));
  run('check',0,dir);
  run('build-catalog',0);
  remove(dir);
  run('build-catalog',0);
  const snapshot = read('registry.json');
  const empty = read(catalog);
  create({...second,name:'Other',developer:'Saturn 64',github_user:'Guest'});
  run('build-catalog',1);
  create({...second,name:app.name,developer:'Guest Studio'});
  run('build-catalog',1);
  assert.equal(read(catalog),empty);
  assert.equal(read('registry.json'),snapshot);
}

function registryBuild() {
  const registry = () => JSON.parse(read('registry.json'));
  create();
  run('build-catalog',0);
  const entry = {owner:app.github_user, ownerId:null, version:app.version, name:app.name,
    developer:app.developer, removed:false};
  assert.deepEqual(registry(),{[app.id]:entry});
  const offline = read('registry.json');
  const built = read(catalog);
  create({...app,github_user:'imposter',version:'2'});
  run('build-catalog',1);
  assert.equal(read('registry.json'),offline);
  assert.equal(read(catalog),built);
  create({...app,version:'2'});
  write('mock.cjs',[
    "const assert = require('node:assert/strict');",
    "global.fetch = async (url, {headers}) => {",
    "  assert.equal(url, 'https://api.github.com/users/" + app.github_user + "');",
    "  assert.equal(headers.Authorization, 'Bearer test-token');",
    "  return {ok: process.env.MOCK_STATUS === '200', status:Number(process.env.MOCK_STATUS),",
    "    json: async () => ({id:42})};",
    "};",
  ].join('\n'));
  env.GITHUB_ACTIONS = 'true';
  env.GITHUB_TOKEN = 'test-token';
  env.NODE_OPTIONS = '--require=./mock.cjs';
  env.MOCK_STATUS = '404';
  run('build-catalog',1);
  assert.equal(read('registry.json'),offline);
  assert.equal(read(catalog),built);
  env.MOCK_STATUS = '200';
  run('build-catalog',0);
  assert.equal(registry()[app.id].ownerId,42);
  env.MOCK_STATUS = '500';
  run('build-catalog',0);
  delete env.NODE_OPTIONS;
  delete env.GITHUB_TOKEN;
  delete env.MOCK_STATUS;
  env.GITHUB_ACTIONS = 'false';
  remove(dir);
  run('build-catalog',0);
  assert.deepEqual(registry()[app.id],{...entry,ownerId:42,version:'2',removed:true});
  create({...app,version:'2'});
  run('build-catalog',1);
  create({...app,version:'3'});
  run('build-catalog',0);
  assert.deepEqual(registry()[app.id],{...entry,ownerId:42,version:'3'});
}

function workflows() {
  const workflow = name => read(path.join(__dirname,'../.github/workflows/' + name + '.yml'));
  const build = workflow('build-catalog'), check = workflow('check-submission');
  for (const source of [check,build]) assert.match(source,/timeout-minutes: 5/);
  assert.match(check,/github.event.pull_request.user.id/);
  assert.match(check,/--author-id "\$AUTHOR_ID"/);
  assert.match(build,/workflow_dispatch:/);
  assert.match(build,/paths:[\s\S]*'registry.json'/);
  assert.match(build,/git commit .* -- StoreApps.json5 registry.json/);
  assert.doesNotMatch(build,/failure\(\)|if:.*always\(\)/);
}

const cwd = process.cwd();
try {
  for (const test of [bounds,workflows,registryBuild,names,validation,builder,commits]) {
    fs.mkdirSync(path.join(root,test.name));
    repo(test.name);
    test();
  }
  console.log(count + ' checks passed in temporary repositories.');
} finally {
  process.chdir(cwd);
  fs.rmSync(root,{recursive:true,force:true});
}
