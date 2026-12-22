import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenOnlyVideoIds } from '../src/lib/productVideos.mjs';
import { stripHiddenVideos } from '../src/lib/rehypeHiddenVideos.mjs';

const raw = { A: { video_id: 'HIDDEN00001' }, B: { video_id: 'SHARED00002' }, C: { video_id: 'SHARED00002' }, D: { video_id: 'SHOWN000003' } };
const overrides = { A: { hide: true }, B: { hide: true } };

test('hiddenOnlyVideoIds: ids hidden for every product that uses them (a video still shown for another product stays)', () => {
  assert.deepEqual([...hiddenOnlyVideoIds(raw, overrides)], ['HIDDEN00001']);
  assert.equal(hiddenOnlyVideoIds(raw, {}).size, 0);
});

const ids = new Set(['HIDDEN00001']);
const el = (tagName, properties = {}, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });

test('hidden embed (element iframe) is removed, other iframes stay', () => {
  const tree = { type: 'root', children: [el('p', {}, [el('iframe', { src: 'https://www.youtube.com/embed/HIDDEN00001' })]), el('iframe', { src: 'https://www.youtube-nocookie.com/embed/SHOWN000003' })] };
  stripHiddenVideos(tree, ids);
  assert.equal(tree.children.length, 2);
  assert.equal(tree.children[0].children.length, 0);
  assert.equal(tree.children[1].properties.src.includes('SHOWN000003'), true);
});
test('hidden embed inside a raw html node is removed', () => {
  const tree = { type: 'root', children: [{ type: 'raw', value: 'x<iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/HIDDEN00001" title="t"></iframe>y<iframe src="https://www.youtube.com/embed/SHOWN000003"></iframe>' }] };
  stripHiddenVideos(tree, ids);
  assert.equal(tree.children[0].value, 'xy<iframe src="https://www.youtube.com/embed/SHOWN000003"></iframe>');
});
test('links to a hidden video become plain text', () => {
  const tree = { type: 'root', children: [el('p', {}, [el('a', { href: 'https://www.youtube.com/watch?v=HIDDEN00001&t=3' }, [text('watch the demo')]), text(' and '), el('a', { href: 'https://youtu.be/HIDDEN00001' }, [text('again')]), el('a', { href: 'https://youtu.be/SHOWN000003' }, [text('keep')])])] };
  stripHiddenVideos(tree, ids);
  const kids = tree.children[0].children;
  assert.deepEqual(kids.map(k => k.type === 'text' ? k.value : k.tagName), ['watch the demo', ' and ', 'again', 'a']);
});

test('caption paragraph and "demo video titled" sentence of a removed embed go too; other captions stay', () => {
  const tree = { type: 'root', children: [
    el('p', {}, [text('Intro. A demo video titled "UAD\'s Swiss Army Knife" walks through these controls. Activation runs through iLok.')]),
    el('iframe', { src: 'https://www.youtube.com/embed/HIDDEN00001', title: "UAD's Swiss Army Knife" }),
    el('p', {}, [el('em', {}, [text("UAD's Swiss Army Knife")])]),
    el('p', {}, [el('em', {}, [text('Other caption')])]),
  ] };
  stripHiddenVideos(tree, ids);
  assert.equal(tree.children[0].children[0].value, 'Intro. Activation runs through iLok.');
  assert.deepEqual(tree.children.slice(1).map(textOf), ['Other caption']);
});
function textOf(n) { return n.type === 'text' ? n.value : (n.children ?? []).map(textOf).join(''); }

test('caption right after a stripped raw embed and the heading right before it go; neighbours stay', () => {
  const tree = { type: 'root', children: [
    el('h2', {}, [text('Hear it before you buy')]),
    { type: 'raw', value: '<iframe src="https://www.youtube.com/embed/HIDDEN00001" title="Sound demo"></iframe>' },
    el('p', {}, [el('em', {}, [text('Top 5 New Features')])]),
    el('h2', {}, [text('FAQ')]),
    el('p', {}, [el('em', {}, [text('keep me')])]),
  ] };
  stripHiddenVideos(tree, ids);
  assert.deepEqual(tree.children.filter((c) => c.type !== 'raw').map(textOf), ['FAQ', 'keep me']);
});

test('element iframe (after rehype-raw): caption below and heading above go, marker is not left in the tree', () => {
  const tree = { type: 'root', children: [
    el('h2', {}, [text('Hear it before you buy')]),
    el('iframe', { src: 'https://www.youtube.com/embed/HIDDEN00001', title: 'Sound demo' }),
    el('p', {}, [el('em', {}, [text('Top 5 New Features')])]),
    el('p', {}, [text('body')]),
  ] };
  stripHiddenVideos(tree, ids);
  assert.deepEqual(tree.children.map(textOf), ['body']);
});
