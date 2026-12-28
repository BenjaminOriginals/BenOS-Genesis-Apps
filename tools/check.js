'use strict';

const {execFileSync} = require('node:child_process');
const {parseArgs} = require('node:util');
const {catalog, handCatalog, policy, higher, limits, decode, storeParseListings, checkFolders, checkWorking, report} = require('./lib');

function git(...args) {
  return execFileSync('git', args, {stdio: ['ignore','pipe','pipe'], maxBuffer: 64 * 1024 * 1024});
}

function records(...args) {
  return decode(git(...args)).split('\0').slice(0, -1);
}

// Descend by object ID. A filename can never become a revision or pathspec.
function tree(oid) {
  const files = new Map();
  for (const record of records('ls-tree', '-z', '-l', oid)) {
    const tab = record.indexOf('\t');
    const [mode, type, hash, size] = record.slice(0, tab).trim().split(/\s+/);
    files.set(record.slice(tab + 1), {
      mode, type, hash, size: Number(size), regular: /^100(644|755)$/.test(mode),
      read: () => git('cat-file', 'blob', hash),
    });
  }
  return files;
}

function children(entry) {
  if (!entry) return new Map();
  if (entry.type !== 'tree') throw Error('Expected directory, found Git mode ' + entry.mode);
  return tree(entry.hash);
}

function metadata(files) {
  const file = files.get('app.json5');
  if (!file?.regular || file.size > limits['app.json5']) throw Error('Missing regular app.json5 in base');
  return storeParseListings(decode(file.read()));
}

function checkPR({base, head, author, 'author-id': authorId}) {
  if (![base, head].every(sha => /^[0-9a-f]{4,64}$/i.test(sha)) || !author || !/^[1-9]\d*$/.test(authorId) || !Number.isSafeInteger(Number(authorId))) {
    throw Error('Expected --base SHA --head SHA --author login --author-id number');
  }
  const errors = [], ids = new Set();
  const diff = records('diff', '--name-status', '--no-renames', '-z', base + '...' + head, '--');
  for (let i = 1; i < diff.length; i += 2) {
    const file = diff[i];
    const [root, id, ...rest] = file.split('/');
    if (errors.length >= 20) break;
    if (root !== 'community' || !id || !rest.length) errors.push('Out of scope ' + file);
    else if (/^[_.]/.test(id)) errors.push('Reserved folder ' + id);
    else ids.add(id);
  }
  if (!ids.size && !errors.length) errors.push('No submission folders changed');
  if (ids.size > 3) errors.push('At most 3 app folders per PR');
  if (errors.length) return report([], errors);

  const root = tree(base);
  const existing = handCatalog(decode(root.get(catalog).read())).apps;
  const rules = policy(root.get('registry.json')?.read(), root.get('curation.json')?.read());
  const old = children(root.get('community'));
  const current = children(tree(head).get('community'));
  for (const [id, entry] of old) {
    if (entry.type === 'tree' && !/^[_.]/.test(id) && !ids.has(id)) existing.push(metadata(children(entry)));
  }
  const submitted = new Map();
  for (const id of ids) {
    if (current.has(id)) submitted.set(id, children(current.get(id)));
  }
  const results = checkFolders([...submitted.keys()], existing, id => submitted.get(id), rules);
  for (const id of ids) {
    const previous = old.has(id) && metadata(children(old.get(id)));
    const record = rules.registry[id];
    const owner = record?.owner ?? previous?.github_user ?? author;
    const owns = record?.ownerId != null ? Number(authorId) === record.ownerId :
      owner.toLowerCase() === author.toLowerCase();
    const result = results.find(item => item.id === id) ?? {id, errors: [], warnings: []};
    if (!owns && result.errors.length < 20) result.errors.push('Only the owner may submit, edit or delete');
    if (!submitted.has(id)) {
      result.id += ' (deleted)';
      results.push(result);
      continue;
    }
    if (result.errors.length) continue;
    const app = result.app;
    if ((previous && app.github_user !== previous.github_user) || (record && app.github_user !== record.owner) ||
        (!previous && !record && app.github_user.toLowerCase() !== author.toLowerCase())) {
      result.errors.push('github_user must match the original owner');
    }
    if ((previous && !higher(app.version, previous.version)) ||
        (record && !higher(app.version, record.version))) {
      result.errors.push('Every change requires a higher version than the base and registry');
    }
  }
  report(results, errors);
}

function main(args) {
  if (args[0] === '--pr') {
    const {values} = parseArgs({args: args.slice(1), options: {
      base: {type:'string'}, head: {type:'string'}, author: {type:'string'}, 'author-id': {type:'string'},
    }});
    return checkPR(values);
  }
  if (!args.length) throw Error('Expected community/<id> [more folders]');
  const ids = args.map(dir => {
    const match = /^community\/([^/]+)\/?$/.exec(dir);
    if (!match || ['.', '..'].includes(match[1])) throw Error('Invalid folder ' + dir);
    if (match[1].startsWith('_')) throw Error('Copy the template to community/<your id>/ first, for example community/org.example.notes/');
    return match[1];
  });
  report(checkWorking(ids));
}

try {
  main(process.argv.slice(2));
} catch (e) {
  report([], [e.message]);
}
