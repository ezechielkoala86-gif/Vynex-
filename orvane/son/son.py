"""Bruit du V8 de l'Orvane 1er, calculé échantillon par échantillon.

Chaque explosion suit l'ordre d'allumage 1-8-4-3-6-5-7-2 du moteur 3D. Avec un vilebrequin à plan croisé, chaque ligne d'échappement
reçoit des bouffées irrégulières (90, 180, 270, 180 degrés) : c'est ce qui donne le grondement « blop-blop » d'un V8 américain.
L'accélération est simulée avec la masse, le couple et la boîte de la voiture.

    python son.py        -> orvane-v8.wav, orvane-v8.mp3, et les boucles du site web
"""
import json
import os
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, iirpeak, lfilter, sosfilt

FE = 48000
ICI = os.path.dirname(os.path.abspath(__file__))
ORDRE = [1, 8, 4, 3, 6, 5, 7, 2]
FICHE = os.path.join(ICI, '..', 'fiche-technique.json')

# --- La voiture --------------------------------------------------------------------------------------------------------------
RAPPORTS = [4.71, 3.14, 2.10, 1.67, 1.29, 1.00, .84, .67]
PONT = 3.09
R_ROUE = .3266 * .97
RALENTI, ROUPTEUR = 700, 6500


def couple(rpm):
    """Couple moteur à pleine charge (Nm)."""
    return np.interp(rpm, [600, 1500, 2500, 3500, 4300, 5200, 6000, 6500, 7000], [330, 430, 500, 555, 575, 555, 505, 455, 300])


def masse():
    return json.load(open(FICHE))['masse'] + 80        # avec le conducteur


def acceleration(vmax=62.):
    """Départ arrêté : renvoie temps, vitesse (m/s), régime, rapport, gaz."""
    m, dt = masse(), .001
    v, g, t, coupe = 0., 0, 0., 0.
    L = []
    while v < vmax and t < 40:
        k = RAPPORTS[g] * PONT
        roue = v / R_ROUE * 60 / (2 * np.pi)
        rpm = max(roue * k, 2600 * (1 - np.exp(-t / .12)) if g == 0 else 0)
        if coupe > 0:
            coupe -= dt
            force, gaz = 0., .15
        else:
            adh = 1.05 * m * 9.81 * .58          # roues arrière, avec le transfert de charge
            force, gaz = min(couple(rpm) * k * .87 / R_ROUE, adh), 1.
            if rpm > ROUPTEUR - 80 and g < 7:
                g += 1
                coupe = .13
        a = (force - .5 * 1.2 * .30 * 2.25 * v * v - .012 * m * 9.81) / (m * 1.05)
        v += max(a, 0 if v < .1 else a) * dt
        L.append((t, v, rpm, g + 1, gaz))
        t += dt
    return np.array(L).T


# --- Le moteur sonore --------------------------------------------------------------------------------------------------------
def tuyau(x, longueur, retour, amorti, c=520.):
    """Tuyau ouvert : l'onde fait l'aller-retour, revient inversée et assourdie."""
    d = max(2, int(FE * 2 * longueur / c))
    a = np.zeros(d + 3)
    a[0] = 1
    a[d:d + 3] += retour * np.array([amorti / 2, 1 - amorti, amorti / 2])
    return lfilter([1.], a, x)


def bosse(x, f, q, gain):
    b, a = iirpeak(f, q, FE)
    return x + gain * lfilter(b, a, x)


def filtre(x, f, kind='low', n=2):
    return sosfilt(butter(n, f, kind, fs=FE, output='sos'), x)


def lent(x, f):
    return sosfilt(butter(1, f, fs=FE, output='sos'), x)


