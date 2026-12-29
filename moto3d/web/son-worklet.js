// Synthèse en temps réel du V4 : un coup de pression par allumage (0, 90, 290, 380 degrés),
// tubes d'échappement, silencieux, admission, distribution, pignons, démarreur, détonations, pièce.

const ALLUMAGE = [[0, 0], [90, 1], [290, 0], [380, 1]]; // [angle, banc 0 avant / 1 arrière]

class Biquad {
  constructor(type, f, q) {
    const w = 2 * Math.PI * f / sampleRate, c = Math.cos(w), a = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'bande') { b0 = a; b1 = 0; b2 = -a; }
    else if (type === 'haut') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    const a0 = 1 + a;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = -2 * c / a0; this.a2 = (1 - a) / a0;
    this.z1 = 0; this.z2 = 0;
  }
  f(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

class Tube {
  constructor(ms, retour, coupure) {
    this.n = Math.round(sampleRate * ms / 1000);
    this.buf = new Float32Array(this.n);
    this.i = 0;
    this.retour = retour;
    this.a = Math.exp(-2 * Math.PI * coupure / sampleRate);
    this.bas = 0;
  }
  f(x) {
    this.bas = this.bas * this.a + (x - this.retour * this.buf[this.i]) * (1 - this.a);
    this.buf[this.i] = this.bas;
    this.i = (this.i + 1) % this.n;
    return this.bas;
  }
}

class Silencieux {
  constructor(decal) {
    this.res = [[96, 3, 1.5], [188, 4, 1.25], [330, 5, 0.8], [610, 4, 0.55], [1250, 3, 0.42], [2700, 2.5, 0.22]]
      .map(([f, q, g]) => [new Biquad('bande', f * decal, q), g]);
    this.base = new Biquad('bas', 2600, 0.7);
    this.ouvert = new Biquad('bas', 7200, 0.7);
    this.ferme = new Biquad('bas', 1500, 0.7);
  }
  f(x, charge) {
    let y = 0.55 * this.base.f(x);
    for (const [r, g] of this.res) y += g * r.f(x);
    const o = this.ouvert.f(y), m = this.ferme.f(y);
    return m + (o - m) * charge;
  }
}

class Peigne {
  constructor(ms, retour) {
    this.buf = new Float32Array(Math.round(sampleRate * ms / 1000));
    this.i = 0; this.g = retour; this.bas = 0;
  }
  f(x) {
    const y = this.buf[this.i];
    this.bas = y * 0.6 + this.bas * 0.4;
    this.buf[this.i] = x + this.bas * this.g;
    this.i = (this.i + 1) % this.buf.length;
    return y;
  }
}

// hors AudioWorklet (mode de secours), la même classe tourne dans la page
const Socle = typeof AudioWorkletProcessor === 'function' ? AudioWorkletProcessor
  : class { constructor() { this.port = {}; } };

class MoteurV4 extends Socle {
  constructor() {
    super();
    this.angle = 0;
    this.rpm = 0; this.cible = 0;
    this.gaz = 0; this.cibleGaz = 0; this.charge = 0;
    this.allume = false; this.demarreur = false;
    this.voix = [];
    this.tubes = [new Tube(3.9, 0.52, 3600), new Tube(4.6, 0.50, 3200)];
    this.sil = [new Silencieux(1.0), new Silencieux(1.035)];
    this.adm = new Biquad('bande', 310, 1.6);
    this.adm2 = new Biquad('bande', 1300, 0.55);
    this.clic = new Biquad('bande', 4200, 0.8);
    this.pop = new Biquad('bas', 3800, 0.7);
    this.coupeBas = [new Biquad('haut', 32, 0.7), new Biquad('haut', 32, 0.7)];
    this.peignes = [new Peigne(29.7, 0.74), new Peigne(37.1, 0.71), new Peigne(41.1, 0.69), new Peigne(43.7, 0.67)];
    this.envAdm = 0; this.ampAdm = 0; this.envClic = 0;
    this.phasePignon = 0; this.phaseDem = 0; this.phaseComp = 0;
    this.niveauDem = 0; this.coupure = 0; this.choc = 0; this.phaseChoc = 0;
    this.pops = [];
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.rpm !== undefined) this.cible = m.rpm;
      if (m.gaz !== undefined) this.cibleGaz = m.gaz;
      if (m.allume !== undefined) this.allume = m.allume;
      if (m.demarreur !== undefined) this.demarreur = m.demarreur;
      if (m.rapport) { this.coupure = sampleRate * 0.06; this.choc = 1; }
      if (m.pop) {
        this.pops.push({ t: 0, n: sampleRate * (0.012 + Math.random() * 0.022), f: 80 + Math.random() * 90,
          g: m.pop, d: sampleRate * (0.003 + Math.random() * 0.005) });
      }
    };
  }

  declencher(banc, numero) {
    const r = Math.max(this.rpm, 300);
    const periode = 120 / r;
    const n = sampleRate * Math.min(0.052, periode * 0.42);
    this.voix.push({ t: 0, n, banc, f: (132 + 9 * numero) / sampleRate * 2 * Math.PI,
      montee: sampleRate * (0.00045 + 0.0009 * (1 - this.gaz)),
      amp: (0.34 + 0.66 * this.gaz) * (1 + (Math.random() - 0.5) * 0.15),
      souffle: 0.16 + 0.22 * this.gaz });
    if (this.voix.length > 24) this.voix.shift();
  }

  process(_, sorties) {
    const g = sorties[0][0], d = sorties[0][1] || sorties[0][0];
    for (let i = 0; i < g.length; i++) {
      this.rpm += (this.cible - this.rpm) * 0.0012;
      this.gaz += (this.cibleGaz - this.gaz) * 0.002;
      this.charge += (this.gaz - this.charge) * 0.0004;
      const avant = this.angle;
      this.angle += this.rpm * 6 / sampleRate;
      const tourne = this.allume && this.rpm > 500 && this.coupure <= 0;
      if (this.coupure > 0) this.coupure--;

      const bancs = [0, 0];
      for (let k = 0; k < 4; k++) {
        const [a, banc] = ALLUMAGE[k];
        const franchi = (dec) => Math.floor((this.angle - a - dec) / 720) > Math.floor((avant - a - dec) / 720);
        if (tourne && franchi(135)) this.declencher(banc, k);
        if (tourne && franchi(360)) { this.envAdm = 1; this.ampAdm = Math.pow(this.gaz, 1.4); }
        if (tourne && (franchi(385) || franchi(600))) this.envClic = 0.5 + Math.random() * 0.5;
      }
      for (let k = this.voix.length - 1; k >= 0; k--) {
        const v = this.voix[k];
        const u = v.t / v.n;
        const montee = Math.min(1, v.t / v.montee);
        const onde = montee * Math.exp(-u / 0.22) * (1 - 0.9 * u + 0.42 * Math.sin(v.f * v.t));
        const souffle = (Math.random() * 2 - 1) * montee * Math.exp(-u / 0.14) * v.souffle * 1.7;
        bancs[v.banc] += (onde + souffle) * v.amp;
        if (++v.t >= v.n) this.voix.splice(k, 1);
      }

      const bruit = Math.random() * 2 - 1;
      this.envAdm *= 0.9965;
      const air = bruit * this.envAdm * this.ampAdm;
      const roar = this.adm.f(air) * 2.2 + this.adm2.f(air) * 0.9;
      this.envClic *= 0.94;
      const clics = this.clic.f(bruit * this.envClic) * 0.11;
      this.phasePignon += 2 * Math.PI * (this.rpm / 60 * 19) / sampleRate;
      const pignons = tourne ? (Math.sin(this.phasePignon) * 0.6 + Math.sin(this.phasePignon * 0.5) * 0.4)
        * Math.max(0, Math.min(1, (this.rpm - 900) / 11000)) * 0.016 : 0;

      // détonations et démarreur
      let pops = 0;
      for (let k = this.pops.length - 1; k >= 0; k--) {
        const p = this.pops[k];
        pops += (bruit * 0.7 + Math.sin(2 * Math.PI * p.f * p.t / sampleRate)) * Math.exp(-p.t / p.d) * p.g;
        if (++p.t >= p.n) this.pops.splice(k, 1);
      }
      pops = this.pop.f(pops) * 0.5;

      this.niveauDem += ((this.demarreur ? 1 : 0) - this.niveauDem) * 0.002;
      let dem = 0;
      if (this.niveauDem > 0.001) {
        this.phaseComp += 2 * Math.PI * 10.5 / sampleRate;
        const c = 0.72 + 0.28 * Math.pow(Math.sin(this.phaseComp), 3);
        this.phaseDem += 2 * Math.PI * 700 * (0.93 + 0.07 * c) / sampleRate;
        const p = this.phaseDem;
        dem = (Math.sin(p) + 0.55 * Math.sin(2.01 * p) + 0.3 * ((p / (4 * Math.PI)) % 1 * 2 - 1)
          + 0.25 * Math.sin(3.98 * p) + bruit * 0.5) * 0.10 * c;
        dem += Math.pow(Math.max(0, Math.sin(this.phaseComp)), 6) * Math.sin(this.phaseComp * 6) * 0.5;
        dem *= this.niveauDem;
      }
      let choc = 0;
      if (this.choc > 0.002) {
        this.phaseChoc += 2 * Math.PI * 160 / sampleRate;
        choc = Math.sin(this.phaseChoc) * this.choc * 0.28;
        this.choc *= 0.9992;
      }

      const av = this.tubes[0].f(bancs[0]);
      const ar = this.tubes[1].f(bancs[1]);
      const commun = roar * 0.20 + clics + pignons + pops + dem + choc;
      const l = this.sil[0].f(av + ar * 0.72, this.charge) * 0.34 + commun;
      const r = this.sil[1].f(av * 0.72 + ar, this.charge) * 0.34 + commun;

      let salle = 0;
      const mono = (l + r) * 0.5;
      for (const p of this.peignes) salle += p.f(mono * 0.18);
      salle *= 0.22;
      const fort = 2.1 + 2.4 * this.rpm / 14000 + 0.5 * this.gaz;
      g[i] = Math.tanh(this.coupeBas[0].f(l + salle) * fort) * 0.92;
      d[i] = Math.tanh(this.coupeBas[1].f(r + salle) * fort) * 0.92;
    }
    return true;
  }
}

if (typeof registerProcessor === 'function') registerProcessor('moteur-v4', MoteurV4);
else globalThis.MoteurV4 = MoteurV4;
