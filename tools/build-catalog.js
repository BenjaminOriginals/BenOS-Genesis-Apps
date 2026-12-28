'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const {catalog, decode, handCatalog, workingPolicy, higher, start, stop, directories,
  storeParseListings, checkFolders, escapeText} = require('./lib');

function listing({app, hasIcon}, verified) {
  const {github_user, ...fields} = app;
  const repo = 'BenjaminOriginals/BenOS-Genesis-Apps';
  const dir = 'community/' + app.id;
  return {
    ...fields,
    verified: verified.has(app.id),
    price: 'Free',
    featured: false,
    icon: hasIcon ? 'https://raw.githubusercontent.com/' + repo + '/main/' + dir + '/icon.png' : null,
    github: {repo, path: dir + '/app.html', branch: 'main'},
  };
}

async function lookup(owner) {
  const headers = {'User-Agent': 'BenOS-community-catalog'};
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const response = await fetch('https://api.github.com/users/' + encodeURIComponent(owner), {
    headers, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('GitHub lookup failed for ' + owner + ' (HTTP ' + response.status + ')');
  const {id} = await response.json();
  if (!Number.isSafeInteger(id) || id <= 0) throw Error('Invalid GitHub id for ' + owner);
  return id;
}

async function updateRegistry(registry, results) {
  for (const record of Object.values(registry)) record.removed = true;
  for (const {app} of results) {
    const {id, github_user, version, name, developer} = app;
    const previous = registry[id];
    if (previous && higher(previous.version, version)) throw Error('Version went backwards for ' + id);
    registry[id] = {
      owner: previous?.owner ?? github_user, ownerId: previous?.ownerId ?? null,
      version, name, developer, removed: false,
    };
  }
  if (process.env.GITHUB_ACTIONS === 'true') {
    const ids = new Map();
    for (const record of Object.values(registry)) {
      if (record.ownerId !== null) continue;
      const login = record.owner.toLowerCase();
      if (!ids.has(login)) ids.set(login, await lookup(record.owner));
      record.ownerId = ids.get(login);
    }
  }
  return JSON.stringify(registry, null, 2) + '\n';
}

async function build(check) {
  const source = decode(fs.readFileSync(catalog));
  const {apps, before, after, eol} = handCatalog(source);
  const rules = workingPolicy();
  const results = checkFolders(directories(), apps, undefined, rules);
  const invalid = results.find(result => result.errors.length);
  if (invalid) throw Error(invalid.id + ' — ' + invalid.errors.join(', '));
  const entries = results.map(result => listing(result, rules.verified));
  const block = [start, ...entries.map(entry => '  ' + JSON.stringify(entry) + ','), stop].join(eol);
  const output = before + block + after;
  const parsed = storeParseListings(output);
  assert.deepStrictEqual(parsed, apps.concat(entries), 'Catalog round trip failed');
  const ids = parsed.map(app => app.id.toLowerCase());
  if (new Set(ids).size !== ids.length) throw Error('Duplicate catalog ids');
  const updated = await updateRegistry(rules.registry, results);
  const changes = new Map();
  if (source !== output) changes.set(catalog, output);
  if (!fs.existsSync('registry.json') || fs.readFileSync('registry.json','utf8') !== updated) {
    changes.set('registry.json', updated);
  }
  for (const [file, content] of changes) {
    if (check) {
      console.error(file + ' needs regeneration');
      process.exitCode = 1;
    } else {
      fs.writeFileSync(file, content);
    }
  }
}

build(process.argv.includes('--check')).catch(e => {
  console.error('Catalog build failed — ' + escapeText(e.message));
  process.exitCode = 1;
});
