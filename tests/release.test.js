import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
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
test('the screenshot checklist is written before the artifact upload',()=>{
  const wf=read('.github/workflows/scene.yml'),browser=wf.slice(wf.indexOf('  browser:'),wf.indexOf('  browser-sound:'));
  assert.ok(browser.indexOf('capture_checklist.py')>0&&browser.indexOf('capture_checklist.py')<browser.indexOf('upload-artifact'),'CHECKLIST.md must be in the screenshot artifact');
});
test('no tracked source file carries git conflict markers',()=>{
  // A marker line in CSS silently drops the rule after it (the 1.0.0 class-note and version-line styles were lost this way).
  const files=execFileSync('git',['ls-files'],{cwd:new URL('..',import.meta.url),encoding:'utf8'}).split('\n').filter(f=>/\.(css|js|mjs|html|py|md|yml|json|txt)$/.test(f));
  assert.ok(files.includes('styles.css'));
  const bad=files.filter(f=>/^(<{7}|={7}|>{7})( |$)/m.test(read(f)));
  assert.deepEqual(bad,[]);
});
test('browser QA jobs are time-limited so a stuck runner cannot hold the deploy',()=>{
  const wf=read('.github/workflows/scene.yml');
  for(const [from,to] of [['  browser:','  browser-sound:'],['  browser-sound:','  deploy:']])
    assert.match(wf.slice(wf.indexOf(from),wf.indexOf(to)),/\n    timeout-minutes: 20\n/,from);
});
test('CI browser install uses only missing packages, from the Actions cache when possible',()=>{
  const wf=read('.github/workflows/scene.yml'),sh=read('scripts/ci_install_browser.sh');
  assert.equal(wf.split('run: bash scripts/ci_install_browser.sh').length-1,2,'both browser jobs use the guarded install');
  assert.equal(wf.split('path: ~/.cache/ci-apt-debs').length-1,2,'both browser jobs restore the package cache');
  assert.ok(wf.indexOf('path: ~/.cache/ci-apt-debs')<wf.indexOf('run: bash scripts/ci_install_browser.sh'),'cache is restored before the install');
  assert.ok(!wf.includes('run: python -m playwright install'),'no unguarded install step');
  assert.match(sh,/timeout --kill-after=20s 4m python -m playwright install chromium/,'browser download is time-limited');
  assert.match(sh,/install-deps --dry-run chromium/,'package list comes from Playwright itself');
  assert.match(sh,/sudo timeout --kill-after=20s 12m sh -c/,'mirror install runs timeout as root, so apt stops with it');
  assert.match(sh,/Acquire::http::Timeout/,'apt gives up on a dead mirror quickly');
  assert.ok(!read('scripts/build.py').includes('ci_install_browser'),'CI script is not published');
});
