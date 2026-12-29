// Écarte les noms de la carte qui se chevauchent.
// Rien n'est dessiné ni enregistré ici : ce fichier calcule des places, et carte.js y fait glisser les noms.
// Il n'utilise aucun autre fichier, et prête une fonction à carte.js : ecarterNoms.
(() => {
  const TOURS = 80; // écarter deux noms peut en gêner un troisième : on recommence, avec une limite
  const TOLERANCE = 0.5;

  // Déplacement qui sépare `b` de `a` par le chemin le plus court, ou null s'ils ne se touchent pas.
  function separation(a, b) {
    const tropX = (a.l + b.l) / 2 - Math.abs(b.x - a.x);
    const tropY = (a.h + b.h) / 2 - Math.abs(b.y - a.y);
    if (tropX <= TOLERANCE || tropY <= TOLERANCE) return null;
    return tropX < tropY ? { x: b.x < a.x ? -tropX : tropX, y: 0 } : { x: 0, y: b.y < a.y ? -tropY : tropY };
  }

  // Sépare deux boîtes : chacune fait la moitié du chemin, ou l'une fait tout si l'autre est fixe.
  function separer(a, b) {
    if (a.fixe && b.fixe) return false;
    const d = separation(a, b);
    if (!d) return false;
    let part = 0.5;
    if (a.fixe) part = 1;
    if (b.fixe) part = 0;
    b.x += d.x * part;
    b.y += d.y * part;
    a.x -= d.x * (1 - part);
    a.y -= d.y * (1 - part);
    return true;
  }

  /** Écarte des boîtes { x, y, l, h, fixe } (x et y : le centre) jusqu'à ce qu'aucune n'en touche une autre. */
  window.ecarterNoms = (boites) => {
    for (let tour = 0, bouge = true; bouge && tour < TOURS; tour++) {
      bouge = false;
      boites.forEach((a, i) => {
        for (const b of boites.slice(i + 1)) bouge = separer(a, b) || bouge;
      });
    }
  };
})();
