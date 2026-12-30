// Tests automatiques : « npm test » joue le rôle de plusieurs visiteurs et vérifie que le site répond comme prévu.
// Tout se passe dans un dossier temporaire, effacé à la fin : vos données ne sont jamais touchées.
//
// Ce fichier utilise :
// - assert : compare le résultat obtenu avec celui attendu ;
// - fs, os, path : créent le dossier temporaire ;
// - supertest (request) : envoie de fausses demandes au site ;
// - mocha fournit describe (un groupe de tests), it (un test), before et after (avant et après tous les tests).

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');

// À régler avant de charger le site, pour qu'il n'ouvre pas la vraie base.
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'artemotion-'));
process.env.DATA_DIR = dossier;
const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { db } = require('../config/database');

// Une image minuscule, puis de petits outils : nombre d'images enregistrées, données de la carte,
// dernier élément d'un type, thème d'après son nom.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const images = () => fs.readdirSync(path.join(dossier, 'uploads')).length;
const carte = async (agent) => (await agent.get('/api/carte').expect(200)).body;
const dernier = (d, type) => d.noeuds.filter((n) => n.type === type).pop();
const theme = (d, nom) => d.noeuds.find((n) => n.type === 'theme' && n.titre === nom);

// Crée un compte et renvoie un « agent » : un faux navigateur qui reste connecté.
async function membre(pseudo) {
  const agent = request.agent(app);
  await agent.post('/inscription').type('form').send({ pseudo, motDePasse: 'motdepasse1' }).expect(302);
  return agent;
}

