// PulsoMX · código compartido por todas las páginas.
(function () {
    'use strict';

    var FUNCIONES = 'https://meiwuluwrdjszxeyoqtt.supabase.co/functions/v1/';
    var CLAVE_PASE = 'pulso_pase';
    var CLAVE_SIN_ANUNCIOS = 'pulso_sin_anuncios';
    var DIAS_SIN_ANUNCIOS = 30;

    // ---------- Texto seguro ----------
    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    // Quita etiquetas sin ejecutar nada (DOMParser no carga imágenes ni scripts).
    function soloTexto(html) {
        try { return new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent || ''; }
        catch (e) { return String(html || ''); }
    }
    // Solo enlaces/imágenes http(s).
    function urlSegura(u) {
        try { var x = new URL(String(u || ''), location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; }
        catch (e) { return ''; }
    }
    function idValido(id) { return /^n-[0-9a-f]{12}$/.test(String(id || '')); }
    function fechaBonita(f) {
        var d = new Date(String(f || '') + 'T12:00:00');
        if (isNaN(d)) return esc(f);
        return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    // ---------- Cuentas sin anuncios ----------
    // NetGamer marca (s = 1) el pase de las cuentas que el admin dejó sin candado.
    // La marca se recuerda 30 días en este navegador, para que tampoco vean anuncios
    // si abren PulsoMX directo; cada vez que entran desde NetGamer se renueva, o se
    // borra si la cuenta ya no está en la lista (o si entra otra cuenta).
    function datosDelPase(p) {
        try { return JSON.parse(atob(String(p).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))) || {}; }
        catch (e) { return {}; }
    }
    function recordarSinAnuncios(si) {
        try {
            if (si) localStorage.setItem(CLAVE_SIN_ANUNCIOS, String(Date.now() + DIAS_SIN_ANUNCIOS * 86400000));
            else localStorage.removeItem(CLAVE_SIN_ANUNCIOS);
        } catch (e) {}
    }

    // ---------- Pase de NetGamer ----------
    // NetGamer abre PulsoMX con #pase=... ; se guarda aquí y se quita de la barra
    // de direcciones (así no queda en el historial ni se comparte por error).
    (function tomarPaseDeLaUrl() {
        // #sinpase: NetGamer abre las noticias sin recompensa (falta completar una encuesta).
        if (/(?:^#|&)sinpase(?:&|$)/.test(location.hash)) {
            try { localStorage.removeItem(CLAVE_PASE); } catch (e) {}
            recordarSinAnuncios(false);
            try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
            return;
        }
        var m = location.hash.match(/(?:^#|&)pase=([^&]+)/);
        if (!m) return;
        try {
            var nuevo = decodeURIComponent(m[1]);
            recordarSinAnuncios(datosDelPase(nuevo).s === 1);
            localStorage.setItem(CLAVE_PASE, nuevo);
        } catch (e) {}
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    })();
    function pase() {
        var p = null;
        try { p = localStorage.getItem(CLAVE_PASE); } catch (e) {}
        if (!p) return null;
        try { // Si ya venció, se borra.
            var datos = JSON.parse(atob(p.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
            if (!datos.e || datos.e * 1000 < Date.now()) { localStorage.removeItem(CLAVE_PASE); return null; }
        } catch (e) { return null; }
        return p;
    }
    // Avisa al saldo del encabezado (assets/saldo.js) cuando el servidor manda el saldo.
    function avisarSaldo(d) {
        if (!d || (typeof d.saldo !== 'number' && d.error !== 'pase_invalido')) return;
        try { window.dispatchEvent(new CustomEvent('pulso:saldo', { detail: d })); } catch (e) {}
    }
    function llamarRecompensa(accion, newsId) {
        return fetch(FUNCIONES + 'recompensar-noticia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: accion, pase: pase(), newsId: newsId })
        }).then(function (r) { return r.json(); })
          .then(function (d) { avisarSaldo(d); return d; });
    }

    var sinAnuncios = (function () {
        try { return Number(localStorage.getItem(CLAVE_SIN_ANUNCIOS)) > Date.now(); } catch (e) { return false; }
    })();
    // Se esconden también los espacios vacíos de los anuncios (este archivo carga antes que la página).
    if (sinAnuncios) {
        var estiloSinAnuncios = document.createElement('style');
        estiloSinAnuncios.textContent = '.ad-top,.ad-sidebar,.ad-nativo{display:none!important;}';
        document.head.appendChild(estiloSinAnuncios);
    }

    // ---------- Noticias ----------
    function cargarNoticias() {
        return fetch('data/noticias.json?v=' + Math.floor(Date.now() / 300000))
            .then(function (r) { if (!r.ok) throw new Error('sin noticias'); return r.json(); })
            .then(function (lista) { return (Array.isArray(lista) ? lista : []).filter(function (n) { return n && idValido(n.id) && n.titulo; }); });
    }
    function imagenDe(n) { return urlSegura(n.imagen) || 'https://picsum.photos/seed/pulsomx/800/500'; }
    // Las noticias viejas no traen sección: eran todas de México.
    function seccionDe(n) { return n.seccion === 'mundo' ? 'mundo' : 'mexico'; }
    function etiquetaDe(n) {
        var r = String(n.region || '').trim();
        if (r) return r;
        return seccionDe(n) === 'mundo' ? 'Mundo' : 'México';
    }

    // ---------- Noticias ya leídas ----------
    // Una noticia leída ya no vuelve a salir en las listas (portada, laterales y relacionadas).
    // Se guarda en este navegador; a quien viene de NetGamer, además, el servidor le pasa
    // las que ya cobró, para que tampoco le salgan en otro celular o navegador.
    var CLAVE_LEIDAS = 'pulso_leidas';
    var MAX_LEIDAS = 1000;
    function leidas() {
        try {
            var a = JSON.parse(localStorage.getItem(CLAVE_LEIDAS) || '[]');
            return Array.isArray(a) ? a.filter(idValido) : [];
        } catch (e) { return []; }
    }
    function guardarLeidas(ids) {
        var a = leidas(), cambio = false;
        ids.forEach(function (id) {
            if (idValido(id) && a.indexOf(id) === -1) { a.push(id); cambio = true; }
        });
        if (!cambio) return false;
        if (a.length > MAX_LEIDAS) a = a.slice(a.length - MAX_LEIDAS);
        try { localStorage.setItem(CLAVE_LEIDAS, JSON.stringify(a)); } catch (e) { return false; }
        return true;
    }
    function marcarLeida(id) { return guardarLeidas([id]); }
    function sinLeidas(lista) {
        var vistas = {};
        leidas().forEach(function (id) { vistas[id] = true; });
        return lista.filter(function (n) { return !vistas[n.id]; });
    }
    // Promesa: true si llegaron noticias cobradas que este navegador no tenía.
    function traerLeidas() {
        if (!pase()) return Promise.resolve(false);
        return fetch(FUNCIONES + 'recompensar-noticia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: 'leidas', pase: pase() })
        }).then(function (r) { return r.json(); })
          .then(function (d) { return d && Array.isArray(d.leidas) ? guardarLeidas(d.leidas.slice().reverse()) : false; })
          .catch(function () { return false; });
    }

    // ---------- Anuncios ----------
    // Cada anuncio va en su propio marco. Adsterra necesita cookies y
    // almacenamiento para servir anuncios, y eso solo funciona con
    // allow-same-origin. El marco sigue evitando que el anuncio escriba
    // sobre la página o la mande a otro sitio sin que el lector haga clic.
    // (Lo más que podría leer es el pase de NetGamer, que solo acredita
    // NetCoins a su propio dueño.)
    var SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation';
    function marcoAnuncio(html, css) {
        var f = document.createElement('iframe');
        f.title = 'Publicidad';
        f.setAttribute('sandbox', SANDBOX);
        f.setAttribute('scrolling', 'no');
        f.setAttribute('loading', 'lazy');
        f.style.cssText = 'border:none;' + css;
        f.srcdoc = html;
        return f;
    }
    // Códigos de la cuenta de Adsterra de PulsoMX (noviembre 2026).
    var ADSTERRA = 'https://bicea.org/';
    var BANNERS = {
        '728': { clave: '44e137e6d33aa4280151f43fd00f1752', ancho: 728, alto: 90 },
        '320': { clave: 'def4ddf591b20ecedd81f6c879ee3af9', ancho: 320, alto: 50 },
        '300': { clave: 'a9224cfe05c2fd433ca41cf91284b6e0', ancho: 300, alto: 250 }
    };
    var NATIVO = '218cf3d0291e7fe915744383c963ba2f';
    var SOCIAL_BAR = '4812bf929af118cdeb835f7c0e523b6b';

    function banner(b) {
        return marcoAnuncio(
            "<html><body style='margin:0;overflow:hidden;'><script>atOptions={'key':'" + b.clave + "','format':'iframe','height':" + b.alto + ",'width':" + b.ancho + ",'params':{}};<\/script><script src='" + ADSTERRA + "22/" + b.clave + "'><\/script></body></html>",
            'width:' + b.ancho + 'px;height:' + b.alto + 'px;max-width:100%;');
    }
    function ponerAnuncios() {
        if (sinAnuncios) return;
        // El banner de arriba existe en dos tamaños (728 computadora, 320 celular).
        // Solo se carga el que corresponde a la pantalla: un anuncio escondido con
        // CSS se descarga igual y cuenta impresiones que nadie ve. Mismo corte que
        // el CSS (767px).
        var esCelular = window.matchMedia('(max-width:767px)').matches;
        document.querySelectorAll('[data-anuncio]').forEach(function (slot) {
            var tipo = slot.getAttribute('data-anuncio');
            if ((tipo === '728' && esCelular) || (tipo === '320' && !esCelular)) return;
            if (BANNERS[tipo]) slot.appendChild(banner(BANNERS[tipo]));
            else if (tipo === 'nativo') slot.appendChild(marcoAnuncio(
                "<html><body style='margin:0;'><script async data-cfasync='false' src='" + ADSTERRA + "21/" + NATIVO + "'><\/script><div id='container-" + NATIVO + "'></div></body></html>",
                'width:100%;height:260px;'));
        });
    }
    // Social Bar: solo en las páginas que lo piden (<body data-social-bar>) y
    // solo cuando no hay aviso de bloqueo (si no, en celular tapaba el aviso).
    // Necesita estar en la página misma (no en un marco) para poder mostrarse.
    var socialBarPuesta = false;
    function ponerSocialBar() {
        if (sinAnuncios || socialBarPuesta || !document.body.hasAttribute('data-social-bar')) return;
        socialBarPuesta = true;
        var s = document.createElement('script');
        s.src = ADSTERRA + '14/' + SOCIAL_BAR;
        s.setAttribute('data-cfasync', 'false');
        s.async = true;
        document.body.appendChild(s);
    }

    // ---------- Bloqueador de anuncios / VPN ----------
    // Solo se revisa la VPN a quien viene de NetGamer (es quien cobra NC).
    var INSTRUCCIONES = {
        adblock: '<strong style="display:block;margin-bottom:8px;">Desactiva tu bloqueador para este sitio:</strong>' +
            '• <b>uBlock / AdBlock:</b> clic en el ícono → desactivar para este sitio<br>' +
            '• <b>Malwarebytes Browser Guard:</b> clic en el ícono → agregar este sitio a permitidos<br>' +
            '• <b>Brave Shields:</b> clic en el escudo 🦁 → bajar a "Sin bloqueo"<br>' +
            '• <b>Firefox:</b> clic en el escudo 🛡️ → desactivar protección mejorada<br>' +
            '• <b>Opera:</b> Ajustes → Ad Blocker → desactivar',
        vpn: '<strong style="display:block;margin-bottom:8px;">Desactiva tu VPN/Proxy:</strong>' +
            '• Desconéctate de cualquier VPN activa<br>' +
            '• Desactiva extensiones proxy en tu navegador<br>' +
            '• Cierra Tor Browser o cualquier anonimizador<br>' +
            '• Conéctate directo a tu red de casa o a tus datos móviles'
    };
    function avisoBloqueo(tipo) {
        var caja = document.getElementById('bloqueo-overlay');
        if (!caja) return;
        var adb = tipo === 'adblock';
        document.getElementById('bloqueo-icono').textContent = adb ? '🚫' : '🔒';
        document.getElementById('bloqueo-titulo').textContent = adb ? 'Bloqueador de anuncios detectado' : 'VPN / Proxy / Tor detectado';
        document.getElementById('bloqueo-mensaje').textContent = adb
            ? 'PulsoMX se financia con anuncios para poder mantener la plataforma. Con un bloqueador activo no podemos operar.'
            : 'El uso de VPN, proxies o redes de anonimización está prohibido para prevenir fraudes en el sistema de recompensas.';
        document.getElementById('bloqueo-instrucciones').innerHTML = INSTRUCCIONES[adb ? 'adblock' : 'vpn'];
        document.getElementById('bloqueo-instrucciones-box').style.display = 'block';
        var btn = document.getElementById('btn-reintentar');
        btn.style.display = '';
        btn.disabled = false;
        // Al final del body: queda por encima de cualquier anuncio flotante.
        document.body.appendChild(caja);
        caja.classList.add('activo');
        caja.scrollTop = 0;
        document.body.style.overflow = 'hidden';
    }
    function mostrarVerificando() {
        document.getElementById('bloqueo-icono').textContent = '⏳';
        document.getElementById('bloqueo-titulo').textContent = 'Verificando...';
        document.getElementById('bloqueo-mensaje').textContent = 'Analizando tu conexión, por favor espera unos segundos.';
        document.getElementById('bloqueo-instrucciones-box').style.display = 'none';
        document.getElementById('btn-reintentar').disabled = true;
    }
    function ocultarBloqueo() {
        var caja = document.getElementById('bloqueo-overlay');
        if (caja) caja.classList.remove('activo');
        document.body.style.overflow = '';
    }
    // Señal 1: un "cebo" con clases de anuncio que los bloqueadores esconden.
    function ceboEscondido() {
        return new Promise(function (resolve) {
            var cebo = document.createElement('div');
            cebo.className = 'adsbox ad ad-banner ads advertisement pub_300x250 textads';
            cebo.style.cssText = 'width:1px;height:1px;position:absolute;left:-9999px;top:-9999px;';
            cebo.innerHTML = '&nbsp;';
            document.body.appendChild(cebo);
            setTimeout(function () {
                var oculto = cebo.offsetHeight === 0 || getComputedStyle(cebo).display === 'none' || getComputedStyle(cebo).visibility === 'hidden';
                cebo.remove();
                resolve(oculto);
            }, 600);
        });
    }
    // Señal 2: el navegador corta la descarga de un anuncio (Malwarebytes,
    // Brave, uBlock...). Un error inmediato = bloqueado; si solo tarda, no cuenta.
    function descargaBloqueada(url) {
        return new Promise(function (resolve) {
            var listo = false;
            var fin = function (v) { if (!listo) { listo = true; resolve(v); } };
            setTimeout(function () { fin(false); }, 4000);
            fetch(url, { mode: 'no-cors', cache: 'no-store' })
                .then(function () { fin(false); })
                .catch(function () { fin(navigator.onLine !== false); });
        });
    }
    function hayAdblock() {
        return Promise.all([
            ceboEscondido(),
            descargaBloqueada(ADSTERRA + '22/' + BANNERS['728'].clave),
            descargaBloqueada(ADSTERRA + '21/' + NATIVO)
        ]).then(function (s) { return s[0] || s[1] || s[2]; });
    }
    // La VPN la revisa el servidor de NetGamer con la IP real (no se puede
    // saltar bloqueando una petición). Solo aplica a quien viene de NetGamer.
    function hayVpn() {
        return fetch(FUNCIONES + 'recompensar-noticia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: 'conexion', pase: pase() })
        }).then(function (r) { return r.json(); })
          .then(function (d) { avisarSaldo(d); return d.vpn === true; })
          .catch(function () { return false; });
    }
    // Primero la VPN (a quien viene de NetGamer): muchas VPN también bloquean
    // anuncios, y así el aviso dice la causa real.
    function revisarBloqueos() {
        var vpnPromesa = pase() ? hayVpn() : Promise.resolve(false);
        // Sin anuncios no importa si tiene bloqueador; la VPN sí se sigue revisando.
        return Promise.all([vpnPromesa, sinAnuncios ? Promise.resolve(false) : hayAdblock()]).then(function (r) {
            if (r[0]) { avisoBloqueo('vpn'); return false; }
            if (r[1]) { avisoBloqueo('adblock'); return false; }
            ocultarBloqueo();
            return true;
        });
    }
    var verificacion = null;
    var revisando = false;
    function reintentar() {
        if (revisando) return;
        revisando = true;
        mostrarVerificando();
        verificacion = revisarBloqueos();
        verificacion.then(function (ok) {
            revisando = false;
            // Si ya está limpio, se recarga para que arranquen los anuncios y la barra de NetCoins.
            if (ok) location.reload();
        }, function () { revisando = false; });
    }

    // ---------- Candado de encuestas (mismo aviso que en NetGamer) ----------
    // Si el usuario tiene encuestas disponibles y hoy no ha completado ninguna,
    // las noticias no dan NetCoins. El servidor decide; aquí solo se muestra el aviso.
    var URL_ENCUESTAS = 'https://netgamermx.com/#encuestas';
    var CSS_CANDADO =
        '#pulso-candado{position:fixed;inset:0;z-index:2147483646;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,.85);font-family:"Source Sans 3",system-ui,sans-serif;}' +
        '#pulso-candado.activo{display:flex;}' +
        '#pulso-candado .pc-tarjeta{position:relative;width:100%;max-width:460px;max-height:92dvh;overflow-y:auto;overscroll-behavior:contain;background:linear-gradient(180deg,#1e293b,#0f172a);border:1px solid rgba(56,189,248,.35);border-radius:20px;padding:26px 22px 20px;box-shadow:0 25px 50px -12px rgba(0,0,0,.6);color:#cbd5e1;text-align:left;}' +
        '#pulso-candado .pc-cerrar{position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:10px;color:#94a3b8;background:transparent;border:0;cursor:pointer;font-size:16px;}' +
        '#pulso-candado .pc-cerrar:hover{background:rgba(148,163,184,.12);color:#fff;}' +
        '#pulso-candado .pc-icono{width:56px;height:56px;margin:0 auto 14px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:24px;color:#38bdf8;background:rgba(56,189,248,.12);border:1px solid rgba(56,189,248,.3);}' +
        '#pulso-candado .pc-titulo{text-align:center;color:#fff;font-weight:900;font-size:20px;line-height:1.25;margin:0 0 8px;font-family:inherit;}' +
        '#pulso-candado .pc-sub{text-align:center;font-size:14px;line-height:1.55;margin:0 0 16px;}' +
        '#pulso-candado .pc-sub strong{color:#fbbf24;}' +
        '#pulso-candado .pc-lista{list-style:none;margin:0 0 18px;padding:14px;border-radius:14px;background:rgba(15,23,42,.7);border:1px solid rgba(51,65,85,.8);display:grid;gap:10px;}' +
        '#pulso-candado .pc-lista li{display:flex;gap:10px;font-size:13px;line-height:1.5;}' +
        '#pulso-candado .pc-lista li i{color:#34d399;margin-top:3px;flex-shrink:0;width:14px;text-align:center;}' +
        '#pulso-candado .pc-lista li strong{color:#e2e8f0;}' +
        '#pulso-candado .pc-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:12px;padding:12px 16px;font-weight:800;font-size:14px;cursor:pointer;border:0;background:#0284c7;color:#fff;text-decoration:none;box-shadow:0 10px 20px -8px rgba(2,132,199,.6);box-sizing:border-box;}' +
        '#pulso-candado .pc-btn:hover{background:#0ea5e9;}' +
        '#pulso-candado .pc-nota{margin:12px 0 0;text-align:center;font-size:11.5px;color:#64748b;line-height:1.5;}' +
        '@media (max-width:640px){#pulso-candado .pc-tarjeta{padding:22px 16px 16px;}#pulso-candado .pc-titulo{font-size:18px;}#pulso-candado .pc-lista{padding:12px;}}';
    function crearCandado() {
        var caja = document.getElementById('pulso-candado');
        if (caja) return caja;
        var estilo = document.createElement('style');
        estilo.textContent = CSS_CANDADO;
        document.head.appendChild(estilo);
        caja = document.createElement('div');
        caja.id = 'pulso-candado';
        caja.setAttribute('role', 'dialog');
        caja.setAttribute('aria-modal', 'true');
        caja.innerHTML =
            '<div class="pc-tarjeta">' +
                '<button type="button" class="pc-cerrar" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>' +
                '<div class="pc-icono"><i class="fa-solid fa-lock"></i></div>' +
                '<h2 class="pc-titulo">Completa una encuesta para desbloquear las noticias de hoy</h2>' +
                '<p class="pc-sub"><span class="pc-cantidad">Ahora mismo tienes encuestas disponibles.</span> Para seguir ganando <strong>+250 NC por noticia</strong>, primero completa una de ellas en NetGamer.</p>' +
                '<ul class="pc-lista">' +
                    '<li><i class="fa-solid fa-circle-check"></i><span>Al completar <strong>una encuesta</strong>, las noticias con recompensa quedan desbloqueadas <strong>por el resto del día</strong> (hora del centro de México).</span></li>' +
                    '<li><i class="fa-solid fa-circle-check"></i><span>Solo cuentan las encuestas <strong>completadas en su totalidad</strong>. Si la encuesta te descalifica, aunque recibas un premio de consolación, no se considera completada.</span></li>' +
                    '<li><i class="fa-solid fa-circle-check"></i><span>La confirmación de la encuesta puede tardar <strong>unos minutos</strong> en reflejarse. Después vuelve a entrar a las noticias desde <strong>NetGamer</strong>.</span></li>' +
                    '<li><i class="fa-solid fa-circle-check"></i><span>Si en algún momento no tienes encuestas disponibles, puedes leer noticias con recompensa <strong>sin ningún requisito</strong>.</span></li>' +
                '</ul>' +
                '<a class="pc-btn" href="' + URL_ENCUESTAS + '"><i class="fa-solid fa-clipboard-list"></i> Ver encuestas disponibles</a>' +
                '<p class="pc-nota">El límite de 100 noticias al día y la recompensa de 250 NC por noticia no cambian.</p>' +
            '</div>';
        caja.querySelector('.pc-cerrar').addEventListener('click', ocultarCandado);
        caja.addEventListener('click', function (ev) { if (ev.target === caja) ocultarCandado(); });
        document.body.appendChild(caja);
        return caja;
    }
    function mostrarCandado(total) {
        var caja = crearCandado();
        var n = Number(total);
        caja.querySelector('.pc-cantidad').textContent = n > 0
            ? (n === 1 ? 'Ahora mismo tienes 1 encuesta disponible.' : 'Ahora mismo tienes ' + n + ' encuestas disponibles.')
            : 'Ahora mismo tienes encuestas disponibles.';
        // Al final del body: queda por encima de anuncios flotantes.
        document.body.appendChild(caja);
        caja.classList.add('activo');
        document.body.style.overflow = 'hidden';
    }
    function ocultarCandado() {
        var caja = document.getElementById('pulso-candado');
        if (caja) caja.classList.remove('activo');
        document.body.style.overflow = '';
    }
    function revisarCandado() {
        if (!pase()) return Promise.resolve(false);
        return fetch(FUNCIONES + 'recompensar-noticia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: 'candado', pase: pase() })
        }).then(function (r) { return r.json(); })
          .then(function (d) {
              if (d && d.bloqueado) { mostrarCandado(d.encuestas); return true; }
              return false;
          })
          .catch(function () { return false; });
    }

    window.Pulso = {
        esc: esc, soloTexto: soloTexto, urlSegura: urlSegura, idValido: idValido, fechaBonita: fechaBonita,
        pase: pase, llamarRecompensa: llamarRecompensa, cargarNoticias: cargarNoticias, imagenDe: imagenDe,
        seccionDe: seccionDe, etiquetaDe: etiquetaDe,
        marcarLeida: marcarLeida, sinLeidas: sinLeidas, traerLeidas: traerLeidas,
        ponerAnuncios: ponerAnuncios, revisarBloqueos: revisarBloqueos,
        mostrarCandado: mostrarCandado, revisarCandado: revisarCandado,
        // Promesa: true si no hay bloqueador ni VPN (la recompensa espera esto).
        verificado: function () { return verificacion || Promise.resolve(true); }
    };

    document.addEventListener('DOMContentLoaded', function () {
        var a = document.getElementById('anio');
        if (a) a.textContent = new Date().getFullYear();
        ponerAnuncios();
        var btn = document.getElementById('btn-reintentar');
        if (btn) btn.addEventListener('click', reintentar);
        verificacion = revisarBloqueos();
        verificacion.then(function (ok) {
            if (!ok) return;
            ponerSocialBar();
            // Después de VPN/bloqueador: ¿tiene que completar una encuesta primero?
            revisarCandado();
        });
        // Como el original: se vuelve a revisar cada 30 s (por si activan el bloqueador o la VPN después).
        setInterval(function () {
            var caja = document.getElementById('bloqueo-overlay');
            if (revisando || document.hidden || (caja && caja.classList.contains('activo'))) return;
            revisarBloqueos();
        }, 30000);
    });
})();
