(() => {
  const viewer = document.querySelector('#viewer');
  if (!viewer?.showModal) return;

  const links = Array.from(document.querySelectorAll('.shots a'));
  const picture = viewer.querySelector('img');
  const counter = viewer.querySelector('[aria-live]');
  let current = 0;

  function show(index) {
    current = (index + links.length) % links.length;
    const image = links[current].querySelector('img');
    picture.src = image.src;
    picture.alt = image.alt;
    counter.textContent = (current + 1) + ' / ' + links.length;
    if (!viewer.open) viewer.showModal();
    picture.parentElement.scrollTop = 0;
  }

  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(index);
    });
  });
  viewer.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => show(current + Number(button.dataset.step)));
  });
  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
})();
