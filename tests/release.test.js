import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {VERSION,VERSION_LABEL} from '../version.js';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('release identity agrees across package, changelog and the visible version line',()=>{
  assert.equal(JSON.parse(read('package.json')).version,VERSION);
  assert.match(read('CHANGELOG.md'),new RegExp('^## '+VERSION.replaceAll('.','\\.')+' ','m'));
  assert.equal(VERSION_LABEL,'Sunpatch v1.0');
  assert.ok(read('scripts/build.py').includes('"version.js"'),'version.js is published');
});
test('QA artifacts are never published to the site',()=>{
  const build=read('scripts/build.py');
  for(const f of ['answer-key','qa_export','maths_oracle','artifacts','node_modules','axe'])assert.ok(!build.includes(f),f);
});
