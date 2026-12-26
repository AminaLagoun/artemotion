// Formulaire d'une œuvre : image réduite avant l'envoi, poids du PDF vérifié tout de suite.
// Il s'exécute dans le navigateur, sur la page de views/oeuvres/_form.html.
(() => {
  // Plus grand côté de l'image réduite, et qualité de la compression (de 0 à 1).
  const COTE_MAX = 1600; // pixels
  const QUALITE = 0.8;
  const form = document.getElementById('form-oeuvre');
  // Champs du formulaire, ligne d'information sous l'image, et poids écrit lisiblement (« 1,2 Mo »).
  const { image, pdf } = form.elements;
  const etat = document.getElementById('etat-image');
  const poids = (o) => (o >= 1e6 ? `${(o / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(o / 1000))} Ko`);
  // Vrai pendant la compression.
  let enCours = false;

  /** Copie réduite, en WebP ou à défaut en JPEG. Elle ne garde ni date ni lieu de prise de vue. */
  async function reduire(fichier) {
    const source = await createImageBitmap(fichier);
    const echelle = Math.min(1, COTE_MAX / Math.max(source.width, source.height));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(source.width * echelle));
    toile.height = Math.max(1, Math.round(source.height * echelle));
    const dessin = toile.getContext('2d');
    dessin.drawImage(source, 0, 0, toile.width, toile.height);
    const exporter = (type) => new Promise((ok) => { toile.toBlob(ok, type, QUALITE); });
    let copie = await exporter('image/webp');
    if (!copie || copie.type !== 'image/webp') {
      dessin.globalCompositeOperation = 'destination-over'; // le JPEG n'a pas de transparence
      dessin.fillStyle = '#ffffff';
      dessin.fillRect(0, 0, toile.width, toile.height);
      copie = await exporter('image/jpeg');
    }
    const nom = fichier.name.replace(/\.[^.]*$/, '');
    return new File([copie], `${nom}.${copie.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: copie.type });
  }

  // Une image est choisie : on la réduit, et on garde la copie si elle est plus légère.
  image.addEventListener('change', async () => {
    const [fichier] = image.files;
    etat.textContent = '';
    image.setCustomValidity('');
    if (!fichier) return;
    if (fichier.type !== 'image/gif') { // un GIF perdrait son animation
      enCours = true;
      etat.textContent = 'Compression de l’image…';
      try {
        const copie = await reduire(fichier);
        if (image.files[0] !== fichier) return; // une autre image a été choisie entre-temps
        if (copie.size < fichier.size) {
          const liste = new DataTransfer();
          liste.items.add(copie);
          image.files = liste.files;
          etat.textContent = `Image compressée : ${poids(fichier.size)} → ${poids(copie.size)}.`;
        } else etat.textContent = `Image déjà légère : ${poids(fichier.size)}.`;
      } catch {
        etat.textContent = 'Cette image n’a pas pu être compressée. Elle sera envoyée telle quelle.';
      } finally {
        enCours = false;
      }
    }
    if (image.files[0].size > 5 * 1024 * 1024) image.setCustomValidity('L’image dépasse 5 Mo. Choisissez un fichier plus léger.');
  });

  // Un PDF est choisi : on prévient tout de suite s'il est trop lourd.
  pdf.addEventListener('change', () => {
    const lourd = pdf.files[0] && pdf.files[0].size > 20 * 1024 * 1024;
    pdf.setCustomValidity(lourd ? 'Le PDF dépasse 20 Mo. Choisissez un fichier plus léger.' : '');
    pdf.reportValidity();
  });

  // Empêche l'envoi tant que la compression n'est pas finie.
  form.addEventListener('submit', (e) => {
    if (!enCours) return;
    e.preventDefault();
    etat.textContent = 'La compression se termine. Validez de nouveau dans un instant.';
  });
})();
