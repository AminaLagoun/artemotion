// Petites aides des formulaires, chargées sur toutes les pages (views/partials/header.html).
// Les pages signalent ce qu'elles veulent par des attributs « data-… » : data-confirmer, data-types, data-pour, data-min.
// Le serveur vérifie toujours tout de son côté : ces aides servent au confort, pas à la sécurité.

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

// Nombre de thèmes cochés : un minimum, et parfois un maximum.
document.querySelectorAll('[data-min]').forEach((groupe) => {
  const cases = [...groupe.querySelectorAll('[name=themes]')];
  const compte = groupe.querySelector('[data-compte]');
  const min = Number(groupe.dataset.min);
  const max = Number(groupe.dataset.max) || Infinity;
  // Compte les cases cochées, bloque les autres au maximum, et prépare le message si le compte n'est pas bon.
  const verifier = () => {
    const n = cases.filter((c) => c.checked).length;
    cases.forEach((c) => { c.disabled = !c.checked && n >= max; });
    if (compte) compte.textContent = `${n} sur ${max} choisi${n > 1 ? 's' : ''}${n >= max ? '. Décochez-en un pour changer.' : ''}`;
    const premiere = cases.find((c) => !c.disabled);
    cases.forEach((c) => c.setCustomValidity(''));
    if (premiere && n < min) premiere.setCustomValidity(min > 1 ? `Cochez au moins ${min} thèmes.` : 'Cochez au moins un thème.');
    if (premiere && n > max) premiere.setCustomValidity(`Gardez ${max} thèmes au plus.`);
  };
  groupe.addEventListener('change', verifier);
  verifier();
});

// Le menu Paramètres se ferme avec Échap ou un clic ailleurs.
const menu = document.querySelector('.menu');
if (menu) {
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
}
