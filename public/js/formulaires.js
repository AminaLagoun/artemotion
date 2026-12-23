// Confirmation des suppressions, y compris dans le panneau chargé après coup.
document.addEventListener('submit', (e) => {
  const question = e.target.dataset.confirmer;
  if (question && !window.confirm(question)) e.preventDefault();
});

// N'affiche que les champs utiles au type de contenu choisi.
function afficherChamps(form) {
  const choisi = form.querySelector('[name=type]:checked');
  form.querySelectorAll('[data-pour]').forEach((el) => {
    el.hidden = !choisi || !el.dataset.pour.split(' ').includes(choisi.value);
  });
}

document.querySelectorAll('[data-types]').forEach((groupe) => {
  const form = groupe.closest('form');
  groupe.addEventListener('change', () => afficherChamps(form));
  form.addEventListener('reset', () => setTimeout(() => afficherChamps(form)));
  afficherChamps(form);
});

// Le menu Paramètres se ferme avec Échap ou un clic ailleurs.
const menu = document.querySelector('.menu');
if (menu) {
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
}
