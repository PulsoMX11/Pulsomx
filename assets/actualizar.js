// PulsoMX · se actualiza solo cuando hay una versión nueva.
// Al regresar a la pestaña o a la app después de 10 min fuera (o cada 30 min si se
// queda abierta) revisa, con una consulta pequeña (HEAD), si cambió la página o sus
// archivos .js/.css. Si cambió, recarga sola, pero nunca a media acción: espera si
// hay un aviso abierto, si la barra de NetCoins está corriendo o si está escribiendo.
(function () {
    'use strict';

    var AUSENCIA = 10 * 60000;
    var CADA = 30 * 60000;
    var QUIETO = 60000;
    var ESCRITURA = 15 * 60000;
    var ENTRE_RECARGAS = 10 * 60000;
    var CLAVE = 'pulso_actualizo_en';

    var firma = null, ocultoDesde = 0, actividad = Date.now(), escritura = 0;
    var revisando = false, pendiente = false, vigia = null, ultimaRevision = Date.now();

    function propios() {
        var lista = [location.origin + location.pathname];
        document.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach(function (el) {
            try {
                var u = new URL(el.getAttribute('src') || el.getAttribute('href'), location.href);
                if (u.origin === location.origin) lista.push(u.origin + u.pathname);
            } catch (e) {}
        });
        return lista.filter(function (u, i) { return lista.indexOf(u) === i; });
    }
    function limpiar(v) { return String(v || '').replace(/^W\//, '').replace(/"/g, '').trim(); }
    function leerUno(u) {
        return fetch(u, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
            if (!r.ok) return '';
            return limpiar(r.headers.get('etag')) || limpiar(r.headers.get('last-modified'));
        });
    }
    function leerFirma() {
        var urls = propios();
        return Promise.all(urls.map(leerUno)).then(function (p) {
            if (p.some(function (x) { return !x; })) return null;
            return { texto: p.join('|'), urls: urls };
        });
    }

    function visible(el) {
        if (!el) return false;
        var cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
    }
    function ocupado() {
        var a = document.activeElement;
        if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return true;
        if (Date.now() - escritura < ESCRITURA) return true;
        var bloqueo = document.getElementById('bloqueo-overlay');
        if (bloqueo && bloqueo.classList.contains('activo')) return true;
        var candado = document.getElementById('pulso-candado');
        if (candado && candado.classList.contains('activo')) return true;
        if (document.querySelector('.tt-caja')) return true;
        if (visible(document.getElementById('premio'))) return true;
        return false;
    }
    function recargoHacePoco() {
        try { return Date.now() - Number(sessionStorage.getItem(CLAVE) || 0) < ENTRE_RECARGAS; } catch (e) { return false; }
    }
    var nueva = null;
    function recargar() {
        if (recargoHacePoco()) { pendiente = false; return; }
        try { sessionStorage.setItem(CLAVE, String(Date.now())); } catch (e) {}
        clearInterval(vigia); vigia = null;
        // Los .js/.css se piden de nuevo antes de recargar, para no quedarse con la copia vieja.
        var archivos = (nueva ? nueva.urls : []).slice(1);
        Promise.all(archivos.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}); }))
            .then(function () { location.reload(); }, function () { location.reload(); });
    }
    function intentar(alVolver) {
        if (!pendiente) return;
        if (alVolver && !document.hidden && !ocupado()) { recargar(); return; }
        if (vigia) return;
        vigia = setInterval(function () {
            if (!pendiente) { clearInterval(vigia); vigia = null; return; }
            if (!document.hidden && !ocupado() && Date.now() - actividad >= QUIETO) recargar();
        }, 15000);
    }
    function revisar(alVolver) {
        if (revisando || pendiente || navigator.onLine === false) return;
        revisando = true;
        ultimaRevision = Date.now();
        leerFirma().then(function (f) {
            if (!f) return;
            if (!firma) { firma = f.texto; return; }
            if (f.texto !== firma) { nueva = f; pendiente = true; intentar(alVolver); }
        }).catch(function () {}).then(function () { revisando = false; });
    }

    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (t) {
        addEventListener(t, function () { actividad = Date.now(); }, { passive: true, capture: true });
    });
    addEventListener('input', function () { escritura = Date.now(); }, true);
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) { ocultoDesde = Date.now(); return; }
        var fuera = ocultoDesde ? Date.now() - ocultoDesde : 0;
        ocultoDesde = 0;
        if (pendiente) { intentar(true); return; }
        if (fuera >= AUSENCIA) revisar(true);
    });
    addEventListener('pageshow', function (e) { if (e.persisted) revisar(true); });
    setInterval(function () { if (!document.hidden && Date.now() - ultimaRevision >= CADA) revisar(false); }, 60000);
    setTimeout(function () { revisar(false); }, 4000);
    window.PulsoActualizar = { revisar: revisar, estado: function () { return { firma: firma, pendiente: pendiente }; } };
})();
