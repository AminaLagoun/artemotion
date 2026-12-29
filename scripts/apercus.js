// Fabrique les vignettes des images, et les aperçus des PDF (première page) et des liens (image proposée par le site,
// miniatures d'un dossier Drive).
//   pixi run -e apercus apercus            seulement ce qui manque
//   pixi run -e apercus apercus --tout     tout refaire
//   pixi run -e apercus apercus --images   seulement les vignettes des images : aucun site n'est contacté
// Les pages sont lues sans connexion : seul ce qui est public peut avoir un aperçu.
// Ce fichier utilise :
// - crypto : donne un nom unique à chaque image ;
// - dns et net : contrôlent l'adresse des sites avant de les lire ;
// - fs et path : écrivent les images ;
// - execFile et promisify : lancent deux programmes : pdftoppm (transforme une page de PDF en image)
//   et vipsthumbnail (réduit une image) ;
// - db, Apercu et extensionImage : les médias, la liste des aperçus, et le contrôle des images.
const crypto = require('crypto');
const dns = require('dns');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { db, DOSSIER_APERCUS, DOSSIER_MEDIAS } = require('../config/database');
const { INDEX, index, cleLien, estPdf } = require('../models/Apercu');
const { extensionImage } = require('../middleware/fichiers');

// Un Mo en octets, et nombre d'images montrées pour un dossier Drive.
const MO = 1024 * 1024;
const IMAGES_PAR_DOSSIER = 4;
// Ces pages répondent, mais avec une image et un titre passe-partout.
const SANS_INTERET = /^(www\.)?(notion\.so|reddit\.com|canva\.com)$|\.notion\.site$/;
const TITRE_VIDE = /^(instagram|notion|facebook|- youtube|reddit)?$/i;

// Un lien ajouté par un membre ne doit jamais faire lire une machine du réseau interne.
const interdites = new net.BlockList();
for (const [ip, masque] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) interdites.addSubnet(ip, masque);
// Vrai si l'adresse est celle d'un site public.
const ipPublique = ({ address, family }) => (family === 4 ? !interdites.check(address) : /^[23]/.test(address));

// Trouve l'adresse réelle d'un site, et refuse celles du réseau interne.
function chercherIp(hote, options, suite) {
  dns.lookup(hote, { ...options, all: true }, (err, ips) => {
    if (err) return suite(err);
    if (!ips.length || !ips.every(ipPublique)) return suite(new Error('adresse interne refusée'));
    return options.all ? suite(null, ips) : suite(null, ips[0].address, ips[0].family);
  });
}

/** Lit une adresse web : suit cinq redirections au plus, s'arrête à `max` octets ou au bout de 15 secondes. */
function lire(adresse, max, sauts = 5) {
  return new Promise((ok, ko) => {
    const u = new URL(adresse);
    if (!/^https?:$/.test(u.protocol) || net.isIP(u.hostname.replace(/[[\]]/g, ''))) throw new Error('adresse refusée');
    const req = require(u.protocol.slice(0, -1)).get(u, {
      lookup: chercherIp,
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; apercu-liens/1.0)', 'accept-language': 'fr,en;q=0.5', 'accept-encoding': 'identity' },
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && sauts) {
        res.resume();
        return ok(new Promise((suite) => { suite(lire(new URL(res.headers.location, u).href, max, sauts - 1)); }));
      }
      if (res.statusCode !== 200) { res.resume(); return ko(new Error(`réponse ${res.statusCode}`)); }
      const morceaux = [];
      let taille = 0;
      res.on('data', (m) => {
        taille += m.length;
        if (taille > max) req.destroy(new Error('trop lourd'));
        else morceaux.push(m);
      });
      res.on('end', () => ok({ contenu: Buffer.concat(morceaux), adresse: u.href }));
      return res.on('error', ko);
    });
    req.on('error', ko);
  });
}

// Remplace les codes HTML (&eacute;) par la vraie lettre (é).
const ENTITES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à' };
const decoder = (t) => t.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (tout, hexa, nombre, nom) => {
  if (nom) return ENTITES[nom] || tout;
  const code = hexa ? parseInt(hexa, 16) : Number(nombre);
  return code <= 0x10ffff ? String.fromCodePoint(code) : '';
}).replace(/\s+/g, ' ').trim();

