'use strict';
const list = document.querySelector('#sources');
desktop.sources().then((sources) => {
  if (!sources.length) {
    list.textContent = 'Ulashish uchun ekran topilmadi. / No screens found.';
    return;
  }
  for (const source of sources) {
    const button = document.createElement('button');
    const image = document.createElement('img');
    image.alt = '';
    image.src = source.image;
    const label = document.createElement('span');
    label.textContent = source.name;
    button.append(image, label);
    button.addEventListener('click', () => desktop.pick(source.id));
    list.append(button);
  }
});
