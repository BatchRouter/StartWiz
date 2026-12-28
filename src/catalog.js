{
  const search = document.querySelector('.catalog-search');
  const query = document.getElementById('tool-query');
  const status = document.getElementById('catalog-status');
  const clear = document.getElementById('catalog-clear');
  const stopWords = new Set([
    'a', 'an', 'and', 'are', 'by', 'can', 'do', 'for', 'how', 'i', 'in', 'is', 'my', 'of', 'on', 's', 'the', 'to', 'using', 'what', 'with',
  ]);
  const words = (value) => value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const catalog = Array.from(document.querySelectorAll('.product[data-search]'), (card) => ({
    card,
    terms: words(card.dataset.search),
  }));
  const groups = document.querySelectorAll('.catalog-group');
  const match = (word, term) => word === term
    || (term.length > 2 && (word.startsWith(term) || term === `${word}s`));

  function filter() {
    const input = words(query.value);
    const terms = input.filter((term) => !stopWords.has(term));
    // The product name leads data-search. Prefer it over mentions in related tools.
    const name = input.join('');
    const namedTool = catalog.find((entry) => entry.terms[0] === name);
    let count = 0;
    for (const entry of catalog) {
      entry.card.hidden = namedTool ? entry !== namedTool
        : !terms.every((term) => entry.terms.some((word) => match(word, term)));
      if (!entry.card.hidden) count += 1;
    }
    for (const group of groups) group.hidden = !group.querySelector('.product:not([hidden])');
    if (clear) clear.hidden = query.value.length === 0;
    status.textContent = terms.length === 0 ? ''
      : count === 0 ? 'No tools found. Try a tool name or another task.'
        : `${count} ${count === 1 ? 'tool' : 'tools'} found.`;
  }

  function reset() {
    query.value = '';
    filter();
  }

  clear?.addEventListener('click', () => {
    reset();
    query.focus();
  });
  query.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && query.value) {
      event.preventDefault();
      reset();
    }
  });
  query.addEventListener('input', filter);
  filter();
  search.hidden = false;

  // Reveal the destination before the browser follows a local link.
  function reveal(hash) {
    const target = document.getElementById(hash.slice(1));
    if (target?.closest('[hidden]')) {
      reset();
      return target;
    }
  }

  const picker = document.getElementById('category-picker');
  if (picker) {
    picker.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && picker.open) {
        picker.open = false;
        picker.querySelector('summary').focus();
      }
    });
    const closeOutside = (event) => {
      if (picker.open && !picker.contains(event.target)) picker.open = false;
    };
    document.addEventListener('click', closeOutside);
    // On small screens the list pushes controls down. Let the click finish
    // before collapsing it so the control stays under the pointer.
    document.addEventListener('focusin', (event) => {
      if (picker.open && getComputedStyle(picker.querySelector('nav')).position === 'absolute') closeOutside(event);
    });
  }

  document.getElementById('main').addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    // A task shortcut always opens the full group, even if one of its tools already matched.
    if (anchor.closest?.('.tool-picker')) {
      if (query.value) reset();
      if (picker) picker.open = false;
    } else reveal(anchor.hash);
  });
  const view = document.defaultView;
  view?.addEventListener('hashchange', () => {
    reveal(view.location.hash)?.scrollIntoView();
  });

  if (navigator.clipboard?.writeText) {
    for (const button of document.querySelectorAll('button[data-copy-command], button[data-wiz-install-copy]')) {
      const terminal = button.closest('.terminal-command');
      const command = terminal?.querySelector('code') ?? button.previousElementSibling;
      const feedback = terminal?.querySelector('.copy-feedback') ?? button.nextElementSibling;
      button.hidden = false;
      button.addEventListener('click', async () => {
        feedback.textContent = '';
        try {
          await navigator.clipboard.writeText(command.textContent);
        } catch {
          feedback.textContent = 'Could not copy. Select the command to copy it manually.';
          return;
        }
        feedback.textContent = 'Copied.';
        if (button.hasAttribute('data-wiz-install-copy')) {
          button.dispatchEvent(new Event('wiz:install-copy', { bubbles: true }));
        }
      });
    }
  }
}