def moteur(rpm, gaz, graine=1, sec=False):
    """Signal stéréo du moteur pour un régime (tr/min) et une ouverture des gaz (0 à 1) donnés à chaque échantillon."""
    h = np.random.default_rng(graine)
    n = len(rpm)
    ang = np.cumsum(rpm / 60 * 360 / FE)
    nc = int(ang[-1] // 720) + 3
    charge = .22 + .78 * gaz
    bancs = [np.zeros(n), np.zeros(n)]
    adm = np.zeros(n)
    for k, cyl in enumerate(ORDRE):
        a = ang - 90 * k
        cyc = np.floor(a / 720).astype(int) + 1
        ph = a % 720
        irr = 1 + h.normal(0, .055, nc)[cyc] * (1.6 - gaz) + .09 * np.sin(cyl * 2.1)
        # ouverture d'échappement vers 128° après l'explosion : bouffée brutale puis refoulement du piston
        x = (ph - 128 - h.normal(0, 1.2, nc)[cyc]).clip(0)
        w = 9 + rpm / 330
        tau = x / np.maximum(6 * rpm, 600)                       # secondes depuis l'ouverture de la soupape
        front = 1 - np.exp(-tau / .00035)                        # la soupape s'ouvre : front très raide
        coup = 1.25 * front * np.exp(-x / w) - .42 * (x / (w * 3.4)) * np.exp(1 - x / (w * 3.4))
        refoul = .16 * np.sin(np.pi * ((ph - 180) / 190).clip(0, 1)) ** 2
        s = (coup + refoul * (1 - .4 * gaz)) * irr * charge
        b = 0 if cyl % 2 else 1
        # quatre tubes de longueurs un peu différentes
        rang = (cyl - 1) // 2
        d = int(FE * (.62 + .11 * rang) / 520)
        bancs[b] += np.concatenate([np.zeros(d), s[:n - d]])
        y = ((ph - 372) / 225).clip(0, 1)
        adm += -np.sin(np.pi * y) ** 1.5 * (1 + .1 * np.cos(cyl)) * gaz ** 1.3
    bruit = h.normal(0, 1, (3, n))
    bruit_ech = filtre(filtre(bruit[0], 4200), 350, 'high')
    lignes = []
    reg = rpm / 6500
    for i, e in enumerate(bancs):
        e = e - lent(e, 12)
        souffle = bruit_ech * np.maximum(e, 0) * (.10 + .34 * gaz * reg)
        lignes.append(tuyau(e + souffle, .78, .42, .16))
    # tube de liaison entre les deux lignes, puis longue ligne arrière et silencieux
    g_, d_ = lignes
    mix = .10
    d0 = 40
    retard = int(.0034 * FE)              # la ligne droite est plus longue : les bouffées paires arrivent en retard
    d_ = .86 * np.concatenate([np.zeros(retard), d_[:-retard]])
    croise = lambda p, q: p + mix * np.concatenate([np.zeros(d0), q[:-d0]])
    sorties = []
    for i, e in enumerate((croise(g_, d_), croise(d_, g_))):
        e = tuyau(e, 2.75 + .07 * i, .44, .50, 470)
        e = np.tanh(e * (.9 + 1.3 * gaz) + .18) / (.75 + .35 * gaz)
        bas = filtre(e, 620)
        med = filtre(e - filtre(e, 260), 2600)
        clair = filtre(e, 2400, 'high', 1)
        s = .62 * bas + (.95 + .75 * gaz) * med + (.9 + 2.3 * gaz * (.4 + reg)) * clair
        for f, q, a in ((62, 1.4, .45), (118, 1.5, .35), (235, 1.8, .45), (460, 2.0, .60), (930, 1.8, .55), (1900, 1.6, .35)):
            s = bosse(s, f, q, a)
        sorties.append(s)
    adm = tuyau(adm - lent(adm, 12), .42, .55, .35, 343)
    adm = filtre(np.tanh(adm * 1.4), 1500) + .10 * filtre(bruit[1], 2400) * np.abs(adm)
    # cliquetis de distribution et chant de la courroie
    tic = np.zeros(n)
    for k in range(16):
        ph = (ang - 45 * k - 17) % 720
        tic += np.exp(-ph / (2.2 + rpm / 900)) * (.7 + .3 * np.sin(k * 5))
    meca = filtre(tic * bruit[2], 2300, 'high') * .030 + .006 * np.sin(np.radians(ang * 17)) * np.clip(reg * 2, 0, 1)
    G = sorties[0] * .92 + sorties[1] * .30 + .42 * adm + meca
    D = sorties[1] * .92 + sorties[0] * .30 + .42 * adm + np.roll(meca, 13)
    y = np.stack([G, D], -1)
    return y if sec else salle(y, .10)


def salle(y, dose, duree=.9):
    """Résonance du hangar."""
    h = np.random.default_rng(5)
    t = np.arange(int(FE * duree)) / FE
    r = []
    for i in range(2):
        q = h.normal(0, 1, len(t)) * np.exp(-t * 6.5)
        q[:int(.011 * FE)] = 0
        q = filtre(q, 3200)
        r.append(q / np.sqrt((q ** 2).sum()))
    hum = np.stack([fftconvolve(y[:, i], r[i])[:len(y)] for i in range(2)], -1)
    return y + dose * 2.2 * hum


def petarades(rpm, gaz, graine=8):
    """Retours de flamme au lever de pied, au-dessus de 2 600 tr/min."""
    h = np.random.default_rng(graine)
    n = len(rpm)
    y = np.zeros((n, 2))
    i = 0
    while i < n - FE // 4:
        i += int(h.exponential(.075) * FE) + 500
        if i >= n - FE // 4:
            break
        if gaz[i] < .05 and rpm[i] > 2600:
            t = np.arange(FE // 5) / FE
            p = h.normal(0, 1, len(t)) * np.exp(-t * h.uniform(60, 150))
            p = filtre(p, h.uniform(900, 2600)) * 3 + .8 * np.sin(2 * np.pi * h.uniform(70, 130) * t) * np.exp(-t * 45)
            pan = h.uniform(.3, .7)
            y[i:i + len(t)] += h.uniform(.2, .75) * p[:, None] * [1 - pan, pan]
    return y


def demarreur(n, debut, fin):
    t = np.arange(n) / FE
    m = ((t > debut) & (t < fin)).astype(float)
    m = lent(m, 25)
    ph = 2 * np.pi * np.cumsum((215 + 22 * np.sin(2 * np.pi * 11.5 * t))) / FE
    s = .5 * np.sin(ph) + .35 * np.sin(2 * ph + .4) + .3 * np.sin(5 * ph) + .16 * np.sin(11 * ph)
    s = s * (.65 + .35 * np.sin(2 * np.pi * 11.5 * t)) + .15 * filtre(np.random.default_rng(3).normal(0, 1, n), 3000)
    return np.repeat((s * m * .11)[:, None], 2, 1)


def scene():
    """Démarrage, ralenti, trois coups de gaz, départ arrêté jusqu'à 200 km/h, lever de pied, retour au ralenti, arrêt."""
    P = []           # (temps, régime, gaz)
    a = lambda *q: P.append(q)
    a(0, 0, 0), a(.25, 0, 0), a(.32, 190, 0), a(1.15, 215, 0), a(1.25, 420, .5), a(1.55, 1750, .4), a(1.9, 1500, .05), a(2.8, 820, .08), a(3.3, 700, .10), a(6.4, 700, .10)
    t = 6.4
    for pic in (3300, 4700, 6300):
        d = .20 + pic / 15000
        a(t + .03, 720, .9), a(t + d, pic, 1.), a(t + d + .06, pic * 1.01, 0), a(t + d + .95, 1500, 0), a(t + d + 1.35, 780, .08), a(t + d + 1.7, 700, .10)
        t += d + 1.75
    t += .5
    a(t, 700, .10), a(t + .25, 2400, .7)
    ta, v, r, g, gz = acceleration(55.6)
    t0 = t + .3
    for i in range(0, len(ta), 10):
        a(t0 + ta[i], max(r[i], 2400), gz[i])
    te, rf = t0 + ta[-1], r[-1]
    a(te + .05, rf, 0), a(te + 1.0, rf * .86, 0), a(te + 1.05, rf * .86 * 1.29, 0), a(te + 2.2, 3700, 0), a(te + 2.27, 4650, 0), a(te + 3.7, 2500, 0), a(te + 5.0, 1100, .02)
    a(te + 5.7, 720, .09), a(te + 8.2, 700, .10), a(te + 8.3, 640, 0), a(te + 9.0, 120, 0), a(te + 9.2, 0, 0), a(te + 10.4, 0, 0)
    P = np.array(P)
    T = np.arange(int(P[-1, 0] * FE)) / FE
    rpm = np.interp(T, P[:, 0], P[:, 1])
    gaz = np.interp(T, P[:, 0], P[:, 2])
    h = np.random.default_rng(2)
    flot = lent(h.normal(0, 1, len(T)), 1.6)
    flot = flot / flot.std()
    rpm = np.maximum(lent(rpm, 9) + flot * np.where(rpm > 300, 9, 2), 0)
    gaz = lent(gaz, 14)
    y = moteur(rpm, gaz, sec=True)
    allume = np.interp(T, [0, 1.18, 1.27, P[-1, 0] - 2.15, P[-1, 0] - 1.4], [.10, .10, 1, 1, 0]) * np.clip(rpm / 160, 0, 1)
    y = y * allume[:, None] + petarades(rpm, gaz) * .55 + demarreur(len(T), .28, 1.22)
    i100 = np.argmax(v * 3.6 >= 100)
    infos = dict(zero_a_cent_s=round(float(ta[i100]), 1), zero_a_200_s=round(float(ta[-1]), 1), duree_s=round(float(T[-1]), 1),
                 puissance_max_ch=round(max(couple(q) * q * 2 * np.pi / 60 for q in range(1000, 6500, 50)) / 735.5), couple_max_nm=575, regime_max=ROUPTEUR)
    # trace pour la page web : temps, régime, gaz, vitesse
    vit = np.interp(T, np.concatenate([[t0], t0 + ta, [te + 5.6]]), np.concatenate([[0], v * 3.6, [0]]))
    k = np.arange(0, len(T), FE // 20)
    trace = [[round(float(T[i]), 2), int(rpm[i]), round(float(gaz[i]), 2), int(vit[i])] for i in k]
    return salle(y, .12), infos, trace


def ecrire(nom, y, fe=FE):
    wavfile.write(nom, fe, (np.clip(y, -1, 1) * 32767).astype(np.int16))


def normaliser(y, crete=.93):
    y = y - y.mean(0)
    y = np.stack([filtre(y[:, i], 24, 'high') for i in range(2)], -1)
    s = np.percentile(np.abs(y), 99.7)
    y = y / s
    # légère compression : le ralenti reste audible sur un téléphone
    niv = np.sqrt(lent((y ** 2).mean(1), 3).clip(1e-6))
    y = y * (niv / .35).clip(.12, 4)[:, None] ** -.38
    y = np.tanh(y * 1.1)
    return y / np.abs(y).max() * crete


def boucle(rpm, gaz, cycles, niveau, fe=32000):
    """Boucle sans raccord : nombre entier de cycles, fondue sur elle-même."""
    n = int(round(cycles * 120 / rpm * FE))
    f = int(.12 * FE)
    y = moteur(np.full(FE // 2 + n + f, float(rpm)), np.full(FE // 2 + n + f, gaz), graine=int(rpm), sec=True)[FE // 2:]
    w = np.linspace(0, 1, f)[:, None]
    z = y[:n].copy()
    z[:f] = y[:f] * np.sqrt(w) + y[n:n + f] * np.sqrt(1 - w)
    m = int(round(n * fe / FE))
    z = np.fft.irfft(np.fft.rfft(z, axis=0)[:m // 2 + 1], m, axis=0) * m / n
    return z / np.percentile(np.abs(z), 99.8) * niveau, m


if __name__ == '__main__':
    y, infos, trace = scene()
    y = normaliser(y)
    ecrire(os.path.join(ICI, 'orvane-v8.wav'), y)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(ICI, 'orvane-v8.wav'), '-b:a', '256k', os.path.join(ICI, 'orvane-v8.mp3')], check=True)
    web = os.path.join(ICI, '..', 'web', 'son')
    os.makedirs(web, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', os.path.join(ICI, 'orvane-v8.wav'), '-b:a', '160k', os.path.join(web, 'orvane-v8.mp3')], check=True)
    json.dump(trace, open(os.path.join(web, 'trace.json'), 'w'), separators=(',', ':'))
    d = y[int(.27 * FE):int(1.75 * FE)].mean(1)
    d = np.interp(np.arange(int(len(d) * 2 / 3)) * 1.5, np.arange(len(d)), filtre(d, 12000)) * np.minimum(1, np.arange(int(len(d) * 2 / 3))[::-1] / 6400)
    ecrire(os.path.join(web, 'demarrage.wav'), d / np.abs(d).max() * .8, 32000)
    liste = []
    for rpm, gaz, cyc, niv in ((700, .10, 9, .62), (1500, .45, 16, .68), (2600, .65, 26, .74), (3900, .85, 36, .80), (5200, 1., 48, .84), (6400, 1., 58, .86)):
        z, m = boucle(rpm, gaz, cyc, niv)
        ecrire(os.path.join(web, f'v8-{rpm}.wav'), z, 32000)
        liste.append(rpm)
    json.dump(infos, open(os.path.join(ICI, 'performances.json'), 'w'), ensure_ascii=False, indent=1)
    print(infos, liste)
