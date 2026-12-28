// PulsoMX · saldo de NetGamer en el encabezado.
// Solo aparece a quien entró desde NetGamer (tiene pase). Se actualiza:
//   · al instante cuando cobra una noticia,
//   · cada 30 s con la misma revisión de conexión que ya hace comun.js (sin llamadas extra),
//   · al volver a la pestaña.
// En las páginas sin comun.js (acerca, privacidad, términos) pregunta por su cuenta.
(function () {
    'use strict';

    var FUNCIONES = 'https://meiwuluwrdjszxeyoqtt.supabase.co/functions/v1/';
    var CLAVE_PASE = 'pulso_pase';
    var CLAVE_GUARDADO = 'pulso_saldo';
    var URL_NETGAMER = 'https://netgamermx.com/?ir=canjear';
    var CADA = 30000;

    var CSS =
        '.ps-saldo{margin-left:auto;display:flex;align-items:center;gap:.5rem;padding:.28rem .8rem .28rem .32rem;border-radius:1rem;text-decoration:none;position:relative;flex-shrink:0;min-width:0;' +
            'background:linear-gradient(135deg,#1e1b4b,#0f172a 75%);border:1px solid rgba(168,85,247,.55);' +
            'box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 6px 18px -10px rgba(0,0,0,.7);font-family:"Source Sans 3",system-ui,sans-serif;transition:transform .15s,box-shadow .3s;}' +
        '.ps-saldo[hidden]{display:none;}' +
        '.ps-saldo:hover{transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 10px 22px -10px rgba(0,0,0,.8);}' +
        '.ps-saldo:focus-visible{outline:2px solid #fde68a;outline-offset:2px;}' +
        '.ps-saldo + .header-nav{margin-left:0;}' +
        '.ps-ico{width:1.95rem;height:1.95rem;flex-shrink:0;border-radius:.7rem;display:flex;align-items:center;justify-content:center;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.3);color:#fbbf24;font-size:.85rem;}' +
        '.ps-txt{display:flex;flex-direction:column;line-height:1.12;min-width:0;}' +
        '.ps-etq{font-size:.56rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#c4b5fd;}' +
        '.ps-num{font-size:.95rem;font-weight:900;color:#fcd34d;white-space:nowrap;font-variant-numeric:tabular-nums;}' +
        '.ps-num small{font-size:.6rem;font-weight:800;opacity:.85;margin-left:.25rem;letter-spacing:.04em;}' +
        '.ps-eq{font-size:.68rem;font-weight:700;color:#6ee7b7;white-space:nowrap;font-variant-numeric:tabular-nums;}' +
        '.ps-cargando .ps-num span,.ps-cargando .ps-eq span{display:inline-block;min-width:3.6em;height:.8em;border-radius:4px;background:linear-gradient(90deg,rgba(255,255,255,.08),rgba(255,255,255,.2),rgba(255,255,255,.08));background-size:200% 100%;animation:ps-brillo 1.2s linear infinite;color:transparent;vertical-align:middle;}' +
        '@keyframes ps-brillo{from{background-position:200% 0;}to{background-position:-200% 0;}}' +
        '.ps-subio{animation:ps-subio .9s ease;}' +
        '@keyframes ps-subio{0%{box-shadow:0 0 0 0 rgba(252,211,77,.75);}100%{box-shadow:0 0 0 14px rgba(252,211,77,0);}}' +
        '.ps-mas{position:absolute;right:.6rem;top:100%;margin-top:4px;padding:2px 8px;border-radius:999px;background:#10b981;color:#fff;font-size:.72rem;font-weight:900;white-space:nowrap;pointer-events:none;box-shadow:0 6px 14px -6px rgba(16,185,129,.9);animation:ps-mas 2.2s ease forwards;}' +
        '@keyframes ps-mas{0%{opacity:0;transform:translateY(-6px) scale(.9);}15%{opacity:1;transform:none;}75%{opacity:1;}100%{opacity:0;transform:translateY(-4px);}}' +
        '.ps-oculto{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}' +
        '@media (min-width:640px){.ps-saldo{gap:.65rem;padding:.32rem 1rem .32rem .38rem;}.ps-ico{width:2.25rem;height:2.25rem;font-size:1rem;}.ps-num{font-size:1.05rem;}.ps-eq{font-size:.72rem;}}' +
        '@media (max-width:380px){.ps-saldo{padding-right:.6rem;gap:.4rem;}.ps-ico{width:1.7rem;height:1.7rem;font-size:.75rem;}.ps-etq{font-size:.5rem;letter-spacing:.1em;}.ps-num{font-size:.85rem;}.ps-eq{font-size:.62rem;}}' +
        '@media (max-width:330px){.ps-ico{display:none;}.ps-saldo{padding-left:.6rem;}}' +
        '@media (prefers-reduced-motion:reduce){.ps-subio,.ps-mas,.ps-cargando .ps-num span,.ps-cargando .ps-eq span{animation:none;}}';

    var chip = null, numEl = null, eqEl = null, vozEl = null;
    var mostrado = null, pais = 'MX', ultima = 0, pidiendo = false, cuadro = 0;

    function datosPase(p) {
        try { return JSON.parse(atob(String(p).split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))) || {}; }
        catch (e) { return {}; }
    }
    function pase() {
        if (window.Pulso && typeof window.Pulso.pase === 'function') return window.Pulso.pase();
        var p = null;
        try { p = localStorage.getItem(CLAVE_PASE); } catch (e) {}
        if (!p) return null;
        var d = datosPase(p);
        if (!d.e || d.e * 1000 < Date.now()) return null;
        return p;
    }
    function usuario() { var p = pase(); return p ? datosPase(p).u || null : null; }

    function fmt(n) { return Math.round(n).toLocaleString('es-MX'); }
    function equivale(n) {
        return pais === 'MX'
            ? '$' + (n / 5000).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MXN'
            : '$' + (n / 100000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' USD';
    }

    function crear() {
        if (chip) return true;
        var cabeza = document.querySelector('header .header-inner');
        if (!cabeza) return false;
        var estilo = document.createElement('style');
        estilo.textContent = CSS;
        document.head.appendChild(estilo);
        chip = document.createElement('a');
        chip.className = 'ps-saldo ps-cargando';
        chip.href = URL_NETGAMER;
        chip.title = 'Tu saldo en NetGamer';
        chip.innerHTML =
            '<span class="ps-ico" aria-hidden="true"><i class="fa-solid fa-coins"></i></span>' +
            '<span class="ps-txt">' +
                '<span class="ps-etq">Tu saldo</span>' +
                '<span class="ps-num"><span>0</span><small>NC</small></span>' +
                '<span class="ps-eq"><span>≈ $0.00 MXN</span></span>' +
            '</span>' +
            '<span class="ps-oculto" aria-live="polite"></span>';
        chip.setAttribute('aria-label', 'Tu saldo en NetGamer');
        numEl = chip.querySelector('.ps-num span');
        eqEl = chip.querySelector('.ps-eq span');
        vozEl = chip.querySelector('.ps-oculto');
        var nav = cabeza.querySelector('.header-nav');
        cabeza.insertBefore(chip, nav || null);
        return true;
    }

    function escribir(n) {
        numEl.textContent = fmt(n);
        eqEl.textContent = '≈ ' + equivale(n);
        chip.setAttribute('aria-label', 'Tu saldo en NetGamer: ' + fmt(n) + ' NetCoins, equivale a ' + equivale(n));
    }

    function contar(desde, hasta) {
        cancelAnimationFrame(cuadro);
        var reducido = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reducido || desde === hasta) { escribir(hasta); return; }
        var inicio = null, dura = 900;
        function paso(t) {
            if (inicio === null) inicio = t;
            var x = Math.min(1, (t - inicio) / dura);
            var suave = 1 - Math.pow(1 - x, 3);
            escribir(desde + (hasta - desde) * suave);
            if (x < 1) cuadro = requestAnimationFrame(paso);
        }
        cuadro = requestAnimationFrame(paso);
    }

    function festejar(mas) {
        chip.classList.remove('ps-subio');
        void chip.offsetWidth;
        chip.classList.add('ps-subio');
        var b = document.createElement('span');
        b.className = 'ps-mas';
        b.setAttribute('aria-hidden', 'true');
        b.textContent = '+' + fmt(mas) + ' NC';
        chip.appendChild(b);
        setTimeout(function () { b.remove(); }, 2300);
        vozEl.textContent = 'Ganaste ' + fmt(mas) + ' NetCoins. Tu saldo es ' + fmt(mostrado) + ' NetCoins.';
    }

    function mostrar(saldo, celebrar) {
        if (!crear()) return;
        var antes = mostrado;
        mostrado = saldo;
        chip.classList.remove('ps-cargando');
        chip.hidden = false;
        if (antes === null) { escribir(saldo); return; }
        contar(antes, saldo);
        if (saldo > antes && celebrar !== false) festejar(saldo - antes);
    }

    function guardar(saldo) {
        try { localStorage.setItem(CLAVE_GUARDADO, JSON.stringify({ u: usuario(), s: saldo, p: pais })); } catch (e) {}
    }
    function guardado() {
        try {
            var g = JSON.parse(localStorage.getItem(CLAVE_GUARDADO) || 'null');
            if (g && g.u && g.u === usuario() && typeof g.s === 'number') return g;
        } catch (e) {}
        return null;
    }

    function quitar() {
        if (chip) chip.hidden = true;
        try { localStorage.removeItem(CLAVE_GUARDADO); } catch (e) {}
    }

    function recibir(d) {
        if (!d) return;
        if (d.error === 'pase_invalido') { quitar(); return; }
        if (typeof d.saldo !== 'number' || !isFinite(d.saldo)) return;
        pais = String(d.pais || 'MX').toUpperCase() === 'MX' ? 'MX' : 'OTRO';
        ultima = Date.now();
        mostrar(Math.max(0, d.saldo));
        guardar(Math.max(0, d.saldo));
    }

    function pedir() {
        var p = pase();
        if (!p || pidiendo || document.hidden) return;
        pidiendo = true;
        fetch(FUNCIONES + 'recompensar-noticia', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: 'conexion', pase: p })
        }).then(function (r) { return r.json(); })
          .then(recibir)
          .catch(function () {})
          .then(function () { pidiendo = false; });
    }

    window.addEventListener('pulso:saldo', function (e) { recibir(e.detail); });

    function arrancar() {
        if (!pase()) return;
        if (!crear()) return;
        var g = guardado();
        if (g) { pais = g.p === 'MX' ? 'MX' : 'OTRO'; mostrar(g.s, false); }
        if (!window.Pulso) pedir();
        else setTimeout(function () { if (!ultima) pedir(); }, 5000);
        setInterval(function () { if (Date.now() - ultima > CADA - 5000) pedir(); }, CADA);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && Date.now() - ultima > 10000) pedir();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
    else arrancar();
})();
