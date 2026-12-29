"""Synthèse du son du V4 (aucun échantillon : tout est calculé).

Chaque cylindre pousse une onde de pression dans son échappement au moment exact
de son allumage (0°, 90°, 290°, 380° sur un cycle de 720°). L'onde traverse un
tube résonant, un silencieux, puis une pièce. S'ajoutent admission, distribution,
pignons, démarreur, passages de rapports et détonations au lever de poignée.

    python son.py sortie.wav
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
import soundfile as sf
from scipy import signal

import cinematique as cin
import scenario as sc

FE = 48000
rng = np.random.default_rng(1100)


def passe(genre, x, *f, ordre=2):
    sos = signal.butter(ordre, [v / (FE / 2) for v in f] if len(f) > 1 else f[0] / (FE / 2),
                        genre, output="sos")
    return signal.sosfilt(sos, x)


def resonance(x, f, q):
    b, a = signal.iirpeak(f / (FE / 2), q)
    return signal.lfilter(b, a, x)


def evenements(angle, decalage, periode=720.0):
    """Indices d'échantillons où l'angle moteur franchit decalage (mod periode)."""
    k = np.floor((angle - decalage) / periode)
    return np.flatnonzero(np.diff(k) > 0) + 1


def poser(dest, i, grain, gain=1.0):
    n = min(len(grain), len(dest) - i)
    if n > 0:
        dest[i:i + n] += grain[:n] * gain


def moteur(t, rpm, gaz, allume):
    n = len(t)
    angle = np.cumsum(rpm * 6.0 / FE)
    bancs = [np.zeros(n), np.zeros(n)]
    admission = np.zeros(n)
    mecanique = np.zeros(n)

    for c, (_, beta, _, _, _, allumage) in enumerate(cin.CYLINDRES):
        banc = 0 if beta > 0 else 1
        for i in evenements(angle, allumage + 135.0):        # ouverture échappement
            if not allume[i]:
                continue
            r = max(rpm[i], 300.0)
            periode = 120.0 / r                               # un cycle complet
            long = int(FE * min(0.052, periode * 0.42))
            x = np.arange(long) / FE
            tau = long / FE
            charge = 0.34 + 0.66 * gaz[i]
            montee = np.minimum(1.0, x / (0.00045 + 0.0009 * (1 - gaz[i])))
            onde = montee * np.exp(-x / (tau * 0.22)) * (
                1.0 - 0.9 * x / tau + 0.42 * np.sin(2 * np.pi * (132 + 9 * c) * x))
            souffle = rng.standard_normal(long) * montee * np.exp(-x / (tau * 0.14))
            amp = charge * (1.0 + rng.normal(0, 0.075))
            j = max(0, i + int(rng.normal(0, 0.00012) * FE))
            poser(bancs[banc], j, onde + souffle * (0.16 + 0.22 * gaz[i]), amp)
        for i in evenements(angle, allumage + 360.0):        # admission
            if not allume[i]:
                continue
            long = int(FE * min(0.04, 0.3 * 120.0 / max(rpm[i], 300.0)))
            env = np.hanning(long)
            poser(admission, i, rng.standard_normal(long) * env, gaz[i] ** 1.4)
        for d in (255.0 + 130.0, 470.0 + 130.0):              # fermeture des soupapes
            for i in evenements(angle, allumage + d):
                long = int(FE * 0.0022)
                poser(mecanique, i, rng.standard_normal(long) * np.exp(-np.arange(long) / (FE * 0.00035)),
                      0.5 + 0.5 * rng.random())
    return angle, bancs, admission, mecanique


def tube_echappement(x, retard_ms, retour, coupure):
    """Guide d'onde simple : réflexion inversée et amortie à la sortie du tube."""
    d = int(FE * retard_ms / 1000)
    a = np.zeros(d + 2)
    alpha = np.exp(-2 * np.pi * coupure / FE)
    a[0] = 1.0
    a[1] = -alpha
    a[d] += retour * (1 - alpha)
    return signal.lfilter([1.0, -alpha], a, x)


