'use strict';

const fs = require('node:fs');
const {parseArgs} = require('node:util');
const {checkWorking, report} = require('./lib');

function add() {
  const options = {};
  for (const key of ['id','name','developer','tagline','description','category','github-user','icon']) {
    options[key] = {type: 'string'};
  }
  for (const [key, value] of Object.entries({age:'All', color:'#0a84ff', version:'1.0'})) {
    options[key] = {type:'string', default:value};
  }
  const {values, positionals} = parseArgs({options, allowPositionals:true});
  const {icon, 'github-user': github_user, ...fields} = values;
  if (positionals.length !== 1 || !fields.id || fields.id.length > 80 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+){2,}$/.test(fields.id)) {
    throw Error('Expected one HTML file and a reverse-domain --id');
  }
  if (!fs.existsSync('community')) fs.mkdirSync('community');
  if (!fs.lstatSync('community').isDirectory()) throw Error('Expected community directory');
  const dir = 'community/' + fields.id;
  fs.mkdirSync(dir);
  let keep = false;
  try {
    fs.writeFileSync(dir + '/app.json5', JSON.stringify({...fields, github_user}, null, 2) + '\n', {flag:'wx'});
    fs.copyFileSync(positionals[0], dir + '/app.html', fs.constants.COPYFILE_EXCL);
    if (icon !== undefined) fs.copyFileSync(icon, dir + '/icon.png', fs.constants.COPYFILE_EXCL);
    const results = checkWorking([fields.id]);
    keep = !results[0].errors.length;
    report(results);
  } finally {
    if (!keep) fs.rmSync(dir, {recursive:true, force:true});
  }
}

try {
  add();
} catch (e) {
  report([], [e.message]);
}
