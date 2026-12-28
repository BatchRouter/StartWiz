import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../src/catalog.js', import.meta.url), 'utf8');

test('task search, exact tool names, clearing and navigation to hidden results', () => {
  const listeners = {};
  const on = (event, listener) => { listeners[event] = listener; };
  const field = { value: '', focus() { this.focused = true; }, addEventListener: on };
  const clear = { hidden: true, addEventListener: on };
  const status = {};
  const cards = ['ShellWiz desktop', 'KeyWiz ShellWiz hotkeys', 'SearchWiz find a file by name']
    .map((search) => ({ dataset: { search } }));
  const group = { querySelector: () => !cards[2].hidden };
  const view = { location: {}, addEventListener: on };
  const main = { addEventListener: (_, listener) => { listeners.link = listener; } };
  const heading = {
    closest: () => cards[1].hidden && cards[1],
    scrollIntoView() { this.scrolled = true; },
  };
  const document = {
    defaultView: view,
    querySelector: () => ({}),
    querySelectorAll: (selector) => selector === '.catalog-group' ? [group] : cards,
    getElementById: (id) => ({
      'tool-query': field,
      'catalog-clear': clear,
      'catalog-status': status,
      main,
      find: { closest: () => group.hidden && group },
      'product-key': heading,
    })[id],
  };
  runInNewContext(script, { document, navigator: {} });

  function search(value) {
    field.value = value;
    listeners.input();
    return cards.map((card) => card.hidden);
  }

  assert.deepEqual(search('SHELL wiz'), [false, true, true]);
  assert.equal(status.textContent, '1 tool found.');
  assert.equal(clear.hidden, false);
  listeners.click();
  assert.ok(field.focused && clear.hidden);
  assert.equal(status.textContent, '');

  assert.deepEqual(search('find a file by name'), [true, true, false]);
  listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(field.value, '');
  assert.ok(cards.every((card) => !card.hidden));

  search('find');
  listeners.link({ target: { closest: () => ({ hash: '#find', closest: () => true }) } });
  assert.equal(field.value, '');
  assert.ok(cards.every((card) => !card.hidden));

  search('unmatched');
  assert.match(status.textContent, /No tools found/);
  assert.equal(group.hidden, true);
  listeners.link({ target: { closest: () => ({ hash: '#find' }) } });
  assert.equal(group.hidden, false);
  assert.equal(field.value, '');

  search('SearchWiz');
  view.location.hash = '#product-key';
  listeners.hashchange();
  assert.ok(heading.scrolled && !cards[1].hidden);
});
