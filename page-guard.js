/* Imova — page-guard.js : filet de sécurité (script classique, sans module). Si une page reste vide ou plante au chargement,
   un message clair avec un bouton « Recharger » s'affiche au lieu d'une page blanche. */
(function () {
  var lastErr = '';
  function note(m) { lastErr = String(m || '').slice(0, 180); }
  window.addEventListener('error', function (e) { note(e && (e.message || (e.error && e.error.message))); });
  window.addEventListener('unhandledrejection', function (e) { note(e && e.reason && (e.reason.message || e.reason)); });
  function show() {
    var main = document.getElementById('main');
    if (!main) return;
    var stuck = !main.firstElementChild || (main.querySelector('.skeleton') && main.children.length <= 3 && !main.querySelector('.bx, .card:not(.skeleton)'));
    if (!stuck) return;
    main.innerHTML = '<div style="padding:28px 18px;text-align:center;display:grid;gap:12px;justify-items:center"><div style="font-size:2rem">⚠️</div><b style="font-size:1.05rem">Cette page n\'a pas pu s\'afficher</b><p style="margin:0;color:#6b7690;font-size:.9rem">Vérifiez votre connexion puis rechargez la page. Si le problème continue, déposez à nouveau tous les fichiers du site (y compris sw.js).</p>' + (lastErr ? '<small style="color:#6b7690;word-break:break-word">Détail : ' + lastErr.replace(/</g, '&lt;') + '</small>' : '') + '<button class="btn btn-primary" onclick="location.reload()">Recharger</button><a class="btn btn-ghost" href="index.html">Retour à l\'accueil</a></div>';
  }
  setTimeout(show, 9000);
})();
