// Comptes : inscription, connexion, déconnexion et page « Mon compte ».
// Il utilise le modèle User (comptes et sessions) et, de middleware/auth, le nom et la lecture du cookie de connexion.

const User = require('../models/User');
const { COOKIE, lireCookie } = require('../middleware/auth');

// Garantit d'avoir du texte, même si le champ manque.
const texte = (v) => (typeof v === 'string' ? v : '');

// Ouvre une session et donne son cookie au navigateur, puis revient à la carte.
// httpOnly : aucun script de la page ne peut lire ce cookie. secure : en ligne, il ne circule qu'en HTTPS.
function connecter(req, res, id) {
  res.cookie(COOKIE, User.ouvrirSession(id), {
    httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: User.DUREE_SESSION,
  });
  res.redirect('/');
}

const SANS_CONTACT = { email: '', telephone: '' };

// Affiche une page de views/auth/, en remettant ce qui avait déjà été écrit.
const afficher = (res, vue, { pseudo = '', contact = SANS_CONTACT, erreurs = [], enregistre = false } = {}) =>
  res.status(erreurs.length ? 422 : 200).render(`auth/${vue}`, { pseudo, contact, erreurs, enregistre });

/** E-mail et téléphone, tous deux facultatifs. */
function lireContact(body) {
  const contact = { email: texte(body.email).trim(), telephone: texte(body.telephone).trim() };
  const erreurs = [];
  if (contact.email && (contact.email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email))) {
    erreurs.push('L’adresse e-mail n’est pas valide. Corrigez-la ou laissez la case vide.');
  }
  const chiffres = contact.telephone.replace(/\D/g, '').length;
  if (contact.telephone && (!/^\+?[\d\s().-]{6,29}$/.test(contact.telephone) || chiffres < 6 || chiffres > 15)) {
    erreurs.push('Le numéro de téléphone n’est pas valide. Corrigez-le ou laissez la case vide.');
  }
  return { contact, erreurs };
}

// Actions appelées par routes/index.js.
module.exports = {
  formConnexion: (req, res) => afficher(res, 'connexion'),
  formInscription: (req, res) => afficher(res, 'inscription'),

  // Même message si le pseudo ou le mot de passe est faux : on ne révèle pas quels pseudos existent.
  connexion(req, res) {
    const pseudo = texte(req.body.pseudo).trim();
    const user = User.authentifier(pseudo, texte(req.body.motDePasse));
    if (!user) return afficher(res, 'connexion', { pseudo, erreurs: ['Pseudo ou mot de passe incorrect.'] });
    connecter(req, res, user.id);
  },

  // Vérifie tous les champs, montre toutes les erreurs d'un coup, sinon crée le compte et connecte la personne.
  inscription(req, res) {
    const pseudo = texte(req.body.pseudo).trim();
    const motDePasse = texte(req.body.motDePasse);
    const { contact, erreurs } = lireContact(req.body);
    if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(pseudo)) {
      erreurs.push('Le pseudo doit faire 3 à 24 caractères : lettres, chiffres, tiret ou souligné.');
    } else if (User.findByPseudo(pseudo)) erreurs.push('Ce pseudo est déjà pris.');
    if (motDePasse.length < 8 || motDePasse.length > 200) {
      erreurs.push('Le mot de passe doit faire au moins 8 caractères.');
    }
    if (erreurs.length) return afficher(res, 'inscription', { pseudo, contact, erreurs });
    connecter(req, res, User.create({ pseudo, motDePasse, ...contact }));
  },

  // Page « Mon compte ». ?ok=1 dans l'adresse indique que les informations viennent d'être enregistrées.
  compte: (req, res) => afficher(res, 'compte', { contact: User.contact(req.user.id), enregistre: req.query.ok === '1' }),

  // Enregistre l'e-mail et le téléphone. Une case vidée efface l'information.
  enregistrerCompte(req, res) {
    const { contact, erreurs } = lireContact(req.body);
    if (erreurs.length) return afficher(res, 'compte', { contact, erreurs });
    User.modifierContact(req.user.id, contact);
    res.redirect('/compte?ok=1');
  },

  // Ferme la session dans la base et retire le cookie.
  deconnexion(req, res) {
    const jeton = lireCookie(req);
    if (jeton) User.fermerSession(jeton);
    res.clearCookie(COOKIE);
    res.redirect('/');
  },
};
