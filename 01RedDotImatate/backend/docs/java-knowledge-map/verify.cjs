// Optional DOM interaction check: npm install jsdom@26, then node verify.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const dom = new JSDOM(html, { url: 'https://offline.example/', runScripts: 'outside-only' });
dom.window.eval(js);
const d = dom.window.document;
const click = q => { const el = d.querySelector(q); assert.ok(el, `missing ${q}`); el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); return el; };
const value = (q, v) => { const el = d.querySelector(q); assert.ok(el); el.value = v; el.dispatchEvent(new dom.window.Event('change', { bubbles: true })); };
const has = (q, text) => assert.ok(d.querySelector(q).textContent.includes(text), `${q} must contain ${text}`);

console.log('## 节点点击');
assert.equal(d.querySelectorAll('.graph-node').length, 18);
assert.equal(d.querySelectorAll('.graph-edge.active').length, 12);
assert.equal(d.querySelectorAll('.graph-edge[d*="NaN"]').length, 0);
click('.graph-node[aria-label="查看MySQL / InnoDB"]');
has('#nodeDetail', '唯一索引');
console.log('PASS: 18 nodes; selected node changes details; edges have valid coordinates');

console.log('## 链路切换');
click('#flowPicker [data-flow="feed"]');
assert.equal(d.querySelector('#flowPicker .active').dataset.flow, 'feed');
has('#map', '读快照');
click('#chainList [data-chain="like"]');
has('#chainContent', '点赞：乐观更新、幂等与事务');
click('#chainContent [data-step="1"]');
has('#stepDetail', 'insertIgnore');
console.log('PASS: flow filter, chain selection and step details');

console.log('## 正常演示');
has('#demoStepTitle', '提交搜索');
click('#demoNext'); click('#demoNext');
has('#demoAfter', '3895');
has('#demoOutput', 'nextCursor');
click('#demoNext');
has('#demoAfter', '3888');
value('#demoKeyword', '不存在');
click('#demoReset'); click('#demoNext'); click('#demoNext');
has('#demoOutput', '"list": []');
console.log('PASS: first page, next page and editable empty-result input');

console.log('## 游标异常演示');
value('#demoSelect', 'cursor');
click('#demoNext');
has('#demoOutput', '分页游标不合法');
click('#demoNext');
has('#demoAfter', '3895');
click('#demoNext');
has('#demoAfter', '"cursor": null');
value('#demoCursor', dom.window.btoa('note|latest|2026-11-30 10:20:00|3892'));
click('#demoReset'); click('#demoNext'); click('#demoNext');
has('#demoAfter', '3888');
console.log('PASS: invalid cursor, retained list, restart and editable valid cursor');

console.log('## 点赞失败与成功演示');
value('#demoSelect', 'like');
click('#demoNext'); click('#demoNext');
has('#demoAfter', '"liked": false');
has('#demoAfter', '"pending": false');
value('#demoFail', 'success');
click('#demoReset'); click('#demoNext'); click('#demoNext');
has('#demoAfter', '"liked": true');
console.log('PASS: optimistic rollback and success correction');
console.log('All DOM interaction checks passed.');
