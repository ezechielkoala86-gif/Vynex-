"""Tous les matériaux de la moto (Principled BSDF, exportables en glTF)."""

import bpy
import numpy as np

from outils import MATS, mat


def image_carbone(taille=256, meche=16):
    """Tissage sergé 2x2 généré à la volée (s'exporte avec le modèle)."""
    img = bpy.data.images.new("tissage_carbone", taille, taille, alpha=True)
    y, x = np.mgrid[0:taille, 0:taille]
    i, j = x // meche, y // meche
    chaine = ((i + j) % 4) < 2
    fx, fy = (x % meche) / meche, (y % meche) / meche
    reflet = np.where(chaine, np.sin(np.pi * fx), np.sin(np.pi * fy))
    fibres = np.where(chaine, np.sin(x * 2.4), np.sin(y * 2.4)) * 0.012
    base = np.where(chaine, 0.040, 0.022) + reflet * np.where(chaine, 0.070, 0.038) + fibres
    rgba = np.ones((taille, taille, 4), dtype=np.float32)
    rgba[..., 0] = base
    rgba[..., 1] = base * 1.01
    rgba[..., 2] = base * 1.06
    img.pixels.foreach_set(np.clip(rgba, 0, 1).ravel())
    img.pack()
    return img


def creer():
    mat("peinture_rouge", (0.30, 0.004, 0.008), metal=0.45, rugosite=0.30, vernis=1.0, rug_vernis=0.025)
    mat("peinture_noire", (0.006, 0.006, 0.008), metal=0.3, rugosite=0.22, vernis=1.0)
    mat("filet_blanc", (0.75, 0.74, 0.72), metal=0.2, rugosite=0.25, vernis=1.0)
    mat("cadre", (0.035, 0.036, 0.040), metal=0.85, rugosite=0.36, vernis=0.4)
    mat("alu_brosse", (0.55, 0.56, 0.58), metal=1.0, rugosite=0.34, aniso=0.4)
    mat("alu_poli", (0.78, 0.79, 0.81), metal=1.0, rugosite=0.14)
    mat("acier", (0.36, 0.36, 0.38), metal=1.0, rugosite=0.30)
    mat("acier_noir", (0.06, 0.06, 0.065), metal=1.0, rugosite=0.38)
    mat("chrome", (0.82, 0.83, 0.85), metal=1.0, rugosite=0.045)
    mat("titane", (0.42, 0.37, 0.32), metal=1.0, rugosite=0.28)
    mat("titane_or", (0.55, 0.34, 0.09), metal=1.0, rugosite=0.24)
    mat("titane_violet", (0.22, 0.07, 0.26), metal=1.0, rugosite=0.24)
    mat("titane_bleu", (0.035, 0.12, 0.42), metal=1.0, rugosite=0.24)
    mat("or_anodise", (0.72, 0.43, 0.09), metal=1.0, rugosite=0.24)
    mat("bronze_magnesium", (0.30, 0.17, 0.075), metal=0.95, rugosite=0.38)
    mat("carter", (0.085, 0.087, 0.092), metal=0.85, rugosite=0.46)
    mat("noir_mat", (0.010, 0.010, 0.011), metal=0.0, rugosite=0.52)
    mat("noir_brillant", (0.006, 0.006, 0.007), metal=0.0, rugosite=0.16, vernis=1.0)
    mat("jante", (0.085, 0.088, 0.096), metal=0.90, rugosite=0.22, vernis=0.6)
    mat("ailettes", (0.022, 0.023, 0.026), metal=0.55, rugosite=0.55)
    mat("gomme", (0.011, 0.011, 0.012), metal=0.0, rugosite=0.80)
    mat("caoutchouc", (0.008, 0.008, 0.008), metal=0.0, rugosite=0.66)
    mat("cuir", (0.014, 0.012, 0.011), metal=0.0, rugosite=0.58)
    mat("couture", (0.45, 0.02, 0.02), metal=0.0, rugosite=0.6)
    mat("etrier", (0.48, 0.012, 0.012), metal=0.55, rugosite=0.26, vernis=1.0)
    mat("ressort", (0.68, 0.055, 0.012), metal=0.6, rugosite=0.30, vernis=0.6)
    mat("durite", (0.015, 0.016, 0.018), metal=0.0, rugosite=0.45)
    mat("cable", (0.012, 0.012, 0.012), metal=0.0, rugosite=0.35)
    mat("raccord_rouge", (0.42, 0.015, 0.015), metal=1.0, rugosite=0.25)
    mat("raccord_bleu", (0.02, 0.10, 0.45), metal=1.0, rugosite=0.25)
    mat("verre", (0.85, 0.90, 0.95), rugosite=0.02, transmission=1.0, ior=1.45)
    mat("verre_fume", (0.05, 0.055, 0.065), rugosite=0.03, transmission=0.85, ior=1.45)
    mat("feu_rouge_verre", (0.45, 0.005, 0.005), rugosite=0.06, transmission=0.7)
    mat("reflecteur", (0.92, 0.93, 0.95), metal=1.0, rugosite=0.08)
    mat("led_blanche", (0.9, 0.95, 1.0), emission=(0.72, 0.85, 1.0), force=14.0, rugosite=0.3)
    mat("led_rouge", (0.6, 0.0, 0.0), emission=(1.0, 0.015, 0.006), force=9.0, rugosite=0.3)
    mat("led_ambre", (0.8, 0.3, 0.0), emission=(1.0, 0.38, 0.01), force=3.0, rugosite=0.3)
    mat("explosion", (1.0, 0.35, 0.02), emission=(1.0, 0.33, 0.015), force=38.0, rugosite=1.0)
    mat("plaque", (0.82, 0.82, 0.80), rugosite=0.4)

    carbone = mat("carbone", (0.02, 0.02, 0.022), metal=0.0, rugosite=0.46, vernis=0.30, rug_vernis=0.22, ior=1.30)
    nt = carbone.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image_carbone()
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    return MATS