def silencieux(x, gaz):
    y = 0.55 * passe("lowpass", x, 2600)
    for f, q, g in ((96, 3.0, 1.5), (188, 4.0, 1.25), (330, 5.0, 0.8), (610, 4.0, 0.55),
                    (1250, 3.0, 0.42), (2700, 2.5, 0.22)):
        y += g * resonance(x, f, q)
    ouvert = passe("lowpass", y, 7200)
    ferme = passe("lowpass", y, 1500)
    m = signal.lfilter([0.002], [1, -0.998], gaz)
    return ferme + (ouvert - ferme) * np.clip(m, 0, 1)


def demarreur(t):
    a, b = sc.DEMARREUR
    on = sc.lisse(a, a + 0.06, t) * (1 - sc.lisse(b, b + 0.12, t))
    compression = 0.72 + 0.28 * np.sin(2 * np.pi * np.cumsum(np.where(on > 0, 10.5, 0)) / FE) ** 3
    f = (610 + 190 * sc.lisse(a, b, t)) * (0.93 + 0.07 * compression)
    phase = 2 * np.pi * np.cumsum(f) / FE
    son = (np.sin(phase) + 0.55 * np.sin(2.01 * phase) + 0.30 * signal.sawtooth(phase * 0.5)
           + 0.25 * np.sin(3.98 * phase))
    son += passe("bandpass", rng.standard_normal(len(t)), 300, 2800) * 0.9
    chocs = np.zeros(len(t))
    for k in np.arange(a + 0.05, b, 1 / 10.5):
        long = int(FE * 0.09)
        x = np.arange(long) / FE
        poser(chocs, int(k * FE), np.sin(2 * np.pi * 62 * x) * np.exp(-x / 0.022))
    return (son * 0.11 * compression + chocs * 0.55) * on


def pompe_et_contact(t):
    y = np.zeros(len(t))
    for debut, f in ((0.08, 1480), (0.20, 1980)):
        long = int(FE * 0.07)
        x = np.arange(long) / FE
        poser(y, int(debut * FE), np.sin(2 * np.pi * f * x) * np.hanning(long), 0.10)
    on = sc.lisse(0.22, 0.30, t) * (1 - sc.lisse(0.55, 0.70, t))
    y += on * (0.020 * signal.sawtooth(2 * np.pi * 232 * t)
               + 0.05 * passe("bandpass", rng.standard_normal(len(t)), 900, 2400))
    return y


def effets_film(t):
    """Souffle de l'éclatement, cliquetis du remontage, boîte de vitesses."""
    y = np.zeros(len(t))

    def souffle(debut, duree, f0, f1, gain):
        long = int(FE * duree)
        x = np.linspace(0, 1, long)
        bruit = rng.standard_normal(long)
        bas = passe("bandpass", bruit, f0 * 0.6, f0 * 1.6)
        haut = passe("bandpass", bruit, f1 * 0.6, f1 * 1.6)
        poser(y, int(debut * FE), (bas * (1 - x) + haut * x) * np.sin(np.pi * x) ** 2, gain)

    def choc(debut, f, gain, amorti=0.06):
        long = int(FE * amorti * 5)
        x = np.arange(long) / FE
        g = (np.sin(2 * np.pi * f * x) + 0.6 * np.sin(2 * np.pi * f * 2.76 * x)
             + 0.35 * np.sin(2 * np.pi * f * 5.4 * x)) * np.exp(-x / amorti)
        g[:96] += rng.standard_normal(96) * np.linspace(1, 0, 96)
        poser(y, int(debut * FE), g, gain)

    souffle(6.45, 1.0, 300, 2600, 0.35)          # la moto se déshabille
    souffle(10.90, 1.3, 220, 3200, 0.55)         # éclatement
    choc(11.00, 58, 0.55, 0.22)
    souffle(13.35, 1.1, 2800, 260, 0.45)         # remontage
    for k, d in enumerate((13.72, 13.86, 13.98, 14.07, 14.15, 14.22)):
        choc(d, 420 + 130 * ((k * 3) % 5), 0.10 + 0.012 * k, 0.035)
    choc(14.27, 74, 0.6, 0.12)
    for d in sc.RAPPORTS:
        choc(d, 160, 0.34, 0.03)
    return y