/** Balise <meta> d'une page, par exemple og:image. */
function meta(html, nom) {
  const [balise] = new RegExp(`<meta[^>]+(?:property|name)=["']?${nom}["'\\s][^>]*>`, 'i').exec(html) || [''];
  const [, , valeur] = /content=(["'])([\s\S]*?)\1/i.exec(balise) || [];
  return decoder(valeur || '');
}

// Télécharge une image, vérifie que c'en est une, et la range dans data/apercus/.
async function garderImage(adresse) {
  const { contenu } = await lire(adresse, 2 * MO);
  const ext = extensionImage(contenu);
  if (!ext) throw new Error('image illisible');
  const nom = `lien-${crypto.createHash('sha256').update(contenu).digest('hex').slice(0, 20)}${ext}`;
  fs.writeFileSync(path.join(DOSSIER_APERCUS, nom), contenu);
  return nom;
}

// Aperçu d'un dossier Google Drive : ses premières miniatures.
async function apercuDossier(id) {
  const { contenu } = await lire(`https://drive.google.com/embeddedfolderview?id=${id}#grid`, 8 * MO);
  const html = contenu.toString('utf8');
  const nombre = html.split('class="flip-entry"').length - 1;
  const miniatures = [...html.matchAll(/class="flip-entry-thumb"><img src="(https:\/\/lh3\.googleusercontent\.com\/[^"]+)=s\d+"/g)];
  const images = [];
  for (const [, url] of miniatures) {
    if (images.length === IMAGES_PAR_DOSSIER) break;
    try { images.push(await garderImage(`${decoder(url)}=s360`)); } catch { /* on essaie la suivante */ }
  }
  if (!images.length) throw new Error('aucune miniature');
  const [, titre] = /<title>([^<]*)<\/title>/.exec(html) || [];
  return { titre: decoder(titre || ''), source: `Google Drive, ${nombre} élément${nombre > 1 ? 's' : ''}`, images };
}

/** Fichier Google Drive partagé : sa miniature, et son nom lu dans le titre de la page. */
async function apercuFichierDrive(id, url) {
  const image = await garderImage(`https://drive.google.com/thumbnail?id=${id}&sz=w640`);
  const { contenu } = await lire(url, 6 * MO);
  return { titre: meta(contenu.toString('utf8'), 'og:title'), source: 'Google Drive', images: [image] };
}

// Aperçu d'une page web : l'image et le titre que le site propose lui-même.
async function apercuPage(url) {
  const [, fichier] = /^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/.exec(url) || [];
  if (fichier) return apercuFichierDrive(fichier, url);
  const hote = new URL(url).hostname;
  if (SANS_INTERET.test(hote)) throw new Error('pas d’aperçu utile');
  const page = await lire(url, 6 * MO);
  const html = page.contenu.toString('utf8');
  const titre = meta(html, 'og:title') || decoder((/<title[^>]*>([^<]*)/i.exec(html) || [])[1] || '');
  const image = meta(html, 'og:image');
  if (!image || TITRE_VIDE.test(titre)) throw new Error('pas d’aperçu proposé');
  return { titre: titre.slice(0, 140), source: hote.replace(/^www\./, ''), images: [await garderImage(new URL(image, page.adresse).href)] };
}

// Aperçu d'un PDF : sa première page, en image.
async function apercuPdf(fichier) {
  const nom = `pdf-${path.basename(fichier, path.extname(fichier))}`;
  await promisify(execFile)('pdftoppm', ['-f', '1', '-l', '1', '-singlefile', '-scale-to', '640', '-jpeg', '-jpegopt', 'quality=78',
    path.join(DOSSIER_MEDIAS, path.basename(fichier)), path.join(DOSSIER_APERCUS, nom)], { timeout: 40000 });
  if (!fs.existsSync(path.join(DOSSIER_APERCUS, `${nom}.jpg`))) throw new Error('page illisible');
  return `${nom}.jpg`;
}

// Vignette d'une image : 360 pixels au plus grand côté, en WebP, sans date ni lieu de prise de vue.
async function vignette(fichier) {
  const nom = `image-${path.basename(fichier, path.extname(fichier))}.webp`;
  await promisify(execFile)('vipsthumbnail', [path.join(DOSSIER_MEDIAS, path.basename(fichier)), '-s', '360x360',
    '-o', `${path.join(DOSSIER_APERCUS, nom)}[Q=72,strip]`], { timeout: 40000 });
  return nom;
}

/** Traite les tâches par petits groupes. Un échec est noté (null), pour ne pas être retenté à chaque fois. */
async function traiter(nom, cles, ensemble, groupe, faire) {
  const file = cles.filter((c) => !(c in ensemble));
  const total = file.length;
  const echecs = {};
  await Promise.all(Array.from({ length: groupe }, async () => {
    while (file.length) {
      const cle = file.shift();
      try { ensemble[cle] = await faire(cle); } catch (err) {
        ensemble[cle] = null;
        const raison = String(err.message).split('\n')[0].slice(0, 60);
        echecs[raison] = (echecs[raison] || 0) + 1;
      }
    }
  }));
  console.log(`${nom} : ${total} traités, ${cles.filter((c) => ensemble[c]).length} aperçus sur ${cles.length}`, echecs);
}

// Déroulement : liste les images, les PDF et les liens, traite ceux qui manquent, puis enregistre la liste.
// Écrire d'abord dans un fichier .tmp évite une liste abîmée si le programme s'arrête au milieu.
async function principal() {
  const resultat = process.argv.includes('--tout') ? { pdf: {}, liens: {}, images: {} } : { images: {}, ...structuredClone(index()) };
  const medias = db.prepare("SELECT type, url, fichier FROM medias WHERE type IN ('image', 'document', 'lien')").all();
  const pdfs = [...new Set(medias.filter(estPdf).map((m) => m.fichier))];
  const liens = [...new Set(medias.filter((m) => m.type === 'lien' && !m.fichier).map((m) => cleLien(m.url)))];
  const images = [...new Set(medias.filter((m) => m.type === 'image' && m.fichier).map((m) => m.fichier))];
  await traiter('Images', images, resultat.images, 4, vignette);
  if (!process.argv.includes('--images')) await Promise.all([
    traiter('PDF', pdfs, resultat.pdf, 4, apercuPdf),
    traiter('Liens', liens, resultat.liens, 6, (cle) => (cle.startsWith('drive:') ? apercuDossier(cle.slice(6)) : apercuPage(cle))),
  ]);
  fs.writeFileSync(`${INDEX}.tmp`, JSON.stringify(resultat, null, 1));
  fs.renameSync(`${INDEX}.tmp`, INDEX);
}

principal().catch((err) => { console.error(err); process.exitCode = 1; });
