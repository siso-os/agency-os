// Offline orthographic clay studio. Model units span [-1, 1]. The camera looks
// down -Z. put(distance, paint) assigns an accent to the nearest solid. Only
// this channel is tinted. The three bytes per sample are brightness, silhouette
// coverage and paint coverage.
#include <algorithm>
#include <cmath>
#include <cstdio>
using namespace std;
struct V {
  double x, y, z;
  V operator+(V a) const { return {x + a.x, y + a.y, z + a.z}; }
  V operator-(V a) const { return {x - a.x, y - a.y, z - a.z}; }
  V operator*(double a) const { return {x * a, y * a, z * a}; }
  double dot(V a) const { return x * a.x + y * a.y + z * a.z; }
  double len() const { return sqrt(dot(*this)); }
  V unit() const { return *this * (1 / len()); }
  V rz(double a) const {
    return {x * cos(a) - y * sin(a), y * cos(a) + x * sin(a), z};
  }
  V rx(double a) const {
    return {x, y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)};
  }
  V ry(double a) const {
    return {x * cos(a) - z * sin(a), y, z * cos(a) + x * sin(a)};
  }
};
double sq(double x) { return x * x; }
double sat(double a) { return min(max(a, 0.), 1.); }
double box(V p, V b, double r) {
  double x = abs(p.x) - b.x + r, y = abs(p.y) - b.y + r, z = abs(p.z) - b.z + r;
  return sqrt(sq(max(x, 0.)) + sq(max(y, 0.)) + sq(max(z, 0.))) +
         min(0., max(x, max(y, z))) - r;
}
double cyl(V p, double rad, double dep, double bevel) {
  double d = sqrt(p.x * p.x + p.y * p.y) - rad + bevel,
         z = abs(p.z) - dep + bevel;
  return sqrt(sq(max(d, 0.)) + sq(max(z, 0.))) + min(0., max(d, z)) - bevel;
}
double line(V p, V a, V b, double r) {
  V u = p - a, v = b - a;
  return (u - v * sat(u.dot(v) / v.dot(v))).len() - r;
}
double smoothMin(double a, double b, double k) {
  double t = sat(.5 + .5 * (b - a) / k);
  return b + (a - b) * t - k * t * (1 - t);
}
double star(V f) {
  double a = remainder(atan2(f.x, f.y), 2 * M_PI / 5);
  V r = {abs(sin(a)) * hypot(f.x, f.y), cos(a) * hypot(f.x, f.y), f.z};
  V v = {.108, .15, 0}, u = {0, .322, 0};
  double l = line({r.x, r.y, 0}, u, v, 0);
  if (r.x * (u.y - v.y) + r.y * v.x < u.y * v.x)
    l = -l;
  return sqrt(sq(max(l, 0.)) + sq(max(abs(f.z) - .019, 0.))) +
         min(0., max(l, abs(f.z) - .019)) - .053;
}
// A ball, a disc lying flat, a solid turned around the y axis, and the shapes
// more than one model is made of.
double ball(V p, double r) { return p.len() - r; }
double disc(V p, double rad, double half, double bevel) {
  return cyl(p.rx(M_PI / 2), rad, half, bevel);
}
double cap(V p, V a, V b, double r) { return line(p, a, b, r); }
double shield(V p, double depth) {
  double side =
      max(hypot(p.x + .38, p.y - .06), hypot(p.x - .38, p.y - .06)) - .82;
  double face = p.y < .06 ? side : max(abs(p.x) - .44, p.y - .50);
  double z = abs(p.z) - depth;
  return sqrt(sq(max(face + .06, 0.)) + sq(max(z + .06, 0.))) +
         min(0., max(face + .06, z + .06)) - .06;
}
double taper(V p, V a, V b, double r1, double r2) {
  V u = p - a, v = b - a;
  double t = sat(u.dot(v) / v.dot(v));
  return ((u - v * t).len() - r1 - (r2 - r1) * t) * .9;
}
int obj;
// Models 17 and up: the things of a working day.
template <class Put> void office(V p, Put out) {
  // How large each stands and where its middle goes, so it sits like the
  // others.
  static const double fit[][3] = {
      {.93, .05, .04}, {.94, -.02, .05},  {.98, 0, .11}, {.98, 0, .07},
      {.95, .06, .11}, {1, 0, -.04},      {1, 0, 0},     {1, 0, 0},
      {1, .1, 0},      {1.02, 0, 0},      {.97, 0, 0},   {.95, 0, .09},
      {.98, 0, 0},     {.93, -.17, -.05}, {1, 0, .03},   {1, .06, .05}};
  const double *f = fit[obj - 17];
  p = (p - V{f[1], f[2], 0}) * (1 / f[0]);
  auto put = [&](double v, double c = 0) { out(v * f[0], c); };
  if (obj == 17) { // calendar-hourglass
    V c = (p - V{-.22, .02, -.18}).ry(-.04);
    put(box(c, {.62, .66, .12}, .09));
    put(box(c - V{0, .49, .03}, {.645, .19, .14}, .08), 1);
    for (int s : {-1, 1})
      put(cap(c, {.31 * s, .57, .15}, {.31 * s, .79, .08}, .066), .45);
    for (int i = 0; i < 3; i++)
      for (int j = 0; j < 2; j++)
        put(box(c - V{-.34 + .25 * i, .1 - .27 * j, .12}, {.08, .08, .05},
                .035),
            .42);
    V h = (p - V{.42, -.24, .34}).ry(.1);
    for (int s : {-1, 1}) {
      put(disc(h - V{0, .57 * s, 0}, .37, .085, .05), 1);
      put(cap(h, {.29 * s, -.52, .05}, {.29 * s, .52, .05}, .043), .7);
    }
    double y = abs(h.y);
    double t = sat((y - .04) / .42);
    double radius = .06 + .22 * sin(t * M_PI * .62);
    double glass = max(hypot(h.x, h.z) - radius, y - .52) * .72;
    put(glass, h.y < -.25 || (h.y > .04 && h.y < .2) ? .92 : 0);
  } else if (obj == 18) { // control-desk
    V q = (p - V{0, -.2, 0}).rx(-.42);
    put(box(q, {.84, .2, .56}, .13));
    put(box(q - V{0, -.17, 0}, {.87, .085, .59}, .06), .9);
    for (int i = 0; i < 2; i++)
      for (int j = 0; j < 2; j++)
        put(box(q - V{-.56 + .34 * i, .21, -.21 + .39 * j}, {.135, .085, .145},
                .06),
            i == j ? 1 : .28);
    V k = q - V{.41, .2, .04};
    put(disc(k, .255, .07, .05), .45);
    put(cap(k, {0, 0, 0}, {.06, .55, -.04}, .075), .2);
    put(ball(k - V{.07, .66, -.05}, .2), 1);
  } else if (obj == 19) { // filing-cabinet
    p = p.ry(-.06);
    put(box(p - V{0, -.12, -.06}, {.55, .73, .43}, .09));
    for (int i = 0; i < 2; i++) {
      V q = p - V{0, -.53 + .42 * i, .37};
      put(box(q, {.465, .18, .075}, .048), .12);
      put(box(q - V{0, .02, .085}, {.19, .052, .048}, .045), 1);
    }
    V o = p - V{0, .25, .57};
    put(box(o - V{0, -.01, -.02}, {.465, .17, .16}, .05), .12);
    put(box(o - V{0, -.01, .15}, {.19, .052, .048}, .045), 1);
    put(box(o - V{-.13, .24, -.06}, {.28, .19, .04}, .038), 1);
    put(box(o - V{-.27, .42, -.06}, {.12, .08, .04}, .035), 1);
    put(box(o - V{.12, .19, .05}, {.27, .16, .038}, .036), .5);
  } else if (obj == 20) { // headset-calendar
    V c = p - V{0, -.2, 0};
    put(box(c, {.49, .55, .17}, .1));
    put(box(c - V{0, .34, .03}, {.505, .16, .19}, .075), 1);
    for (int i = 0; i < 3; i++)
      for (int j = 0; j < 2; j++)
        put(box(c - V{-.24 + .24 * i, -.02 - .26 * j, .175}, {.082, .082, .045},
                .035),
            i == 1 && j == 0 ? 1 : .32);
    V q = p - V{0, -.02, 0};
    q.x = abs(q.x);
    put(max(hypot(hypot(q.x, q.y) - .73, q.z) - .072, -q.y - .1), .95);
    V ear = (q - V{.69, -.22, .02}).ry(M_PI / 2);
    put(cyl(ear - V{0, 0, -.03}, .27, .15, .11), 1);
    put(cyl(ear - V{0, 0, .13}, .19, .06, .045), .12);
    put(cap(p, {.74, -.38, .1}, {.6, -.7, .33}, .048), .5);
    put(cap(p, {.6, -.7, .33}, {.25, -.76, .4}, .048), .5);
    put(box(p - V{.2, -.76, .41}, {.14, .085, .085}, .08), 1);
  } else if (obj == 21) { // ledger-coins
    V b = (p - V{-.1, .1, -.1}).rx(-.62);
    for (int s : {-1, 1}) {
      V half = (b - V{.39 * s, 0, 0}).ry(0).rz(-.09 * s);
      put(box(half - V{0, -.085, 0}, {.42, .07, .65}, .055), 1);
      put(box(half - V{-.015 * s, .045, 0}, {.375, .09, .59}, .06));
      for (int j = 0; j < 3; j++)
        put(cap(half, {-.2, .14, -.33 + .25 * j}, {.2, .14, -.33 + .25 * j},
                .038),
            .5);
    }
    put(cap(b, {0, -.06, -.62}, {0, -.06, .64}, .065), .9);
    for (int i = 0; i < 3; i++) {
      V q = p - V{.56 + (i == 1 ? .035 : 0), -.66 + .17 * i, .48};
      put(disc(q, .3, .073, .035), i % 2 ? .2 : .96);
    }
    put(disc(p - V{.56, -.245, .48}, .18, .03, .02), .1);
  } else if (obj == 22) { // recap-phone
    V f = (p - V{-.3, .02, -.1}).rz(-.09);
    put(box(f, {.45, .83, .12}, .12), 1);
    put(box(f - V{0, 0, .1}, {.37, .7, .045}, .04), .06);
    put(box(f - V{0, .63, .15}, {.13, .034, .025}, .024), .9);
    V c = (p - V{.29, -.14, .29}).rz(.07);
    put(box(c, {.52, .43, .075}, .07));
    put(box(c - V{0, .25, .07}, {.4, .075, .045}, .044), 1);
    for (int j = 0; j < 2; j++) {
      put(ball(c - V{-.33, .0 - .23 * j, .085}, .067), 1);
      put(cap(c, {-.15, .0 - .23 * j, .075}, {.33 - .1 * j, .0 - .23 * j, .075},
              .046),
          .45);
    }
  } else if (obj == 23) { // server-stack
    p = p.ry(-.08);
    for (int j = -1; j <= 1; j++) {
      V q = p - V{0, .5 * j, 0};
      put(box(q, {.72, .205, .45}, .1), j == 1 ? .0 : j == 0 ? .96 : .0);
      for (int i = 0; i < 2; i++)
        put(ball(q - V{-.48 + .21 * i, 0, .455}, .066), j == 0 ? 0 : 1);
      put(box(q - V{.27, 0, .45}, {.3, .045, .035}, .032), j == 0 ? .08 : .46);
      if (j < 1)
        put(box(q - V{0, .25, 0}, {.55, .09, .33}, .03), .45);
    }
  } else if (obj == 24) { // toolkit-box
    V q = p - V{0, -.42, 0};
    put(box(q, {.8, .35, .42}, .11), 1);
    put(box(q - V{0, .32, 0}, {.835, .085, .455}, .06));
    put(box(q - V{0, .05, .43}, {.15, .17, .045}, .04), .05);
    for (int s : {-1, 1})
      put(cap(p, {.68 * s, -.04, -.04}, {.6 * s, .74, -.04}, .07), .5);
    put(cap(p, {-.6, .74, -.04}, {.6, .74, -.04}, .095), 1);
    V a = (p - V{-.3, .2, .06}).rz(.2).ry(.55);
    put(box(a, {.235, .26, .235}, .06));
    V b = (p - V{.2, .21, .04}).rz(-.1);
    put(disc(b, .2, .29, .06), .5);
    put(ball(p - V{.5, .1, .12}, .17), .97);
  } else if (obj == 25) { // vault-shield
    V f = p - V{-.14, .05, -.22};
    put(box(f - V{-.34, .58, -.05}, {.33, .17, .09}, .065), .55);
    put(box(f, {.73, .61, .13}, .09), .55);
    put(box(f - V{.03, .06, .11}, {.64, .53, .07}, .05), .04);
    put(box(f - V{0, -.11, .2}, {.74, .52, .085}, .07));
    V s = p - V{.28, -.17, .28};
    put(shield(s * 1.02, .12) / 1.02, 1);
    put(ball(s - V{0, .09, .12}, .125), .0);
    put(box(s - V{0, -.11, .12}, {.055, .16, .06}, .04), .0);
  } else if (obj == 26) { // voice-mic
    p = p.ry(.12);
    V h = p - V{0, .3, 0};
    double head = cap(h, {0, -.16, 0}, {0, .24, 0}, .36);
    for (int j = 0; j < 2; j++)
      head = max(head,
                 -(hypot(hypot(h.x, h.z) - .365, h.y - .09 - .18 * j) - .042));
    put(head, 1);
    put(disc(h - V{0, -.12, 0}, .385, .075, .035), 0);
    V y = p - V{0, .16, 0};
    put(max(hypot(hypot(y.x, y.y) - .49, y.z) - .07, y.y + .02), .2);
    put(cap(p, {0, -.33, 0}, {0, -.68, 0}, .09), .2);
    put(disc(p - V{0, -.74, 0}, .42, .095, .065), 1);
    V w = p - V{0, .32, 0};
    w.x = abs(w.x);
    put(max(hypot(hypot(w.x, w.y) - .62, w.z) - .06, abs(w.y) - w.x * .62), .9);
    put(max(hypot(hypot(w.x, w.y) - .83, w.z) - .06, abs(w.y) - w.x * .55), .5);
  } else if (obj == 27) { // window-stack
    for (int i = 0; i < 3; i++) {
      V q = p - V{.19 - .19 * i, .2 - .2 * i, -.42 + .42 * i};
      put(box(q, {.66, .5, .07}, .062), i == 2 ? .0 : i == 1 ? .48 : .92);
      if (i == 2) {
        put(box(q - V{0, .36, .045}, {.665, .145, .062}, .055), 1);
        for (int k = 0; k < 3; k++)
          put(ball(q - V{-.48 + .165 * k, .36, .115}, .05), 0);
        put(box(q - V{-.3, -.12, .075}, {.23, .24, .04}, .038), .55);
        for (int k = 0; k < 2; k++)
          put(cap(q, {.09, .0 - .22 * k, .075}, {.47, .0 - .22 * k, .075},
                  .055),
              .3);
      }
    }
  } else if (obj == 28) { // speech-bubbles
    V a = p - V{-.2, .25, -.16};
    put(smoothMin(box(a, {.69, .5, .14}, .135),
                  taper(a, {-.34, -.34, 0}, {-.62, -.76, 0}, .17, .04), .06),
        1);
    V b = p - V{.24, -.27, .2};
    put(smoothMin(box(b, {.63, .41, .14}, .135),
                  taper(b, {.3, -.27, 0}, {.56, -.64, 0}, .16, .04), .06));
    for (int i = -1; i <= 1; i++)
      put(ball(b - V{.27 * i, 0, .13}, .092), i == 1 ? 1 : i == 0 ? .75 : .5);
  } else if (obj == 29) { // checklist-board
    p = p.rz(.05);
    put(box(p - V{0, -.07, -.05}, {.66, .82, .1}, .085), 1);
    put(box(p - V{0, -.11, .06}, {.555, .69, .055}, .04));
    put(box(p - V{0, .7, .09}, {.29, .12, .1}, .07), .45);
    put(cyl(p - V{0, .82, .06}, .12, .08, .045), .45);
    for (int j = 0; j < 3; j++) {
      double y = .29 - .37 * j;
      if (j < 2) {
        put(cap(p, {-.4, y, .14}, {-.31, y - .09, .14}, .052), 1);
        put(cap(p, {-.31, y - .09, .14}, {-.13, y + .11, .14}, .052), 1);
      } else
        put(box(p - V{-.27, y, .115}, {.105, .105, .04}, .035), .5);
      put(cap(p, {.05, y, .12}, {.38, y, .12}, .05), .42);
    }
  } else if (obj == 30) { // megaphone
    V q = (p - V{0, .08, 0}).rz(-.27).ry(.42);
    double t = sat((q.x + .52) / 1.12);
    double r = .2 + .39 * t * (.45 + .55 * t);
    double rr = hypot(q.y, q.z);
    double horn = max(rr - r, max(q.x - .6, -.52 - q.x)) * .8;
    horn = max(horn, -max(rr - (r - .09), .28 - q.x));
    put(horn, 0);
    V m = (q - V{.6, 0, 0}).ry(M_PI / 2);
    put(hypot(hypot(m.x, m.y) - .56, m.z) - .085, 1);
    put(ball((q - V{.3, 0, 0}), .14), .5);
    put(cyl((q - V{-.58, 0, 0}).ry(M_PI / 2), .255, .13, .08), 1);
    put(cap(q, {-.3, -.18, 0}, {-.17, -.66, 0}, .115), 1);
    put(cap(q, {.77, .34, .1}, {.95, .46, .1}, .06), .9);
    put(cap(q, {.82, 0, .1}, {1.03, 0, .1}, .06), .9);
    put(cap(q, {.77, -.34, .1}, {.95, -.46, .1}, .06), .9);
  } else if (obj == 31) { // star-folder
    V f = p - V{0, -.08, -.08};
    put(box(f - V{-.43, .53, -.05}, {.37, .2, .09}, .07), 1);
    put(box(f, {.82, .6, .13}, .095), 1);
    put(box(f - V{.04, .12, .11}, {.69, .52, .06}, .04), .02);
    V c = (f - V{0, -.11, .25}).rx(.06);
    put(box(c, {.83, .52, .09}, .08));
    put(star((c - V{0, -.01, .11}) * .86) / .86, 1);
  } else if (obj == 32) { // wallet-coins
    for (V q : {p - V{-.22, .35, -.14}, p - V{.28, .39, -.04}}) {
      put(cyl(q, .34, .075, .035), .03);
      put(cyl(q - V{0, 0, .065}, .24, .04, .03), .2);
    }
    V w = p - V{0, -.2, .06};
    put(box(w, {.8, .52, .22}, .14), 1);
    put(box(w - V{0, .36, .02}, {.76, .045, .225}, .03), .55);
    put(box(w - V{.5, -.02, .18}, {.36, .19, .1}, .09), .62);
    put(ball(w - V{.38, -.02, .29}, .09), 0);
    V c = p - V{-.47, -.51, .46};
    put(cyl(c, .33, .075, .035), 0);
    put(max(cyl(c - V{0, 0, .065}, .26, .04, .025),
            -cyl(c - V{0, 0, .065}, .19, .2, .02)),
        .1);
    put(star((c - V{0, 0, .07}) * 1.9) / 1.9, 1);
  }
}
double mapd(V p, double &color) {
  double d = 10;
  auto put = [&](double v, double c = 0) {
    if (v < d)
      d = v, color = c;
  };
  p = p.rx(-.21).ry(-.28);
  if (obj == 0) { // parcel
    p = p.ry(-.18).rx(-.09);
    put(box(p, {.62, .54, .52}, .1));
    put(box(p - V{0, .345, 0}, {.65, .2, .55}, .085));
    put(box(p - V{0, .34, 0}, {.138, .225, .568}, .052), 1);
    put(box(p - V{0, -.16, 0}, {.131, .38, .537}, .054), .95);
    put(box(p - V{-.35, -.27, .525}, {.147, .088, .018}, .018), .35);
  } else if (obj == 1) { // report-bars
    put(box(p - V{0, -.65, 0}, {.86, .09, .32}, .087));
    for (int i = 0; i < 3; i++) {
      double h = .24 + .214 * i;
      put(box(p - V{.5 * (i - 1), h - .57, 0}, {.209, h, .22}, .09),
          i == 0   ? .16
          : i == 1 ? .55
                   : 1);
    }
  } else if (obj == 2) { // invitation
    p = p.rz(.07);
    put(box(p - V{0, -.10, 0}, {.82, .535, .19}, .134), .08);
    put(box(p - V{0, .05, .175}, {.693, .43, .054}, .054));
    put(box(p - V{0, .19, .205}, {.55, .47, .069}, .067));
    V h = p - V{0, -.06, .31};
    h.x = abs(h.x);
    put(box(p - V{0, -.29, .174}, {.812, .37, .095}, .094), .57);
    put(line(h, {.0, -.22, 0}, {.725, .229, 0}, .084), .85);
    put(cyl(h - V{0, -.193, .076}, .168, .066, .048), 1);
  } else if (obj == 3) { // first-key
    p = p.ry(.09).rz(-.79);
    V q = p - V{-.42, 0, 0};
    put(max(cyl(q, .435, .14, .064), -cyl(q, .189, .3, .08)), 1);
    put(box(p - V{.396, 0, 0}, {.516, .121, .121}, .076));
    put(box(p - V{.795, -.12, 0}, {.114, .21, .117}, .064));
    put(box(p - V{.484, -.094, 0}, {.086, .17, .112}, .063));
  } else if (obj == 4) { // star-medal
    p = p.ry(.08).rx(.10);
    V q = p - V{0, -.204, .11};
    for (int s : {-1, 1})
      put(box((p - V{.286 * s, .41, -.03}).rz(-s * .469), {.208, .45, .079},
              .073),
          s == 1 ? .65 : 1);
    put(cyl(q, .61, .143, .079));
    put(cyl(q - V{0, 0, .142}, .49, .045, .04), .27);
    put(star(q - V{0, 0, .206}), 1);
  } else if (obj == 5) { // gift
    put(box(p - V{0, -.16, 0}, {.69, .49, .51}, .11));
    put(box(p - V{0, .208, 0}, {.728, .14, .544}, .07));
    put(box(p - V{0, -.14, 0}, {.108, .519, .557}, .05), 1);
    put(box(p - V{0, .305, 0}, {.729, .062, .106}, .049), .9);
    V r = p - V{0, .526, 0};
    r.x = abs(r.x);
    V t = (r - V{.235, .052, 0}).rz(-.44);
    t.x *= .71;
    put(max(cyl(t, .208, .105, .04), -cyl(t, .094, .24, .04)), 1);
    put((r - V{0, -.05, .02}).len() - .154, .74);
  } else if (obj == 6) { // trophy-cup
    p = p.ry(.095);
    V h = p;
    h.x = abs(h.x);
    V u = h - V{.49, .325, 0};
    u.y *= .88;
    put(hypot(hypot(u.x, u.y) - .291, u.z) - .071, .55);
    V q = (p - V{0, .344, 0}).rx(M_PI / 2);
    double bowl;
    // Round underside with a broad open lip.

    bowl = max(cyl(q, .506, .426, .315),
               -cyl(q - V{0, 0, .225}, .383, .405, .198));
    put(bowl, 1);
    put(hypot(hypot(p.x, p.z) - .46, p.y - .613) - .064, .91);
    put(cyl((p - V{0, -.307, 0}).rx(M_PI / 2), .132, .273, .052), .62);
    put(cyl((p - V{0, -.51, 0}).rx(M_PI / 2), .282, .1, .075), .97);
    put(box(p - V{0, -.659, 0}, {.431, .137, .319}, .068), .28);
    put(box(p - V{0, -.657, .324}, {.261, .071, .025}, .024), 1);
    put(star((p - V{0, .339, .492}) * 1.65) / 1.65);
  } else if (obj == 7) { // flame
    p = p.ry(.135);
    // Swept, tapering tongues fused with a soft union.
    auto tongue = [](V p, double bend) {
      double t = sat((p.y + .24) / 1.1);
      t = t * t * (2 - t);
      double cx = -bend * t * t + .28 * sin(t * M_PI);
      double radius = .575 * pow(max(0., 1 - t), .66);
      V q = {p.x - cx, p.y + .24 - 1.1 * t, p.z * 1.28};
      return (q.len() - radius) * .46;
    };
    double a = tongue(p, .172);
    double b = tongue((p - V{-.352, -.131, .01}).rz(-.15) * 1.75, .15) / 1.75;
    put(smoothMin(a, b, .075), .86);
    put(tongue((p - V{.01, -.365, .346}).rz(.08) * 2.08, .225) / 2.08);
  } else if (obj == 8) { // rising-sun
    p = p.ry(.12).rx(.1);
    p.y += .19;
    put(max(cyl(p, .512, .164, .145), -p.y - .075), 1);
    for (int j = -3; j <= 3; j++) {
      V r = p.rz(j * .479);
      put(line(r, {0, .671, 0}, {0, .842, 0}, .067), .86);
    }
    put(box(p - V{0, -.077, .064}, {.89, .066, .182}, .063));
    put(box(p - V{.002, -.282, .065}, {.55, .058, .136}, .055), .4);
  } else if (obj == 9) { // rest-moon
    p = p.ry(.09).rz(.25);
    V moon = p - V{-.02, .045, 0};
    double shell = cyl(moon, .715, .163, .127);
    V hole = moon - V{.278, .335, 0};
    put(-smoothMin(-shell, cyl(hole, .61, .5, .03), .125), .34);
    put(star((p - V{.393, .357, .035}) * 1.36) / 1.36, 1);
    put(star((p - V{.104, .017, .141}) * 3.3) / 3.3, .95);
  } else if (obj == 10) { // rocket
    p = p.rz(.63).ry(.09);
    V h = p;
    h.x = abs(h.x);
    V f = (h - V{.349, -.327, 0}).rz(.38);
    put(box(f, {.154, .292, .103}, .098), .98);
    V q = p - V{0, .133, 0};
    q.y *= .49;
    double ship = max(q.len() - .356, -p.y - .38);
    put(ship, p.y > .548 ? .9 : .035);
    put(cyl(p - V{0, .155, .317}, .193, .076, .046), .58);
    put(cyl(p - V{0, .155, .385}, .126, .051, .043), 1);
    put(cyl((p - V{0, -.416, 0}).rx(M_PI * .5), .235, .077, .054), .69);
    V jet = p - V{0, -.669, 0};
    jet.y *= .632;
    put(jet.len() - .132, .9);
  } else if (obj == 11) { // five-stars
    p = p.ry(.16).rx(.115);
    put(box(p, {.914, .358, .125}, .119), .16);
    for (int j = -2; j <= 2; j++) {
      V q = (p - V{.346 * j, 0, .165}) * 2.25;
      put(star(q) / 2.25, 1);
    }
  } else if (obj == 12) { // target
    p = p.ry(.105).rx(.132);
    V q = p - V{-.078, -.061, 0};
    for (int i = 0; i < 4; i++)
      put(cyl(q - V{0, 0, .034 * i}, .73 - .182 * i, .115, .042),
          i % 2 ? .95 : 0);
    V dart = (q - V{0, 0, .243}).rz(-.745);
    put(line(dart, {0, 0, 0}, {0, 1.094, .41}, .046), .47);
    dart.x = abs(dart.x);
    put(box((dart - V{.076, .911, .336}).rz(.52), {.077, .173, .043}, .04), 1);
  } else if (obj == 13) { // headset
    p = p.ry(.097);
    V q = p - V{0, .082, 0};
    q.x = abs(q.x);
    put(max(hypot(hypot(q.x, q.y) - .689, q.z) - .085, -q.y - .281), .9);
    V ear = (q - V{.625, -.311, 0}).rz(.10).ry(M_PI / 2);
    put(cyl(ear, .308, .133, .092), .22);
    put(cyl(ear - V{0, 0, -.128}, .278, .093, .076), .89);
    put(line(p, {.724, -.347, .105}, {.581, -.66, .306}, .043), .72);
    put(line(p, {.581, -.66, .306}, {.127, -.668, .356}, .044), .72);
    put(box(p - V{.093, -.67, .365}, {.164, .082, .081}, .078), 1);
  } else if (obj == 14) { // stacked-books
    for (int j = -1; j <= 1; j++) {
      V q = (p - V{.043 * j, j * .376, 0}).ry(j == 0 ? .36 : -.1);
      put(box(q - V{.042, 0, -.011}, {.62, .128, .411}, .041));
      double paint = j == 0 ? .42 : .96;
      put(box(q - V{-.607, 0, 0}, {.102, .184, .466}, .091), paint);
      q.y = abs(q.y);
      put(box(q - V{0, .151, 0}, {.702, .036, .466}, .035), paint);
    }
  } else if (obj == 15) { // laurel
    p = p.ry(.144).rx(.15);
    p.x = abs(p.x);
    double angle = atan2(p.x, -p.y);
    put(max(hypot(hypot(p.x, p.y) - .676, p.z) - .036, p.y - .58), .71);
    for (int j = 0; j < 6; j++) {
      V branch = p.rz(-(.259 + j * .421)) - V{0, -.679, 0};
      for (int side : {-1, 1}) {
        V leaf = (branch - V{.053, .103 * side, .013}).rz(-side * .794);
        leaf.x *= .471;
        leaf.z *= 1.2;
        put(leaf.len() - .087, side == 1 ? .49 : .96);
      }
    }
    put(star(p * 1.14) / 1.14);
  } else if (obj == 16) { // handshake
    p = p.ry(.196).rx(.133);
    for (int side : {-1, 1}) {
      V hand = p;
      hand.x *= side;
      hand = hand.rz(-.395);
      put(box(hand - V{.754, -.12, 0}, {.165, .326, .199}, .066),
          side == 1 ? .98 : .61);
      put(box(hand - V{.58, -.12, 0}, {.069, .294, .18}, .048), .15);
      put(box(hand - V{.28, -.12, 0}, {.312, .241, .147}, .126), .045);
    }
    put(box(p.rz(.55) - V{.055, -.146, .032}, {.345, .228, .147}, .118));
    for (int j = 0; j < 4; j++) {
      V q = p.rz(.55) - V{-.218 + .125 * j, -.335, .143};
      put(box(q, {.064, .114, .076}, .059), .089);
    }
    put(line(p, {-.34, .084, .122}, {-.09, .211, .122}, .095));
    put(line(p, {.169, .19, .148}, {.013, .185, .148}, .099), .075);
    put(line(p, {.013, .185, .148}, {-.112, .061, .154}, .094), .075);
  } else if (obj == -1) { // trophy-block: BLOCK and its plate in
                          // bos/src/awards/turning-clay.ts, moved to the middle
    put(smoothMin(box(p - V{0, .01, 0}, {.76, .29, .4}, .035),
                  box(p - V{0, -.25, 0}, {.82, .05, .46}, .03), .05),
        1);
  } else {
    office(p, put);
  }
  return d;
}
double scene(V p) {
  double c;
  return mapd(p, c);
}
int main(int argc, char **argv) {
  if (argc != 2)
    return 1;
  const int w = 480;
  obj = atoi(argv[1]);
  {
    for (int y = 0; y < w; y++)
      for (int x = 0; x < w; x++) {
        V p = {(x - w * .5 + .5) * 2 / w, (w * .5 - .5 - y) * 2 / w, 1.4};
        double c = 0, d = 1;
        for (int i = 0; i < 80 && p.z > -1.3; i++) {
          d = mapd(p, c);
          if (d < .0004)
            break;
          p.z -= d;
        }
        unsigned char b[3] = {0, 0, 0};
        if (d < .0004) {
          V a = {.002, 0, 0}, u = {0, .002, 0}, v = {0, 0, .002};
          V n = V{scene(p + a) - scene(p - a), scene(p + u) - scene(p - u),
                  scene(p + v) - scene(p - v)}
                    .unit();
          V light = V{-.63, .93, .75}.unit();
          double ao = 0, shadow = 1;
          for (double t : {.02, .052, .12, .26, .46}) {
            ao += sat(1 - scene(p + n * t) / t);
            shadow =
                min(shadow, sat(scene(p + n * .008 + light * t) * 2.2 / t));
          }
          double l = 166 + 59 * n.dot(light) + 10 * n.y + 18 * n.z;
          double val = (l - 14 * (1 - shadow) - 5 * c) * (1 - .115 * ao);
          b[0] = clamp(val, 40., 252.);
          b[1] = 255;
          b[2] = 255 * c;
        }
        fwrite(b, 1, 3, stdout);
      }
    fflush(stdout);
  }
}
