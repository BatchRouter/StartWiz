{
  const search = document.querySelector('.catalog-search');
  const query = document.getElementById('tool-query');
  const status = document.getElementById('catalog-status');
  const stopWords = new Set([
    'a', 'an', 'and', 'are', 'can', 'do', 'for', 'how', 'i', 'in', 'is', 'my', 'of', 'on', 's', 'the', 'to', 'using', 'what', 'with',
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
    const terms = words(query.value).filter((term) => !stopWords.has(term));
    let count = 0;
    for (const entry of catalog) {
      entry.card.hidden = !terms.every((term) => entry.terms.some((word) => match(word, term)));
      if (!entry.card.hidden) count += 1;
    }
    for (const group of groups) group.hidden = !group.querySelector('.product:not([hidden])');
    status.textContent = terms.length === 0 ? ''
      : count === 0 ? 'No tools found. Try a tool name or another task.'
        : `${count} ${count === 1 ? 'tool' : 'tools'} found.`;
  }

  search.hidden = false;
  query.addEventListener('input', filter);
  filter();

  // Keep the task links useful when the current filter hides their target.
  document.getElementById('main').addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href^="#product-"], a[href="#windows-previews"], a[href="#developer-resources"]');
    const target = anchor && document.getElementById(anchor.hash.slice(1));
    if (target?.closest('[hidden]')) {
      query.value = '';
      filter();
    }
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
