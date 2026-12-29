(() => {
  'use strict';
  const swedish = document.documentElement.lang === 'sv';
  const lang = (en, sv) => swedish ? sv : en;
  const format = (n, decimals = 0) => n.toLocaleString(lang('en-US', 'sv-SE'), {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
  const decimal = n => n.toLocaleString(lang('en-US', 'sv-SE'), { maximumFractionDigits: 2 });
  const money = n => swedish ? format(n) + ' kr' : '$' + format(n);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function arrive(el) {
    if (!el || reduce.matches || !el.animate) return;
    el.getAnimations().filter(motion => motion.id === 'example').forEach(motion => motion.cancel());
    const motion = el.animate([
      { opacity: .48, transform: 'translateY(5px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 230, easing: 'cubic-bezier(.15,.7,.25,1)' });
    motion.id = 'example';
  }
  function setup(card) {
    const kind = card.dataset.demo;
    const find = selector => card.querySelector(selector);
    const all = selector => Array.from(card.querySelectorAll(selector));
    const output = find('.xp-output');
    const choices = all('[data-select]');
    const views = all('[data-view]');
    const checks = all('input[type="checkbox"]');
    const search = find('input[type="search"]');
    const step = find('[data-initial]');
    const values = all('[data-value]');
    const result = find('[data-result]');
    let count = step ? Number(step.dataset.initial) : 0;
    let selected = 0;
    const setAmounts = amounts => values.forEach((v, i) => { v.textContent = amounts[i]; });
    function updateNumber() {
      find('.xp-number').textContent = count;
      for (const control of all('[data-factor]')) {
        const next = count + Number(control.dataset.factor) * Number(step.dataset.step);
        control.setAttribute('aria-disabled', String(next < Number(step.dataset.min) || next > Number(step.dataset.max)));
      }
      switch (kind) {
        case 'radvis': {
          const fixed = swedish ? 5536 : 540;
          const bikes = count * (swedish ? 120 : 12);
          setAmounts([money(fixed), money(bikes), money(fixed + bikes)]);
          result.textContent = money((fixed + bikes) / 4);
          break;
        }
        case 'muffins': {
          const factor = count / 12;
          const base = swedish ? [4,1.5,100,2,2] : [2,4,4,6,2];
          const units = swedish ? ['dl','dl','g','dl','tsk'] : [factor === .5 ? 'cup' : 'cups','fl oz','oz','oz','tsp'];
          setAmounts(base.map((amount,i) => decimal(amount * factor) + ' ' + units[i]));
          break;
        }
        case 'london': {
          // Keep the example's other costs fixed. Change the hotel by one night at its illustrated rate.
          const cents = (swedish ? 1040284 : 138551) + (count - 3) * (swedish ? 147919 : 14059);
          setAmounts([format(count * 110) + ' GBP']);
          result.textContent = swedish ? format(cents / 100,2) + ' kr' : '$' + format(cents / 100,2);
          break;
        }
        case 'tender':
          setAmounts([5 * count + ' cl', 3 * count + ' cl', 2 * count + ' cl', count]);
          break;
        case 'bar': {
          const totals = [0,42,55,70,85,105,137,156,176,200,221,243,268];
          const ingredient = document.querySelectorAll('.card ol li strong')[count - 1];
          find('[data-last]').textContent = ingredient.textContent;
          find('[data-added]').textContent = '+' + (totals[count] - totals[count-1]);
          result.textContent = totals[count];
          break;
        }
      }
    }
    const normalized = value => value.trim().toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    function filterBoxes() {
      const term = normalized(search.value);
      let hits = 0;
      for (const row of all('[data-item]')) {
        row.hidden = !normalized(row.textContent).includes(term);
        if (!row.hidden) hits++;
      }
      find('[data-empty]').hidden = hits !== 0;
      choices.forEach(button => button.setAttribute('aria-pressed',String(term === normalized(button.dataset.select))));
    }
    function updateChecks() {
      if (kind === 'folio') {
        const total = checks.reduce((sum, item) => sum + (item.checked ? 0 : Number(item.value)), 0);
        result.textContent = swedish ? format(total) + ' kr' : 'SEK ' + format(total);
      }
      if (kind === 'gifter') {
        const bought = checks.filter(c => c.checked).length;
        find('.xp-tally').textContent = bought + lang(' of 3 gifts bought',' av 3 presenter köpta');
      }
    }
    function choose(key) {
      if (search) {
        search.value = key;
        filterBoxes();
        return;
      }
      for (const btn of choices) btn.setAttribute('aria-pressed', String(btn.dataset.select === key));
      for (const view of views) view.hidden = view.dataset.view !== key;
    }
    function reset() {
      selected = 0;
      checks.forEach(c => { c.checked = false; });
      updateChecks();
      if (step) { count = Number(step.dataset.initial); updateNumber(); }
      if (choices.length) choose(choices[0].dataset.select);
      else if (views.length) choose(views[0].dataset.view);
    }
    card.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.getAttribute('aria-disabled') === 'true') return;
      if (button.hasAttribute('data-factor')) {
        count += Number(button.dataset.factor) * Number(step.dataset.step);
        updateNumber();
      } else if (button.hasAttribute('data-select')) choose(button.dataset.select);
      else if (button.hasAttribute('data-swap')) {
        selected = (selected + 1) % views.length;
        choose(views[selected].dataset.view);
      } else if (button.hasAttribute('data-reset')) reset();
      else return;
      arrive(kind === 'smula' ? views[selected] : output);
    });
    if (search) {
      search.addEventListener('input', filterBoxes);
      search.addEventListener('focus', () => search.select());
    }
    for (const item of checks) item.addEventListener('change', () => {
      updateChecks();
      arrive(kind === 'gifter' ? find('.xp-tally') : output);
    });
    if (step) updateNumber();
    updateChecks();
    window.addEventListener('pageshow', () => { if (search) filterBoxes(); updateChecks(); });
    if (!card.classList.contains('xp-home')) card.hidden = false;
  }
  document.querySelectorAll('[data-demo]').forEach(setup);

  for (const jump of document.querySelectorAll('[data-jump]')) {
    if (document.getElementById('try')) jump.hidden = false;
  }
  const slot = document.querySelector('.preview-slot');
  if (slot) {
    const wide = matchMedia('(min-width: 980px)');
    const buttons = Array.from(document.querySelectorAll('button[data-target]'));
    let active = wide.matches ? buttons.find(b => b.dataset.target === 'radvis') : null;
    const panelFor = button => document.getElementById(button.getAttribute('aria-controls'));
    function show(animate = false) {
      slot.hidden = !wide.matches;
      buttons.forEach(button => {
        const panel = panelFor(button);
        const row = button.closest('.listing');
        const open = button === active;
        const label = open ? (wide.matches ? lang('Showing','Visas') : lang('Close','Stäng')) : lang('Try','Prova');
        button.hidden = false;
        button.textContent = label;
        button.setAttribute('aria-label', label + ' ' + row.querySelector('strong').textContent.trim());
        button.setAttribute('aria-expanded', String(open));
        button.setAttribute('aria-disabled', String(open && wide.matches));
        panel.hidden = !open;
        const holder = wide.matches && open ? slot : row;
        if (panel.parentElement !== holder) holder.append(panel);
      });
      if (animate && active) {
        const panel = panelFor(active);
        arrive(panel);
        if (!wide.matches) {
          const top = active.closest('.row').getBoundingClientRect().top;
          if (panel.getBoundingClientRect().bottom > innerHeight || top < 0) {
            active.closest('.row').scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' });
          }
        }
      }
    }
    for (const button of buttons) button.addEventListener('click',() => {
      if (button === active && wide.matches) return;
      active = active === button ? null : button;
      show(true);
      if (active && wide.matches && button.matches(':focus-visible')) {
        const panel = panelFor(active);
        const first = panel.querySelector('input, button:not([data-reset]):not([aria-disabled="true"])');
        first?.focus({ preventScroll: true });
        if (first && first.getBoundingClientRect().bottom > innerHeight) first.scrollIntoView({block: 'center'});
      }
    });
    slot.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active) { event.preventDefault(); active.focus(); }
    });
    wide.addEventListener('change', () => {
      const focused = document.activeElement;
      const restore = active && panelFor(active).contains(focused);
      const selection = restore && focused.type === 'search'
        ? [focused.selectionStart, focused.selectionEnd] : null;
      if (wide.matches && !active) active = buttons[0];
      show();
      if (restore) {
        focused.focus({preventScroll: true});
        if (selection) focused.setSelectionRange(...selection);
        focused.scrollIntoView({block: 'nearest'});
      }
    });
    show();
  }
})();