describe('Artemotion', () => {
  // Quatre personnes : deux membres, un administrateur, et un visiteur sans compte.
  let alice; let bob; let admin;
  const visiteur = request(app);

  before(async () => {
    alice = await membre('alice');
    bob = await membre('bob');
    User.create({ pseudo: 'chef', motDePasse: 'motdepasse1', role: 'admin' });
    admin = request.agent(app);
    await admin.post('/connexion').type('form').send({ pseudo: 'chef', motDePasse: 'motdepasse1' }).expect(302);
  });
  after(() => { db.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

  it('affiche les sept thèmes et toutes les pages', async () => {
    const d = await carte(visiteur);
    assert.deepStrictEqual(d.noeuds.filter((n) => n.type === 'theme').map((n) => n.titre),
      ['amour', 'joie', 'corps', 'pieds', 'mains', 'western', 'policier']);
    for (const url of ['/', '/oeuvres', '/posts', '/oeuvres/1', '/oeuvres/1/panneau', '/themes/1/panneau', '/connexion', '/inscription']) {
      await visiteur.get(url).expect(200);
    }
    for (const url of ['/oeuvres/create', '/posts/create', '/comments', '/comments/create']) await alice.get(url).expect(200);
    await visiteur.get('/rien').expect(404);
    await visiteur.get('/oeuvres/999').expect(404);
  });

  it('refuse les visiteurs, les mauvais mots de passe et les autres sites', async () => {
    await visiteur.post('/posts').expect(302).expect('Location', '/connexion');
    await visiteur.post('/api/positions').send({}).expect(401);
    await visiteur.post('/connexion').type('form').send({ pseudo: 'alice', motDePasse: 'non' }).expect(422);
    await alice.post('/deconnexion').set('Origin', 'https://ailleurs.example').expect(403);
  });

  it('gère une œuvre et la relie à ses thèmes', async () => {
    const amour = theme(await carte(alice), 'amour');
    const id = amour.cle.split('-')[1];
    const fiche = { auteur: 'Stendhal', titre: 'De l’amour', edition: 'Mongie', date: '1822', support: 'Livre', themes: id };
    await alice.post('/oeuvres').type('form').send({ ...fiche, themes: [] }).expect(422);
    await alice.post('/oeuvres').type('form').send(fiche).expect(302);
    const o = dernier({ noeuds: (await carte(alice)).noeuds.filter((n) => n.titre === 'De l’amour') }, 'oeuvre');
    assert.deepStrictEqual(o.themes, [amour.cle]);
    const url = `/oeuvres/${o.cle.split('-')[1]}`;
    await bob.post(`${url}/update`).type('form').send(fiche).expect(403);
    await alice.get(`${url}/update`).expect(200);
    await alice.post(`${url}/update`).type('form').send({ ...fiche, date: '1853' }).expect(302);
    await visiteur.get(url).expect(/1853/);
    await bob.post(`${url}/delete`).expect(403);
    await alice.post(`${url}/delete`).expect(302);
    await visiteur.get(url).expect(404);
  });

  it('gère les posts texte, lien et image', async () => {
    await alice.post('/posts').field({ titre: 'T', type: 'lien', url: 'javascript:alert(1)' }).expect(422);
    await alice.post('/posts').field({ titre: 'T', type: 'image' }).attach('image', Buffer.from('<svg onload=alert(1)>'), 'x.png').expect(422);
    await alice.post('/posts').field({ titre: 'T', type: 'image' }).attach('image', Buffer.alloc(6e6), 'x.png').expect(422, /5 Mo/);
    await alice.post('/posts').field({ titre: '<b>Photo</b>', type: 'image', themes: [1, 2] }).attach('image', PNG, 'x.png').expect(302);
    assert.strictEqual(images(), 1);
    const id = dernier(await carte(alice), 'post').cle.split('-')[1];
    await visiteur.get(`/posts/${id}`).expect(200, /&lt;b&gt;Photo/);
    await bob.get(`/posts/${id}/update`).expect(403);
    await alice.get(`/posts/${id}/update`).expect(200);
    await alice.post(`/posts/${id}/update`).field({ titre: 'Lien', type: 'lien', url: 'https://example.org', themes: [2, 3] }).expect(302);
    assert.strictEqual(images(), 0);
    await bob.post(`/posts/${id}/delete`).expect(403);
    await alice.post(`/posts/${id}/delete`).expect(302);
  });

  it('relie un post à deux thèmes au moins, quatre au plus', async () => {
    const envoyer = (themes) => alice.post('/posts').field({ titre: 'Relié', type: 'texte', texte: 'a', themes });
    for (const themes of [[], [1], [1, 1], [1, 9999], [1, 2, 3, 4, 5]]) await envoyer(themes).expect(422, /2 thèmes au moins et 4 au plus/);
    await envoyer([1, 2, 3, 4]).expect(302);
    const post = dernier(await carte(alice), 'post');
    assert.deepStrictEqual(post.themes, ['theme-1', 'theme-2', 'theme-3', 'theme-4']);
    const url = `/posts/${post.cle.split('-')[1]}`;
    await alice.get(`${url}/update`).expect(200).expect((r) => assert.strictEqual(r.text.match(/checked>/g).length, 5)); // 4 thèmes et le type
    await alice.post(`${url}/update`).field({ titre: 'Relié', type: 'texte', texte: 'a', themes: [1] }).expect(422);
    await alice.post(`${url}/update`).field({ titre: 'Relié', type: 'texte', texte: 'a', themes: [2, 4] }).expect(302);
    assert.deepStrictEqual(dernier(await carte(alice), 'post').themes, ['theme-2', 'theme-4']);
    await visiteur.get(url).expect(200, /href="\/themes\/4"/);
    await alice.post(`${url}/delete`).expect(302);
  });

  it('gère, déplace et relie un commentaire', async () => {
    await alice.post('/comments').type('form').send({ texte: '', oeuvre_id: 1 }).expect(422);
    await alice.post('/comments').type('form').send({ texte: 'Superbe', oeuvre_id: 1 }).expect('Location', '/oeuvres/1');
    let d = await carte(alice);
    const c = dernier(d, 'comment');
    const url = `/comments/${c.cle.split('-')[1]}`;
    assert.strictEqual(c.parent, 'oeuvre-1');
    await bob.post(`${url}/update`).type('form').send({ texte: 'non' }).expect(403);
    await bob.post(`${url}/delete`).expect(403);
    await alice.get(`${url}/update`).expect(200);
    await alice.post(`${url}/update`).type('form').send({ texte: 'Sublime' }).expect(302);
    await visiteur.get(`${url}/panneau`).expect(/Sublime/);

    await bob.post('/api/positions').send({ cle: c.cle, x: 5, y: 5 }).expect(403);
    await alice.post('/api/positions').send({ cle: c.cle, x: 'a', y: 5 }).expect(422);
    await alice.post('/api/positions').send({ cle: c.cle, x: 1234, y: -50 }).expect(204);
    assert.strictEqual(dernier(await carte(bob), 'comment').x, 1234);

    // Le sens du tracé n'a pas d'importance ; seul l'auteur du commentaire peut le relier.
    await alice.post('/api/traits').field({ source: 'theme-1', cible: c.cle, type: 'aucun' }).expect(201);
    await alice.post('/api/traits').field({ source: c.cle, cible: 'oeuvre-2', type: 'aucun' }).expect(201);
    await bob.post('/api/traits').field({ source: c.cle, cible: 'theme-2', type: 'aucun' }).expect(403);
    d = await carte(alice);
    assert.strictEqual(d.traits.length, 2);
    await alice.post(`${url}/delete`).expect(302);
    assert.strictEqual((await carte(alice)).traits.length, 0);
  });

  it('relie deux thèmes avec un texte, un lien ou une image', async () => {
    const base = { source: 'theme-1', cible: 'theme-2' };
    await alice.post('/api/traits').field({ ...base, type: 'texte', texte: 'Proches' }).expect(201);
    await alice.post('/api/traits').field({ ...base, type: 'lien', url: 'https://example.org' }).expect(201);
    await alice.post('/api/traits').field({ ...base, type: 'image' }).attach('image', PNG, 'x.png').expect(201);
    await alice.post('/api/traits').field({ ...base, cible: 'theme-1', type: 'aucun' }).expect(422);
    await alice.post('/api/traits').field({ source: 'oeuvre-1', cible: 'oeuvre-2', type: 'aucun' }).expect(422);
    const { traits } = await carte(alice);
    assert.strictEqual(traits.length, 3);
    await bob.delete(`/api/traits/${traits[2].id}`).expect(404);
    await alice.delete(`/api/traits/${traits[2].id}`).expect(204);
    assert.strictEqual(images(), 0);
  });

  it('laisse un membre commenter un thème', async () => {
    const id = Number((await carte(alice)).noeuds.find((n) => n.titre === 'mains').cle.split('-')[1]);
    await visiteur.post('/comments').type('form').send({ texte: 'Non', theme_id: id }).expect('Location', '/connexion');
    await alice.post('/comments').type('form').send({ texte: '', theme_id: id }).expect(422, /name="theme_id"/);
    await alice.post('/comments').type('form').send({ texte: 'Deux', theme_id: id, oeuvre_id: 1 }).expect(400);
    await alice.post('/comments').type('form').send({ texte: 'Rien', theme_id: 999 }).expect(404);
    await alice.post('/comments').type('form').send({ texte: 'Belles <mains>', theme_id: id }).expect('Location', `/themes/${id}`);
    const c = dernier(await carte(alice), 'comment');
    const url = `/comments/${c.cle.split('-')[1]}`;
    assert.strictEqual(c.parent, `theme-${id}`);
    await visiteur.get(`/themes/${id}`).expect(200, /Belles &lt;mains&gt;/);
    await visiteur.get(`/themes/${id}/panneau`).expect(200, /Belles &lt;mains&gt;/);
    await visiteur.get(`${url}/panneau`).expect(200, /À propos de .*mains/);
    await bob.post(`${url}/update`).type('form').send({ texte: 'non' }).expect(403);
    await alice.post(`${url}/update`).type('form').send({ texte: 'Modifié' }).expect(302);
    await visiteur.get(`/themes/${id}`).expect(200, /Modifié/);
    await bob.post(`${url}/delete`).expect(403);
    await alice.post(`${url}/delete`).expect('Location', `/themes/${id}`);

    await admin.post('/admin/themes').type('form').send({ nom: 'bref' }).expect(302);
    const bref = theme(await carte(alice), 'bref').cle.split('-')[1];
    await alice.post('/comments').type('form').send({ texte: 'Adieu', theme_id: bref }).expect(302);
    await admin.post(`/admin/themes/${bref}/delete`).expect(302);
    assert.ok(!(await carte(alice)).noeuds.some((n) => n.texte === 'Adieu'));
  });

  it('laisse l’administrateur supprimer un commentaire, sans pouvoir le modifier', async () => {
    const commenter = async () => {
      await alice.post('/comments').type('form').send({ texte: 'Mot', oeuvre_id: 1 }).expect(302);
      return `/comments/${dernier(await carte(alice), 'comment').cle.split('-')[1]}`;
    };
    let url = await commenter();
    await visiteur.post(`${url}/delete`).expect('Location', '/connexion');
    await bob.post(`${url}/delete`).expect(403);
    await admin.post(`${url}/update`).type('form').send({ texte: 'non' }).expect(403);
    const vue = (await admin.get(`${url}/panneau`).expect(200)).text;
    assert.ok(vue.includes(`${url}/delete`) && !vue.includes(`${url}/update`));
    assert.ok((await admin.get('/oeuvres/1')).text.includes(`${url}/delete`));
    assert.ok(!(await bob.get('/oeuvres/1')).text.includes(`${url}/delete`));
    await admin.post(`${url}/delete`).expect(302);
    await visiteur.get(`${url}/panneau`).expect(404);
    url = await commenter();
    await alice.post(`${url}/delete`).expect(302);
    await visiteur.get(`${url}/panneau`).expect(404);
  });

  it('laisse un membre ajouter image, texte, lien, vidéo et son à un thème', async () => {
    const fichiers = () => fs.readdirSync(path.join(dossier, 'medias')).length;
    const url = '/themes/2/medias';
    const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200)]);
    const envoyer = (agent, champs, fichier, nom = 'f') => {
      const r = agent.post(url).field(champs);
      return fichier ? r.attach('fichier', fichier, nom) : r;
    };
    await visiteur.get(`${url}/create`).expect('Location', '/connexion');
    await visiteur.post(url).expect('Location', '/connexion');
    await alice.get(`${url}/create`).expect(200, /Vidéo/);
    await alice.get('/themes/999/medias/create').expect(404);

    await envoyer(alice, { type: 'document' }).expect(422);
    await envoyer(alice, { type: 'texte' }).expect(422);
    await envoyer(alice, { type: 'lien', url: 'javascript:alert(1)' }).expect(422);
    await envoyer(alice, { type: 'video', url: 'https://example.org/v' }).expect(422, /YouTube/);
    await envoyer(alice, { type: 'image' }).expect(422);
    await envoyer(alice, { type: 'image' }, MP3, 'x.png').expect(422);
    await envoyer(alice, { type: 'image' }, Buffer.concat([PNG, Buffer.alloc(6e6)])).expect(422, /5 Mo/);
    await envoyer(alice, { type: 'son' }, Buffer.from('<script>alert(1)</script>'), 'x.mp3').expect(422);
    await envoyer(alice, { type: 'son' }, Buffer.alloc(21 * 1024 * 1024)).expect(422, /20 Mo/);
    assert.strictEqual(fichiers(), 0);

    await envoyer(alice, { type: 'image', titre: '<b>Main</b>' }, PNG).expect('Location', '/themes/2#image');
    await envoyer(alice, { type: 'son', titre: 'Voix' }, MP3).expect(302);
    await envoyer(alice, { type: 'texte', texte: 'Un poème' }).expect(302);
    await envoyer(alice, { type: 'lien', url: 'https://example.org/a' }).expect(302);
    await envoyer(bob, { type: 'video', url: 'https://youtu.be/txbA58f6YQs' }).expect(302);
    assert.strictEqual(fichiers(), 2);

    const page = (await visiteur.get('/themes/2').expect(200)).text;
    for (const attendu of ['&lt;b&gt;Main', 'Voix', 'Un poème', 'https://example.org/a', 'embed/txbA58f6YQs', 'Ajouté par alice']) {
      assert.ok(page.includes(attendu), attendu);
    }
    assert.ok(!page.includes('/delete'));
    const { db: base } = require('../config/database');
    const id = (type) => base.prepare('SELECT id FROM medias WHERE theme_id = 2 AND type = ?').get(type).id;
    await bob.post(`/medias/${id('image')}/delete`).expect(403);
    await alice.post(`/medias/${id('image')}/delete`).expect(302);
    await admin.post(`/medias/${id('texte')}/delete`).expect(302);
    assert.strictEqual(fichiers(), 1);

    // Un import ne touche pas aux médias des membres ; supprimer un compte efface les siens.
    require('../models/Media').importer(2, [{ notion_id: 'n', type: 'texte', texte: 'Notion', ordre: 0 }]);
    assert.strictEqual(require('../models/Media').compter(2), 4);
    const carole = await membre('carole');
    await envoyer(carole, { type: 'son' }, MP3).expect(302);
    await admin.post(`/admin/users/${User.findByPseudo('carole').id}/delete`).expect(302);
    assert.strictEqual(fichiers(), 1);
    assert.strictEqual(require('../models/Media').compter(2), 4);
  });

  it('laisse l’administrateur supprimer post, thème et compte', async () => {
    await bob.get('/admin').expect(403);
    await bob.post('/admin/themes/1/delete').expect(403);
    await bob.post('/admin/users/1/delete').expect(403);
    await admin.get('/admin').expect(200);

    await bob.post('/posts').field({ titre: 'A', type: 'texte', texte: 'a', themes: [2, 3] }).expect(302);
    await admin.post(`/posts/${dernier(await carte(bob), 'post').cle.split('-')[1]}/delete`).expect(302);
    await bob.post('/posts').field({ titre: 'B', type: 'image', themes: [2, 3] }).attach('image', PNG, 'x.png').expect(302);
    const post = dernier(await carte(bob), 'post').cle;
    await bob.post('/api/traits').field({ source: post, cible: 'theme-3', type: 'image' }).attach('image', PNG, 'x.png').expect(201);

    await admin.post('/admin/themes').type('form').send({ nom: 'Rêve' }).expect(302);
    await admin.post('/admin/themes').type('form').send({ nom: 'rêve' }).expect(422);
    await admin.post('/admin/themes/1/delete').expect(302);
    let d = await carte(admin);
    assert.ok(!theme(d, 'amour') && theme(d, 'rêve'));
    assert.strictEqual(d.traits.length, 1);

    await admin.post(`/admin/users/${User.findByPseudo('chef').id}/delete`).expect(422);
    await admin.post(`/admin/users/${User.findByPseudo('bob').id}/delete`).expect(302);
    d = await carte(admin);
    assert.ok(!d.noeuds.some((n) => n.type === 'post'));
    assert.strictEqual(d.traits.length, 0);
    assert.strictEqual(images(), 0);
    await bob.get('/posts/create').expect('Location', '/connexion');
  });

  it('garde pour lui seul les thèmes déplacés et les traits entre thèmes d’un membre', async () => {
    const Theme = require('../models/Theme');
    const [a, b] = ['perso un', 'perso deux'].map((nom) => Theme.create({ nom, x: 5000, y: 5000 }));
    const cle = `theme-${a}`;
    const place = async (agent) => { const n = (await carte(agent)).noeuds.find((x) => x.cle === cle); return [n.x, n.y]; };
    const deplacer = (agent, x) => agent.post('/api/positions').send({ cle, x, y: 7 });
    const relier = (agent, texte) => agent.post('/api/traits').field({ source: cle, cible: `theme-${b}`, type: 'texte', texte }).expect(201);
    const textes = async (agent) => (await carte(agent)).traits.map((x) => x.texte);
    const carla = await membre('carla');
    const denis = await membre('denis');

    await deplacer(visiteur, 1).expect(401);
    await deplacer(carla, 111).expect(204);
    assert.deepStrictEqual(await place(carla), [111, 7]);
    for (const autre of [denis, admin, visiteur]) assert.deepStrictEqual(await place(autre), [5000, 5000]);
    await deplacer(admin, 222).expect(204);
    for (const autre of [denis, admin, visiteur]) assert.deepStrictEqual(await place(autre), [222, 7]);
    assert.deepStrictEqual(await place(carla), [111, 7]);
    await carla.delete('/api/positions').expect(204);
    assert.deepStrictEqual(await place(carla), [222, 7]);

    await relier(carla, 'kiwi secret');
    await relier(admin, 'kiwi commun');
    assert.ok((await textes(carla)).includes('kiwi secret'));
    for (const autre of [denis, admin, visiteur]) {
      const vus = await textes(autre);
      assert.ok(!vus.includes('kiwi secret') && vus.includes('kiwi commun'));
      assert.ok(!(await autre.get('/recherche?q=kiwi').expect(200)).text.includes('secret'));
    }
    assert.ok((await carla.get('/recherche?q=kiwi')).text.includes('secret'));
    assert.ok(!(await admin.get('/admin/traits')).text.includes('Tracé par carla'));
    const { id } = (await carte(carla)).traits.find((x) => x.texte === 'kiwi secret');
    await denis.delete(`/api/traits/${id}`).expect(404);
    await carla.delete(`/api/traits/${id}`).expect(204);
    [a, b].forEach((x) => Theme.delete(x));
  });

  it('permet à l’administrateur de modifier thèmes et liens, et de supprimer depuis les paramètres', async () => {
    const Theme = require('../models/Theme');
    const Media = require('../models/Media');
    const { decrire } = require('../models/Hierarchie');
    const sections = ['themes', 'oeuvres', 'liens', 'traits', 'commentaires', 'posts', 'utilisateurs'];
    for (const s of sections) {
      await admin.get(`/admin/${s}?filtre=%C3%A9&page=99`).expect(200);
      await alice.get(`/admin/${s}`).expect(403);
    }
    await admin.get('/admin/constructor').expect(404);
    assert.ok((await admin.get('/')).text.includes('class="menu"') && !(await alice.get('/')).text.includes('class="menu"'));

    // Renommer un thème : il garde sa place dans la hiérarchie et l'import le retrouve.
    const id = Theme.create({ nom: 'colere', categorie: 'emotions' });
    const autre = Theme.create({ nom: 'violence' });
    const url = `/admin/themes/${id}/update`;
    const envoyer = (agent, champs) => agent.post(url).type('form').send({ nom: 'Colère', categorie: 'emotions', ...champs });
    await envoyer(alice, {}).expect(403);
    await envoyer(admin, { nom: 'violence' }).expect(422);
    await envoyer(admin, { personnaliser: 1, couleur: 'red;' }).expect(422);
    await admin.get(url).expect(200);
    await envoyer(admin, { personnaliser: 1, couleur: '#123456' }).expect(302);
    const t = decrire().themes.find((x) => x.id === id);
    assert.deepStrictEqual([t.nom, t.nom_origine, t.couleur, t.emotion], ['colère', 'colere', '#123456', true]);
    assert.strictEqual(Theme.retrouver('colere').id, id);
    await admin.post('/admin/themes').type('form').send({ nom: 'colere' }).expect(422);

    // Relation automatique colere – violence : supprimée de la carte, puis rétablie.
    const presente = async () => (await carte(visiteur)).relations.some((x) => [x.a, x.b].sort().join() === [`theme-${id}`, `theme-${autre}`].sort().join());
    assert.ok(await presente());
    await alice.post(`/admin/relations/${autre}/${id}/delete`).expect(403);
    await admin.post(`/admin/relations/${autre}/${id}/delete`).expect(302);
    assert.ok(!(await presente()));
    await admin.post(`/admin/relations/${id}/${autre}/retablir`).expect(302);
    assert.ok(await presente());

    const lien = Media.create({ theme_id: id, user_id: null, type: 'lien', titre: 'a', texte: '', url: 'https://example.org/', fichier: '' });
    await alice.post(`/admin/liens/${lien}/update`).type('form').send({ url: 'https://example.com/' }).expect(403);
    await admin.post(`/admin/liens/${lien}/update`).type('form').send({ url: 'javascript:1' }).expect(422);
    await admin.post(`/admin/liens/${lien}/update`).type('form').send({ titre: 'b', url: 'https://example.com/' }).expect(302);
    assert.strictEqual(Media.find(lien).url, 'https://example.com/');
    const retour = '/admin/liens?filtre=b%C3%A9&page=1';
    await admin.post(`/medias/${lien}/delete`).type('form').send({ retour }).expect('Location', retour);

    await admin.post('/api/traits').field({ source: `theme-${id}`, cible: `theme-${autre}`, type: 'aucun' }).expect(201);
    const trait = (await carte(admin)).traits.pop().id;
    await alice.post(`/admin/traits/${trait}/delete`).expect(403);
    await admin.post(`/admin/traits/${trait}/delete`).type('form').send({ retour: '//pirate.example' }).expect('Location', '/admin/traits');
    assert.ok(!(await carte(admin)).traits.some((x) => x.id === trait));
    [id, autre].forEach((x) => Theme.delete(x));
  });

  it('cherche dans tout le contenu, sans tenir compte des majuscules ni des accents', async () => {
    const { db: base } = require('../config/database');
    const Theme = require('../models/Theme');
    const id = Theme.create({ nom: 'Mélancolie' });
    const ajout = base.prepare('INSERT INTO medias (theme_id, type, titre, texte, url) VALUES (?, ?, ?, ?, ?)');
    ajout.run(id, 'texte', 'Notes', `${'mot '.repeat(80)}Le Cœur brisé <script>`, '');
    ajout.run(id, 'lien', 'Zanzibar', '', 'https://example.org/zanzibar');
    ajout.run(id, 'video', '', '', 'https://youtu.be/txbA58f6YQs');
    ajout.run(id, 'son', 'Chanson-du_soir', '', '');
    const cherche = async (q, reste = '') => (await visiteur.get(`/recherche?q=${encodeURIComponent(q)}${reste}`).expect(200)).text;
    const themes = `/themes/${id}"`;
    for (const q of ['mélancolie', 'MELANCOLIE', 'melancol', 'mélancolies', 'spleen']) assert.ok((await cherche(q)).includes(themes), q);
    assert.ok(!(await cherche('ancolie')).includes(themes), 'pas au milieu d’un mot');
    assert.ok(!(await cherche('mel')).includes(themes), 'mot court : entier seulement');
    const coeur = await cherche('le COEUR brise');
    assert.ok(coeur.includes('<mark>Cœur</mark> <mark>brisé</mark> &lt;script&gt;'));
    assert.ok((await cherche('zanzibar')).includes('href="https://example.org/zanzibar"'));
    assert.ok((await cherche('melancolie', '&type=video')).includes('Vidéos (1)'), 'vidéo sans titre, trouvée par son thème');
    assert.ok((await cherche('chanson')).includes('<mark>Chanson</mark>-du_soir'));
    assert.ok((await cherche('musique soir')).includes('<mark>Chanson</mark>-du_<mark>soir</mark>'), 'synonyme');
    for (const q of ['nostalgique', 'cafard', 'nostalgi', 'nostalgiques']) assert.ok((await cherche(q)).includes(themes), `synonyme : ${q}`);
    for (const q of ['NOSTALGIE', 'Nostalgie', 'nostalgïe', 'nostalgie\u0301', 'VAGUE À L’ÂME', 'vague a l\'ame']) assert.ok((await cherche(q)).includes(themes), `casse et accents : ${q}`);
    // Familles : du général au précis et l'inverse, mais pas d'un mot précis à son voisin.
    const [matou, foret] = [Theme.create({ nom: 'Zaza la chatte' }), Theme.create({ nom: 'Zaza et ses chevaux' })];
    const trouve = async (q, n) => (await cherche(q)).includes(`/themes/${n}"`);
    for (const q of ['zaza chat', 'zaza félin', 'zaza MAMMIFERES', 'zaza animaux']) assert.ok(await trouve(q, matou), q);
    assert.ok(await trouve('zaza cheval', foret) && await trouve('zaza mammifère', foret));
    assert.ok(!(await trouve('zaza lion', matou)) && !(await trouve('zaza chat', foret)));
    [matou, foret].forEach((x) => Theme.delete(x));
    assert.ok(!(await cherche('nosta')).includes('Aucun résultat') && !(await cherche('nost')).includes(themes), 'début trop court');
    assert.ok((await cherche('zanzibar introuvable')).includes('Aucun résultat'), 'tous les mots sont exigés');
    for (const q of ['', '  ', '.*(', '<b>', '%', 'le']) await cherche(q, '&type=lien&page=-3');
    await visiteur.get('/recherche?q=a&q=b&type[]=x').expect(200);
    Theme.delete(id);
  });

  it('joint un lien, un texte, une image et un PDF à une œuvre', async () => {
    const theme1 = require('../models/Theme').all()[0].id;
    const Oeuvre = require('../models/Oeuvre');
    const fichier = (nom) => path.join(dossier, 'medias', nom);
    const PDF = Buffer.from('%PDF-1.4 essai');
    const agent = request.agent(app);
    await agent.post('/inscription').type('form').send({ pseudo: 'joueuse', motDePasse: 'motdepasse1' }).expect(302);
    const envoi = (url, champs) => agent.post(url).field({ titre: 'Jointe', auteur: 'A', date: '2020', support: 'Livre', ...champs });
    await envoi('/oeuvres', {}).attach('pdf', PDF, 'a.pdf').expect(422, /au moins un thème/);
    await envoi('/oeuvres', { themes: theme1, lien: 'javascript:alert(1)' }).expect(422, /adresse complète/);
    await envoi('/oeuvres', { themes: theme1 }).attach('pdf', PNG, 'a.pdf').expect(422, /pas un PDF/);
    await envoi('/oeuvres', { themes: theme1 }).attach('image', PDF, 'a.png').expect(422, /Choisissez une image/);
    await envoi('/oeuvres', { themes: theme1, lien: 'https://example.org/o', texte: 'Un <b>\nDeux' })
      .attach('image', PNG, 'a.png').attach('pdf', PDF, 'a.pdf').expect(302);
    const o = Oeuvre.all().find((x) => x.titre === 'Jointe');
    assert.ok(fs.existsSync(fichier(o.image)) && fs.existsSync(fichier(o.pdf)));
    const page = (await visiteur.get(`/oeuvres/${o.id}`).expect(200)).text;
    for (const s of ['https://example.org/o', 'Un &lt;b&gt;', o.image, o.pdf]) assert.ok(page.includes(s), s);
    // Sans nouveau fichier, l'image reste ; le PDF est retiré sur demande.
    await envoi(`/oeuvres/${o.id}/update`, { themes: theme1, retirer_pdf: 1 }).expect(302);
    const apres = Oeuvre.find(o.id);
    assert.deepStrictEqual([apres.image, apres.pdf, apres.lien], [o.image, '', '']);
    assert.ok(!fs.existsSync(fichier(o.pdf)));
    await agent.post(`/oeuvres/${o.id}/delete`).expect(302);
    assert.ok(!fs.existsSync(fichier(o.image)));
  });

  it('lit les tableaux d’œuvres de Notion et redispose la carte', async () => {
    const { lireOeuvres, memeOeuvre } = require('../scripts/oeuvres-notion');
    const lignes = [['AUTEUR', 'TITRE', 'Edition', 'Année', 'Support'], ['PUCCINI , ', 'Tosca  . ', 'Rome , ', '1900.', 'Opera'],
      [', ', '. ', ', ', '.', ''], ['X', 'https://a.fr', '', '', 'livre'], ['Proust', 'Swann', '', '1.', 'Roman']];
    const blocs = { p: { type: 'page', content: ['t'] }, t: { type: 'table', format: { table_block_column_order: [0, 1, 2, 3, 4] }, content: lignes.map((_, i) => `l${i}`) } };
    lignes.forEach((l, i) => { blocs[`l${i}`] = { type: 'table_row', properties: Object.fromEntries(l.map((c, j) => [j, [[c]]])) }; });
    const { oeuvres, ecartees } = lireOeuvres('p', blocs);
    assert.deepStrictEqual(oeuvres, [
      { titre: 'Tosca', auteur: 'PUCCINI', edition: 'Rome', date: '1900', support: 'Musique' },
      { titre: 'Swann', auteur: 'Proust', edition: '', date: 'date inconnue', support: 'Livre' },
    ]);
    assert.strictEqual(ecartees, 1);
    assert.ok(memeOeuvre({ titre: 'La Flûte  enchantée', auteur: 'MOZART' }, { titre: 'la flute enchantee', auteur: 'MOZARRT' }));
    assert.ok(!memeOeuvre({ titre: 'Mémoire', auteur: 'A' }, { titre: 'Mémoire', auteur: 'B' }));

    require('../models/disposition')();
    const { noeuds } = await carte(visiteur);
    const o = noeuds.filter((n) => n.type === 'oeuvre');
    assert.ok(o.every((a, i) => o.slice(i + 1).every((b) => Math.abs(a.x - b.x) >= 238 || Math.abs(a.y - b.y) >= 128)));
  });

  it('hiérarchise les thèmes et cache les petits derrière un parent', async () => {
    const Theme = require('../models/Theme');
    const { decrire } = require('../models/Hierarchie');
    const { db: base } = require('../config/database');
    assert.ok(decrire().themes.every((t) => t.niveau < 3), 'une petite base ne cache rien');
    const ids = [];
    const creer = (nom, categorie = '') => { const id = Theme.create({ nom, categorie }); ids.push(id); return id; };
    for (let i = 0; i < 32; i++) creer(`banal ${i}`);
    const gros = creer('poesie', 'arts');
    const petit = creer('opera', 'arts');
    const relie = creer('mariage', 'humain');
    const seul = creer('orphelin');
    const ajout = base.prepare("INSERT INTO medias (theme_id, type, texte) VALUES (?, 'texte', 'x')");
    for (let i = 0; i < 80; i++) ajout.run(gros);
    const amour = Theme.findByNom('amour') || { id: creer('amour') };
    const t = new Map(decrire().themes.map((x) => [x.id, x]));
    assert.deepStrictEqual([gros, petit, relie, seul, amour.id].map((id) => t.get(id).niveau), [1, 3, 3, 2, 1]);
    assert.strictEqual(t.get(petit).parent, gros);
    assert.strictEqual(t.get(relie).parent, amour.id);
    const d = await carte(visiteur);
    const cles = [`theme-${amour.id}`, `theme-${relie}`].sort().join();
    assert.ok(d.relations.some((r) => [r.a, r.b].sort().join() === cles));
    assert.strictEqual(d.noeuds.find((n) => n.cle === `theme-${relie}`).dans, `theme-${amour.id}`);
    // Niveau imposé, et parent caché : on remonte jusqu'au premier thème visible.
    const mouvement = creer('mouvement', 'technique art');
    const [action, aventure] = [creer('action', 'genres'), creer('aventure', 'genres')];
    for (const id of [mouvement, action, aventure]) for (let i = 0; i < 30; i++) ajout.run(id);
    const u = new Map(decrire().themes.map((x) => [x.id, x]));
    assert.deepStrictEqual([mouvement, action, aventure].map((id) => u.get(id).niveau), [2, 3, 3]);
    assert.deepStrictEqual([mouvement, action].map((id) => u.get(id).discret), [true, false], 'seuls les thèmes de la liste « discrets »');
    assert.deepStrictEqual([action, aventure].map((id) => u.get(id).parent), [mouvement, mouvement]);
    // Le corps : le visage garde sa place dans le dessin, les autres thèmes restent dehors.
    assert.strictEqual((await carte(visiteur)).silhouette, false);
    const visage = creer('visage', 'corps');
    for (let i = 0; i < 30; i++) ajout.run(visage);
    base.prepare("INSERT INTO medias (theme_id, type, url) VALUES (?, 'lien', 'https://drive.google.com/drive/folders/abc?usp=x')").run(visage);
    await request(app).get(`/themes/${visage}/panneau`).expect(200, /Ouvrir le dossier Google Drive/);
    require('../models/disposition')();
    const dessin = await carte(visiteur);
    assert.strictEqual(dessin.silhouette, true);
    assert.ok(dessin.noeuds.filter((n) => n.type === 'theme' && n.cle !== `theme-${visage}`).every((n) => Math.abs(n.x) > 900 || n.y < -3300 || n.y > 3300));
    const p = decrire().themes;
    assert.strictEqual(p.find((x) => x.id === visage).y, -2650);
    assert.ok(p.every((a, i) => p.slice(i + 1).every((b) => Math.abs(a.x - b.x) >= (a.l + b.l) / 2 - 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 - 2)));
    // Une frise suit l'ordre des époques, et ignore les thèmes qui n'existent pas.
    const [baroque, antique, histoire] = ['16 baroque', 'antique', 'fictions historique'].map((nom) => creer(nom, 'histoire'));
    const { frise } = (await carte(visiteur)).noeuds.find((n) => n.cle === `theme-${histoire}`);
    assert.deepStrictEqual(frise, [
      { periode: 'Antiquité', themes: [`theme-${antique}`] }, { periode: '16e siècle', themes: [`theme-${baroque}`] },
    ]);
    ids.forEach((id) => Theme.delete(id));
  });

  it('importe des blocs Notion et affiche les médias d’un thème', async () => {
    const Media = require('../models/Media');
    const Theme = require('../models/Theme');
    const { convertir } = require('../scripts/import-notion');
    const t = (texte) => ({ title: [[texte]] });
    const blocs = {
      p: { id: 'p', type: 'page', properties: { ...t('essai'), u: [['https://drive.google.com/x']] }, content: ['a', 'b', 'v', 'i', 'l', 'h', 'c', 'm'] },
      a: { type: 'text', properties: t('Un <script>') },
      b: { type: 'text', properties: t('Deux') },
      v: { type: 'video', properties: { source: [['https://youtu.be/txbA58f6YQs?si=x']] } },
      i: { type: 'image', properties: { ...t('Untitled'), source: [['attachment:1:Untitled.png']] } },
      l: { type: 'text', properties: t('https://example.org/') },
      h: { type: 'sub_header', properties: t('Titre') },
      c: { type: 'bulleted_list', properties: t('Point') },
      m: { type: 'embed', properties: { source: [['javascript:alert(1)']] } },
    };
    const { medias } = convertir('p', blocs);
    assert.deepStrictEqual(medias.map((m) => m.type), ['texte', 'video', 'image', 'lien', 'texte', 'lien']);
    assert.strictEqual(medias[0].texte, 'Un <script>\nDeux');
    assert.strictEqual(medias[2].titre, '');

    const id = Theme.create({ nom: 'essai', categorie: 'corps' });
    const dossierMedias = path.join(dossier, 'medias');
    fs.writeFileSync(path.join(dossierMedias, 'i.png'), PNG);
    fs.writeFileSync(path.join(dossierMedias, 'x.html'), '<script>1</script>');
    const lignes = medias.map(({ source, ...m }, ordre) => ({ ...m, ordre, fichier: source ? 'i.png' : '' }));
    Media.importer(id, lignes);
    Media.importer(id, lignes);
    assert.strictEqual(Media.compter(id), 6);
    const { images, nombreImages } = Media.images(id, 12);
    const fiche = await visiteur.get(`/themes/${id}/panneau`).expect(200);
    assert.ok(nombreImages > 0 && images.every((m) => fiche.text.includes(`/themes/${id}#media-${m.id}`)), 'le carrousel mène au thème');

    const page = await visiteur.get(`/themes/${id}`).expect(200, /youtube-nocookie\.com\/embed\/txbA58f6YQs/);
    assert.ok(page.text.includes('Un &lt;script&gt;') && page.text.includes('/medias/i.png'));
    await visiteur.get('/themes').expect(200, /corps/);
    await visiteur.get(`/themes/${id}/panneau`).expect(200, /6 médias/);
    await visiteur.get('/themes/999').expect(404);
    await visiteur.get('/medias/i.png').expect(200).expect('Content-Type', /png/);
    await visiteur.get('/medias/x.html').expect('Content-Disposition', /attachment/);

    await admin.post(`/admin/themes/${id}/delete`).expect(302);
    assert.ok(!fs.existsSync(path.join(dossierMedias, 'i.png')));
    assert.strictEqual(Media.compter(id), 0);
  });

  it('sauvegarde la base et les réglages', async () => {
    const { sauvegarder } = require('../scripts/sauvegarde');
    fs.writeFileSync(path.join(dossier, 'uploads', 'essai.png'), PNG);
    const copie = await sauvegarder();
    fs.rmSync(path.join(dossier, 'uploads', 'essai.png'));
    const fichiers = fs.readdirSync(copie).sort();
    assert.deepStrictEqual(fichiers, ['artemotion.db', 'hierarchie.json', 'synonymes.json', 'uploads']);
    assert.ok(fs.existsSync(path.join(copie, 'uploads', 'essai.png')));

    const base = new Database(path.join(copie, 'artemotion.db'), { readonly: true });
    const compter = (b) => b.prepare('SELECT COUNT(*) n FROM themes').get().n;
    assert.strictEqual(compter(base), compter(db));
    base.close();
  });

  it('propose une aide pas à pas, accessible de toutes les pages', async () => {
    const unTheme = `/themes/${(await carte(visiteur)).noeuds.find((n) => n.type === 'theme').cle.split('-')[1]}`;
    for (const url of ['/', '/themes', unTheme, '/posts', '/inscription']) await visiteur.get(url).expect(200, /href="\/aide"/);
    const { text } = await visiteur.get('/aide').expect(200);
    const ancres = [...text.matchAll(/href="#([\w-]+)"/g)].map((a) => a[1]);
    assert.ok(ancres.length > 8);
    for (const a of ancres) assert.ok(text.includes(`id="${a}"`), `ancre absente : ${a}`);
    await alice.get('/aide').expect(200, /déjà connecté, avec le pseudo alice/);

    // Les boutons cités dans l'aide portent bien ces noms sur le site.
    await alice.get(unTheme).expect(200, /Ajouter un média/).expect(200, /Votre commentaire/);
    await alice.get(`${unTheme}/medias/create`).expect(200, /Type de contenu/).expect(200, /<button>Ajouter<\/button>/);
    await alice.get('/posts').expect(200, /Publier un post/);
    await alice.get('/posts/create').expect(200, /<button>Publier<\/button>/);
    await visiteur.get('/').expect(200, /Tout voir/);
  });

  it('affiche les mentions légales', async () => {
    const page = await visiteur.get('/mentions-legales').expect(200, /Hébergeur : OVH/);
    assert.ok(page.text.includes('Vos droits'));
    await visiteur.get('/').expect(200, /mentions-legales/);
  });

  it('limite les publications d’un membre, pas celles d’un administrateur', async () => {
    const presse = await membre('presse');
    const publier = (agent) => agent.post('/comments').type('form').send({ texte: '' });
    for (let i = 0; i < 60; i++) await publier(presse).expect(422);
    await publier(presse).expect(429, /Réessayez dans une heure/);
    for (let i = 0; i < 61; i++) await publier(admin).expect(422);
  });

  it('affiche un dessin à la fin de certains thèmes seulement', async () => {
    const Theme = require('../models/Theme');
    const { fins } = require('../config/ambiances.json');
    const creer = (nom) => Theme.find(Theme.create({ nom, categorie: '' }));
    const [fete, banal] = ['fete', 'sans dessin'].map(creer);
    for (const page of ['', '/panneau']) {
      await visiteur.get(`/themes/${fete.id}${page}`).expect(200, /class="fin-theme" src="\/img\/fins\/fete\.svg"/);
      assert.ok(!(await visiteur.get(`/themes/${banal.id}${page}`).expect(200)).text.includes('fin-theme'));
    }
    [fete, banal].forEach((t) => Theme.delete(t.id));
    for (const fichier of Object.values(fins)) await visiteur.get(`/img/fins/${fichier}`).expect(200);
  });

  it('donne une ambiance à certains thèmes et à ceux qui leur sont liés', async () => {
    const { ambianceDe } = require('../models/Ambiance');
    const Theme = require('../models/Theme');
    const creer = (nom) => Theme.find(Theme.create({ nom, categorie: '' }));
    const amour = Theme.retrouver('amour') || creer('amour');
    assert.strictEqual(ambianceDe(amour), 'amour');
    await visiteur.get(`/themes/${amour.id}`).expect(200, /<body[^>]* data-ambiance="amour"/);
    await visiteur.get(`/themes/${amour.id}/panneau`).expect(200, /data-nom-ambiance="amour"/);

    const [mariage, reve, banal] = ['mariage', 'reve', 'sans ambiance'].map(creer);
    assert.strictEqual(ambianceDe(mariage), 'amour'); // relié à amour dans config/hierarchie.json
    assert.strictEqual(ambianceDe(reve), 'reve');
    assert.strictEqual(ambianceDe(banal), '');
    [mariage, reve, banal].forEach((t) => Theme.delete(t.id));

    const css = (await visiteur.get('/css/ambiances.css').expect(200)).text;
    const { ambiances } = require('../config/ambiances.json');
    for (const nom of Object.keys(ambiances)) assert.ok(css.includes(`[data-ambiance=${nom}]`), nom);
    for (const [, police] of css.matchAll(/url\((\/vendor[^)]+)\)/g)) await visiteur.get(police).expect(200);
  });

  it('repère les mots tout en majuscules, sans laisser passer de HTML', () => {
    const { capitales } = app.locals;
    assert.strictEqual(capitales('Le RÊVE d’ANDRÉ, à Paris'), 'Le <span class="capitales">RÊVE</span> d’<span class="capitales">ANDRÉ</span>, à Paris');
    assert.strictEqual(capitales('<B>&"'), '&lt;B&gt;&amp;&#34;');
  });

  it('montre un aperçu des PDF et des liens à la fin de la page d’un thème', async () => {
    const Theme = require('../models/Theme');
    const Media = require('../models/Media');
    const { effacerMedias } = require('../middleware/fichiers');
    const id = Theme.create({ nom: 'thème aux aperçus', categorie: '' });
    const media = (m) => Media.create({ theme_id: id, user_id: null, titre: '', texte: '', url: '', fichier: '', ...m });
    media({ type: 'document', titre: 'Mon PDF', fichier: 'abc.pdf' });
    media({ type: 'document', titre: 'Un tableau', fichier: 'abc.xlsx' });
    media({ type: 'image', fichier: 'petite.png' });
    media({ type: 'image', fichier: 'grande.png' });
    // Le même dossier Drive, sous deux adresses.
    media({ type: 'lien', url: 'https://drive.google.com/drive/folders/DOSSIER?usp=sharing' });
    media({ type: 'lien', url: 'https://drive.google.com/drive/u/0/folders/DOSSIER' });
    media({ type: 'lien', url: 'https://exemple.fr/sans-image' });
    await visiteur.get(`/themes/${id}`).expect(200).expect((r) => assert.ok(!r.text.includes('id="apercus"')));

    const apercus = path.join(dossier, 'apercus');
    fs.writeFileSync(path.join(apercus, 'pdf-abc.jpg'), PNG);
    fs.writeFileSync(path.join(apercus, 'index.json'), JSON.stringify({
      pdf: { 'abc.pdf': 'pdf-abc.jpg' },
      images: { 'petite.png': 'image-petite.webp' },
      liens: {
        'drive:DOSSIER': { titre: '<b>Photos</b>', source: 'Google Drive', images: ['a.jpg', 'b.jpg'] },
        'https://exemple.fr/sans-image': null,
      },
    }));
    const { text } = await visiteur.get(`/themes/${id}`).expect(200, /Aperçus \(2\)/);
    assert.ok(text.includes('href="/medias/abc.pdf"') && text.includes('src="/apercus/pdf-abc.jpg"'));
    assert.ok(text.includes('&lt;b&gt;Photos') && !text.includes('<b>Photos'));
    assert.ok(text.indexOf('id="apercus"') > text.indexOf('id="lien"'));
    await visiteur.get('/apercus/pdf-abc.jpg').expect(200);

    // Le carrousel montre la vignette, ou l’image entière tant que la vignette n’existe pas.
    const fiche = (await visiteur.get(`/themes/${id}/panneau`).expect(200)).text;
    assert.ok(fiche.includes('src="/apercus/image-petite.webp"') && fiche.includes('src="/medias/grande.png"'));

    fs.writeFileSync(path.join(apercus, 'image-petite.webp'), PNG);
    effacerMedias(['abc.pdf', 'petite.png']);
    assert.ok(!['pdf-abc.jpg', 'image-petite.webp'].some((f) => fs.existsSync(path.join(apercus, f))));
    Theme.delete(id);
  });

  it('garde un e-mail et un téléphone facultatifs, visibles des seuls administrateurs', async () => {
    const dora = request.agent(app);
    const inscrire = (contact) => dora.post('/inscription').type('form').send({ pseudo: 'dora', motDePasse: 'motdepasse1', ...contact });
    await inscrire({ email: 'pas une adresse' }).expect(422, /e-mail n’est pas valide/);
    await inscrire({ telephone: 'abc' }).expect(422, /téléphone n’est pas valide/);
    await inscrire({ email: 'dora@example.org', telephone: '+33 6 00 00 00 00' }).expect(302);
    await visiteur.get('/compte').expect(302).expect('Location', '/connexion');
    await visiteur.post('/compte').expect(302).expect('Location', '/connexion');
    await dora.get('/compte').expect(200, /dora@example\.org/);

    await dora.post('/comments').type('form').send({ texte: 'Bonjour de dora' });
    for (const [agent, url] of [[visiteur, '/api/carte'], [alice, '/api/carte'], [alice, '/compte'], [visiteur, '/recherche?q=dora']]) {
      const { text } = await agent.get(url).expect(200);
      assert.ok(!text.includes('dora@example.org') && !text.includes('+33 6 00'));
    }
    await alice.get('/admin/utilisateurs').expect(403);
    await admin.get('/admin/utilisateurs?filtre=dora').expect(200, /dora@example\.org · \+33 6 00 00 00 00/);

    const { id } = User.findByPseudo('dora');
    await dora.post('/compte').type('form').send({ email: 'faux', telephone: '' }).expect(422);
    assert.strictEqual(User.contact(id).email, 'dora@example.org');
    await dora.post('/compte').type('form').send({ email: '', telephone: '' }).expect(302);
    assert.deepStrictEqual({ ...User.contact(id) }, { email: '', telephone: '' });
    User.delete(id);
  });

  it('compte les pages ouvertes, sans les administrateurs ni les robots, et ne le montre qu’à eux', async () => {
    const Visite = require('../models/Visite');
    db.prepare('DELETE FROM visites').run();
    const ouvrir = (agent, url, navigateur = 'Mozilla/5.0 (Android)') => agent.get(url).set('User-Agent', navigateur);
    const { id } = db.prepare('SELECT id FROM themes ORDER BY id LIMIT 1').get();
    await ouvrir(visiteur, '/').expect(200);
    await ouvrir(alice, `/themes/${id}`).expect(200);
    await ouvrir(visiteur, `/themes/${id}/panneau`).expect(200);
    await ouvrir(visiteur, '/recherche?q=secret').expect(200);
    const { headers } = await ouvrir(visiteur, '/aide').expect(200);
    await ouvrir(visiteur, '/aide').set('If-None-Match', headers.etag).expect(304);
    // Rien de tout cela ne compte.
    await ouvrir(admin, '/').expect(200);
    await ouvrir(visiteur, '/', 'curl/8').expect(200);
    await ouvrir(visiteur, '/', 'Mozilla/5.0 (compatible; Googlebot/2.1)').expect(200);
    await ouvrir(visiteur, '/themes/999999').expect(404);
    await ouvrir(visiteur, '/compte').expect(302);
    await ouvrir(visiteur, '/css/style.css').expect(200);
    await ouvrir(visiteur, '/api/carte').expect(200);

    const lignes = db.prepare('SELECT page, nombre FROM visites ORDER BY page').all();
    assert.deepStrictEqual(lignes, [{ page: '/', nombre: 1 }, { page: '/aide', nombre: 2 }, { page: '/recherche', nombre: 1 }, { page: `/themes/${id}`, nombre: 2 }]);
    db.prepare("INSERT INTO visites (jour, page, nombre) VALUES ('2020-01-01', '/themes/888888', 5)").run();
    assert.strictEqual(Visite.parJour(30).length, 30);
    assert.strictEqual(Visite.parJour(30)[0].nombre, 6);
    assert.strictEqual(Visite.total().nombre, 11);

    await visiteur.get('/admin/visites').expect(302);
    await alice.get('/admin/visites').expect(403);
    await admin.get('/admin/visites').expect(200, /Thème : /).expect(200, /<strong>11<\/strong> clics/);
    assert.ok(Visite.pages(5000, 20).some((p) => p.nom === 'Thème : supprimé'));
  });

  it('réserve les images décrites aux administrateurs, et garde leurs corrections', async () => {
    const ImageDecrite = require('../models/ImageDecrite');
    const image = {
      source: 'a'.repeat(24), dossier: 'essai', nom: 'DSC1.png', fichier: 'essai.png', sujet: 'Forêt <b>',
      symboles: 'arbres', emotion: 'sérénité', mouvement: '', couleurs: 'vert',
    };
    fs.writeFileSync(path.join(dossier, 'images-decrites', 'essai.png'), PNG);
    ImageDecrite.importer(image);
    const { id } = db.prepare('SELECT id FROM images_decrites').get();
    for (const url of ['/admin/images', '/admin/images/fichiers/essai.png', `/admin/images/${id}/update`]) {
      await visiteur.get(url).expect(302);
      await alice.get(url).expect(403);
      await admin.get(url).expect(200);
    }
    await alice.post(`/admin/images/${id}/update`).type('form').send({ sujet: 'x' }).expect(403);
    await visiteur.get('/images-decrites/essai.png').expect(404);
    await admin.get('/admin/images/fichiers/rien.png').expect(404);
    await admin.get('/admin/images?mots=SERENITE').expect(200, /Forêt &lt;b&gt;/);
    for (const q of ['chêne', 'VEGETAL', 'quiétude', 'dsc1.png']) {
      await admin.get(`/admin/images?mots=${encodeURIComponent(q)}`).expect(200, /1 image</);
    }
    await admin.get('/admin/images?mots=geste').expect(200, /0 image</);
    await admin.get('/admin/images?mots=serenite+rouge').expect(200, /0 image</);

    await admin.post(`/admin/images/${id}/update`).type('form').send({ sujet: '' }).expect(422);
    await admin.post(`/admin/images/${id}/update`).type('form').send({ sujet: 'Bois', couleurs: 'brun' }).expect(302);
    ImageDecrite.importer(image);
    assert.strictEqual(ImageDecrite.titre(ImageDecrite.find(id)), 'Bois · couleurs : brun');
  });
});
