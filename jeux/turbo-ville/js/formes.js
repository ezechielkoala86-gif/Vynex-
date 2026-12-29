// Fabrique de formes. Toutes les pièces fixes d'un même matériau sont fondues en un
// seul objet 3D : le jeu reste fluide sur un téléphone modeste.
'use strict';

(function () {
  const T = window.THREE;
  const plat = (g) => (g.index ? g.toNonIndexed() : g);
  const GEO = {
    boite: plat(new T.BoxGeometry(1, 1, 1)),
    cylindre: plat(new T.CylinderGeometry(0.5, 0.5, 1, 10)),
    cone: plat(new T.ConeGeometry(0.5, 1, 8)),
    boule: plat(new T.IcosahedronGeometry(0.5, 0)),
  };
  const v = new T.Vector3();
  const pos = new T.Vector3();
  const taille = new T.Vector3();
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const nm = new T.Matrix3();
  const c = new T.Color();

  class Lot {
    constructor() {
      this.p = [];
      this.n = [];
      this.c = [];
      this.u = [];
    }

    forme(geo, x, y, z, sx, sy, sz, couleur, ry = 0, rx = 0, rz = 0) {
      e.set(rx, ry, rz, 'YXZ');
      q.setFromEuler(e);
      m.compose(pos.set(x, y, z), q, taille.set(sx, sy, sz));
      nm.getNormalMatrix(m);
      c.set(couleur);
      const P = geo.attributes.position;
      const N = geo.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        this.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        this.n.push(v.x, v.y, v.z);
        this.c.push(c.r, c.g, c.b);
        this.u.push(0, 0);
      }
      return this;
    }

    boite(x, y, z, sx, sy, sz, couleur, ry, rx, rz) {
      return this.forme(GEO.boite, x, y, z, sx, sy, sz, couleur, ry, rx, rz);
    }
    cylindre(x, y, z, d, h, couleur, ry, rx, rz) {
      return this.forme(GEO.cylindre, x, y, z, d, h, d, couleur, ry, rx, rz);
    }
    cone(x, y, z, d, h, couleur) {
      return this.forme(GEO.cone, x, y, z, d, h, d, couleur);
    }
    boule(x, y, z, sx, sy, sz, couleur, ry) {
      return this.forme(GEO.boule, x, y, z, sx, sy, sz, couleur, ry);
    }

    // Triangle donné dans le sens antihoraire vu de l'extérieur.
    tri(a, b, d, couleur, uv) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
      v.set(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx).normalize();
      c.set(couleur);
      [a, b, d].forEach((s, i) => {
        this.p.push(s[0], s[1], s[2]);
        this.n.push(v.x, v.y, v.z);
        this.c.push(c.r, c.g, c.b);
        this.u.push(uv ? uv[i][0] : 0, uv ? uv[i][1] : 0);
      });
      return this;
    }

    quad(a, b, d, f, couleur, uv) {
      this.tri(a, b, d, couleur, uv && [uv[0], uv[1], uv[2]]);
      return this.tri(a, d, f, couleur, uv && [uv[0], uv[2], uv[3]]);
    }

    // Bloc à six faces. Coins dans l'ordre : (-x,-z) (+x,-z) (+x,+z) (-x,+z).
    bloc(b, h, couleur) {
      this.quad(b[0], b[1], b[2], b[3], couleur);
      this.quad(h[0], h[3], h[2], h[1], couleur);
      this.quad(b[3], b[2], h[2], h[3], couleur);
      this.quad(b[1], b[0], h[0], h[1], couleur);
      this.quad(b[2], b[1], h[1], h[2], couleur);
      return this.quad(b[0], b[3], h[3], h[0], couleur);
    }

    // Bloc dont le dessus peut être plus petit et décalé (capot, habitacle, toit).
    trapeze(x, y, z, l0, p0, l1, p1, h, dz, couleur) {
      const coins = (l, p, hy, cz) => [
        [x - l / 2, hy, cz - p / 2],
        [x + l / 2, hy, cz - p / 2],
        [x + l / 2, hy, cz + p / 2],
        [x - l / 2, hy, cz + p / 2],
      ];
      return this.bloc(coins(l0, p0, y, z), coins(l1, p1, y + h, z + dz), couleur);
    }

    // Recopie un autre lot à une position et une orientation données.
    ajouter(autre, x, y, z, ry = 0) {
      const s = Math.sin(ry), k = Math.cos(ry);
      for (let i = 0; i < autre.p.length; i += 3) {
        const px = autre.p[i], pz = autre.p[i + 2];
        const nx = autre.n[i], nz = autre.n[i + 2];
        this.p.push(x + px * k + pz * s, y + autre.p[i + 1], z - px * s + pz * k);
        this.n.push(nx * k + nz * s, autre.n[i + 1], -nx * s + nz * k);
      }
      this.c = this.c.concat(autre.c);
      this.u = this.u.concat(autre.u);
      return this;
    }

    objet(materiau) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
      return new T.Mesh(g, materiau);
    }
  }

  // Image dessinée par le code, utilisée comme texture.
  TV.texture = (w, h, dessiner) => {
    const toile = document.createElement('canvas');
    toile.width = w;
    toile.height = h;
    dessiner(toile.getContext('2d'), w, h);
    return new T.CanvasTexture(toile);
  };

  TV.Lot = Lot;
  TV.matPlein = new T.MeshLambertMaterial({ vertexColors: true });
})();