def piece(x, duree=0.9, graine=3):
    g = np.random.default_rng(graine)
    long = int(FE * duree)
    n = np.arange(long) / FE
    ri = g.standard_normal(long) * np.exp(-n / (duree * 0.17))
    ri[: int(FE * 0.012)] = 0
    ri = passe("lowpass", ri, 4200)
    ri /= np.sqrt(np.sum(ri ** 2))
    return signal.fftconvolve(x, ri)[: len(x)]


def rendre(duree=sc.DUREE):
    t = np.arange(int(FE * duree)) / FE
    rpm, gaz = sc.regime(t), sc.gaz(t)
    allume = (t >= sc.DEMARREUR[1] - 0.02) & (rpm > 600)
    angle, (b_av, b_ar), adm, mec = moteur(t, rpm, gaz, allume)

    canaux = []
    for cote, (ret1, ret2) in enumerate(((3.9, 4.6), (4.1, 4.4))):
        av = tube_echappement(b_av, ret1, 0.52, 3600)
        ar = tube_echappement(b_ar, ret2, 0.50, 3200)
        mix = av * (1.0 if cote == 0 else 0.72) + ar * (0.72 if cote == 0 else 1.0)
        canaux.append(silencieux(mix, gaz))

    # admission, distribution, pignons, chaîne
    roar = resonance(adm, 310, 1.6) * 0.9 + passe("bandpass", adm, 500, 3400) * 0.55
    clics = passe("bandpass", mec, 2200, 7800) * 0.085
    phase = 2 * np.pi * np.cumsum(rpm / 60.0 * 19.0) / FE
    pignons = (np.sin(phase) * 0.6 + np.sin(phase * 0.5) * 0.4) * np.clip((rpm - 900) / 11000, 0, 1)
    pignons *= 0.014 * allume

    sec = np.stack([c * 0.34 + roar * 0.20 + clics + pignons for c in canaux], axis=1)

    # détonations au lever de poignée à haut régime
    pops = np.zeros(len(t))
    i = 0
    while i < len(t):
        if allume[i] and gaz[i] < 0.06 and rpm[i] > 3600 and rng.random() < 0.55:
            long = int(FE * rng.uniform(0.012, 0.035))
            x = np.arange(long) / FE
            g = (rng.standard_normal(long) * 0.7 + np.sin(2 * np.pi * rng.uniform(80, 170) * x)) \
                * np.exp(-x / rng.uniform(0.003, 0.008))
            poser(pops, i, g, rng.uniform(0.25, 0.9) * min(1.0, rpm[i] / 9000))
            i += int(FE * rng.uniform(0.035, 0.11))
        else:
            i += int(FE * 0.02)
    pops = passe("lowpass", pops, 3800) * 0.55

    # niveau : un peu plus discret pendant les plans moteur et la vue éclatée
    niveau = 1.0 - 0.28 * (sc.lisse(6.7, 7.4, t) - sc.lisse(8.6, 9.0, t)) \
        - 0.55 * (sc.lisse(11.0, 11.4, t) - sc.lisse(13.9, 14.45, t))
    moteur_st = (sec + pops[:, None]) * niveau[:, None]

    autres = demarreur(t) + pompe_et_contact(t) + effets_film(t)
    mix = moteur_st + autres[:, None]

    humide = np.stack([piece(mix[:, 0], graine=3), piece(mix[:, 1], graine=7)], axis=1)
    mix = mix + humide * 0.16

    mix = np.stack([passe("highpass", mix[:, k], 32) for k in range(2)], axis=1)
    mix = np.tanh(mix / np.percentile(np.abs(mix), 99.3) * 1.15)
    mix *= (0.97 / np.max(np.abs(mix)))
    fondu = (sc.lisse(0.0, 0.02, t) * (1 - sc.lisse(duree - 0.35, duree, t)))[:, None]
    return (mix * fondu).astype(np.float32)


if __name__ == "__main__":
    sortie = sys.argv[1] if len(sys.argv) > 1 else "moteur.wav"
    s = rendre()
    sf.write(sortie, s, FE, subtype="PCM_16")
    rms = 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9)
    print(f"{sortie} : {len(s) / FE:.2f} s, crête {np.max(np.abs(s)):.2f}, niveau moyen {rms:.1f} dB")
