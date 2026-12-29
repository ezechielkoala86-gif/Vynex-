// Les bruits, fabriqués par le navigateur : aucun fichier audio.
'use strict';

(function () {
  let ctx = null;
  let sortie, moteurA, moteurB, moteurGain, crisseGain, klaxonGain, bruit;

  function demarrer() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const Contexte = window.AudioContext || window.webkitAudioContext;
    if (!Contexte) return;
    try {
      ctx = new Contexte();
    } catch (e) {
      return;
    }
    sortie = ctx.createGain();
    sortie.gain.value = TV.sauvegarde.muet ? 0 : 0.8;
    sortie.connect(ctx.destination);

    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.value = 420;
    moteurGain = ctx.createGain();
    moteurGain.gain.value = 0;
    filtre.connect(moteurGain).connect(sortie);
    moteurA = ctx.createOscillator();
    moteurA.type = 'sawtooth';
    moteurB = ctx.createOscillator();
    moteurB.type = 'square';
    moteurA.connect(filtre);
    moteurB.connect(filtre);
    moteurA.start();
    moteurB.start();

    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = bruit;
    source.loop = true;
    const aigu = ctx.createBiquadFilter();
    aigu.type = 'bandpass';
    aigu.frequency.value = 1700;
    aigu.Q.value = 6;
    crisseGain = ctx.createGain();
    crisseGain.gain.value = 0;
    source.connect(aigu).connect(crisseGain).connect(sortie);
    source.start();

    klaxonGain = ctx.createGain();
    klaxonGain.gain.value = 0;
    klaxonGain.connect(sortie);
    for (const f of [392, 494]) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(klaxonGain);
      o.start();
    }
  }

  function note(freq, debut, duree, volume, type = 'triangle') {
    if (!ctx) return;
    const t = ctx.currentTime + debut;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duree);
    o.connect(g).connect(sortie);
    o.start(t);
    o.stop(t + duree);
  }

  const vers = (param, valeur, delai = 0.04) => param.setTargetAtTime(valeur, ctx.currentTime, delai);

  TV.son = {
    demarrer,
    // Simule cinq vitesses : le régime monte puis retombe à chaque passage.
    moteur(vitesse, vmax, gaz, actif) {
      if (!ctx) return;
      const part = Math.min(vitesse / vmax, 0.999) * 5;
      const rapport = Math.floor(part);
      const f = 42 + rapport * 9 + (part - rapport) * 48;
      vers(moteurA.frequency, f);
      vers(moteurB.frequency, f / 2);
      vers(moteurGain.gain, actif ? (gaz ? 0.11 : 0.06) : 0);
    },
    crissement(force) {
      if (ctx) vers(crisseGain.gain, Math.min(force * 0.012, 0.12));
    },
    klaxon(actif) {
      if (ctx) vers(klaxonGain.gain, actif ? 0.09 : 0, 0.01);
    },
    choc(force) {
      if (!ctx) return;
      const source = ctx.createBufferSource();
      source.buffer = bruit;
      const grave = ctx.createBiquadFilter();
      grave.type = 'lowpass';
      grave.frequency.value = 500 + force * 40;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.min(0.1 + force * 0.025, 0.7), ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      source.connect(grave).connect(g).connect(sortie);
      source.start();
      source.stop(ctx.currentTime + 0.4);
    },
    piece() {
      note(988, 0, 0.08, 0.14, 'square');
      note(1319, 0.07, 0.18, 0.14, 'square');
    },
    bonus() {
      [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.08, 0.2, 0.2));
    },
    rate() {
      note(220, 0, 0.3, 0.2, 'sawtooth');
      note(165, 0.2, 0.45, 0.2, 'sawtooth');
    },
    bip(f) {
      note(f, 0, 0.22, 0.25);
    },
    muet(oui) {
      if (ctx) vers(sortie.gain, oui ? 0 : 0.8, 0.01);
    },
    pause(oui) {
      if (!ctx) return;
      if (oui) {
        vers(moteurGain.gain, 0);
        vers(crisseGain.gain, 0);
        vers(klaxonGain.gain, 0);
      }
    },
  };
})();
