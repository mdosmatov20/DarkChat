'use strict';
const field = document.querySelector('#url');
const error = document.querySelector('#error');
desktop.address().then((value) => { field.value = value; field.select(); });
document.querySelector('#connect').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    if (await desktop.connect(field.value)) return;
    error.textContent = 'HTTPS manzil yoki http://localhost:3000 kiriting. / Use HTTPS or localhost.';
  } catch {
    error.textContent = 'Sozlama saqlanmadi. / The setting could not be saved.';
  }
});
