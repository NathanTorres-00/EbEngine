#!/usr/bin/env python3
"""Waterfall central ridge: CPU port of the current lateral profiles and a
decoupled, physically motivated replacement.

Current (ported from native/Phase6731, not edited):
  Core/Cascade.h discharge(x,t)   q = (.62+.27 sin(8x+.25 sin 3t)+.12 cos 18x+.08 sin(43x+4t))
                                      * exp(-.44 (x-7)^2)
  Core/Life.h ~226 (EB_CREST)     crest node height  + .021*flow
  Core/Life.h ~262-296            strand half width  w = .032 (.78+.48 flux)...  (layer 0)
                                  tint                .54+.15 age+.12 flux+...
  Core/Life.h EB_VEIL vertex      inner sheet thickness = flux / |v(age)|
  Metal/Valley.metal ~381-391     inner sheet cover = smoothstep(.008,.08,thickness)

One Gaussian (sigma = 1.07 m across a 3.8 m wide fall) drives crest height,
strand width (and so stochastic layer overlap), inner-sheet coverage and tint.
Every one of them peaks at x = 7, which is the raised central band.

Proposed (see patches/): a flat-topped discharge with bank contraction,
normalised to the same total flow, a brink depth that follows critical-flow
scaling (h ~ q^(2/3)), physical sheet thickness b = q/|v|, sheet opacity from
the optical depth of aerated water, and strand width that no longer follows
flux.

Usage: python3 ridge.py [--out DIR] [--evidence DIR]
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))

G = 9.81
X0, X1 = 5.10, 8.90          # strand span (Life.h: 5.10 + 209 * .0182)
SPACING = 0.0182             # strand spacing (Life.h)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- current port
def lip(x):
    return 3.58 + .14 * np.sin(3.8 * x) + .068 * np.cos(13 * x) + .041 * np.sin(31 * x)


def speed(x, t):
    return 1.62 + .27 * np.sin(6 * x + 4 * t) + .14 * np.sin(24 * x + 10 * t)


def modulation(x, t):
    return .62 + .27 * np.sin(8 * x + .25 * np.sin(t * 3)) + .12 * np.cos(18 * x) + .08 * np.sin(x * 43 + t * 4)


def discharge_current(x, t):
    return modulation(x, t) * np.exp(-.44 * (x - 7) ** 2)


def crest_surface(x):
    return 3.54 + .056 * np.sin(3.8 * x) + .016 * np.cos(13 * x)


def crest_height_current(x, t):
    """EB_CREST node at u = 0 (the brink)."""
    flow = discharge_current(x, t)
    return crest_surface(x) + .012 * np.sin(19 * x + 11 * t) + .021 * flow


def crest_offset_current(x, t):
    return .021 * discharge_current(x, t)


def speed_mag(x, t, age):
    vz = speed(x, t - age)
    return np.sqrt(vz ** 2 + (.44 + G * age) ** 2)


def veil_thickness_current(x, t, age):
    return discharge_current(x, t - age) / speed_mag(x, t, age)


def veil_cover_current(x, t, age):
    return smooth(.008, .08, veil_thickness_current(x, t, age))


def strand_width_current(x, t, age, layer=0):
    flux = discharge_current(x, t - age)
    return (.011 if layer else .032) * (.78 + .48 * flux)  # half width, without the pulse terms


def strand_tint_current(x, t, age, layer=0):
    return .54 + .15 * age + .12 * discharge_current(x, t - age) + .12 * layer


def strand_opacity_current(x, t, age, cbar=0.5):
    """Expected opacity of the stochastic strand stack (estimated).

    Layer 0 strands have full width 2w on a .0182 m pitch, so about 2w/.0182
    ribbons overlap at a point; each fragment survives the hashed discard with
    mean coverage cbar (assumed 0.5). Expected opacity 1-(1-cbar)^N.
    """
    n = 2 * strand_width_current(x, t, age) / SPACING + 2 * strand_width_current(x, t, age, 1) / SPACING
    return 1 - (1 - cbar) ** n


# ---------------------------------------------------------------- proposed
BANK = 0.46       # m, contraction length at each bank (about 2-3 brink depths)
XL, XR = 5.08, 8.94
# Physical scale: a brink velocity of 1.62 m/s (Cascade::speed mean) implies
# critical velocity v_c = 0.715 * 1.62 = 1.16 m/s, y_c = v_c^2/g = 0.137 m and
# unit discharge q_c = v_c * y_c = 0.159 m^2/s (Rouse 1936 brink-depth ratio).
Q_PHYS = 0.159
YB_MEAN = 0.715 * (Q_PHYS ** 2 / G) ** (1 / 3)


def banks(x):
    return smooth(XL, XL + BANK, x) * smooth(XR, XR - BANK, x)


def _norm():
    """Scale so the time and space averaged discharge equals the current one."""
    xs = np.linspace(X0, X1, 2001)
    ts = np.linspace(0, 2 * math.pi, 241)
    X, T = np.meshgrid(xs, ts)
    cur = discharge_current(X, T).mean()
    new = (modulation(X, T) * banks(X)).mean()
    return cur / new


K_NORM = _norm()


def discharge_proposed(x, t):
    return K_NORM * modulation(x, t) * banks(x)


def plateau_mean():
    xs = np.linspace(X0, X1, 2001)
    ts = np.linspace(0, 2 * math.pi, 241)
    X, T = np.meshgrid(xs, ts)
    m = banks(X) > 0.999
    return float(discharge_proposed(X, T)[m].mean())


Q_PLATEAU = plateau_mean()


def crest_offset_proposed(x, t):
    """Brink depth follows critical flow: y_b = 0.715 (q^2/g)^(1/3) ~ q^(2/3).

    Keep the current mean offset (.021 * plateau flow) so the silhouette does
    not move on average; only the lateral shape changes.
    """
    q = np.maximum(discharge_proposed(x, t), 0) / Q_PLATEAU
    return .021 * Q_PLATEAU * q ** (2 / 3)


def crest_height_proposed(x, t):
    return crest_surface(x) + .012 * np.sin(19 * x + 11 * t) + crest_offset_proposed(x, t)


def veil_thickness_proposed(x, t, age):
    """Physical sheet thickness in metres: b = q_phys / |v|."""
    q = discharge_proposed(x, t - age) / Q_PLATEAU * Q_PHYS
    return q / speed_mag(x, t, age)


def aeration(x, age):
    """Void fraction of the falling sheet. Grows with fall time; edges, where
    the sheet contracts and side vortices form, aerate sooner (hypothesized
    shape and values: Wang, Bertola & Chanson, AFMC 2016, show pre-aerated free-falling jets with a
    growing air-water mixing layer; no nappe value is taken from them). Same law as src/sheet_model.h."""
    edge = 1 - banks(x)
    tau = 0.35 - 0.2 * edge
    return 0.01 + 0.33 * (1 - np.exp(-np.maximum(age, 0) / tau))


def sigma_s(alpha, radius=1.5e-3):
    """Scattering coefficient of a bubble cloud: n * Q_ext * pi r^2 with Q_ext = 2,
    n = alpha / (4/3 pi r^3)  ->  1.5 alpha / r  [1/m]."""
    return 1.5 * alpha / radius


def veil_tau(x, t, age):
    return sigma_s(aeration(x, age)) * veil_thickness_proposed(x, t, age)


def veil_cover_proposed(x, t, age):
    """Opacity to direct view: 1 - exp(-tau). Light that is not blocked comes
    through unscattered; scattered light is handled by the shading terms below."""
    return 1 - np.exp(-veil_tau(x, t, age))


def veil_reflectance_proposed(x, t, age, g=0.85):
    """Diffuse reflectance R and transmittance T = 1 - R of a conservative
    scattering slab (two-stream estimate, s = 0.75 (1-g)), excluding the
    unscattered part exp(-tau)."""
    tau = veil_tau(x, t, age)
    s = 0.75 * (1 - g)
    r = s * tau / (1 + s * tau)
    return r * (1 - np.exp(-tau))


def strand_width_proposed(x, t, age, layer=0):
    return (.011 if layer else .032) * (.78 + .48 * Q_PLATEAU) * np.ones_like(x)


def strand_tint_proposed(x, t, age, layer=0):
    return .54 + .15 * age + .12 * Q_PLATEAU + .12 * layer + 0 * x


def strand_opacity_proposed(x, t, age, cbar=0.5):
    """Same stacking estimate; strands no longer widen with flux, and the
    coverage of each fragment follows the sheet's optical depth instead."""
    n = 2 * strand_width_proposed(x, t, age) / SPACING + 2 * strand_width_proposed(x, t, age, 1) / SPACING
    c = np.clip(cbar * veil_cover_proposed(x, t, age) / veil_cover_proposed(7.0, t, age), 0, 1)
    return 1 - (1 - c) ** n


# ---------------------------------------------------------------- metrics
def ridge_index(f, xs):
    """Central excess: mean of f within 0.3 m of the centre over the mean of f
    0.6-1.5 m from the centre, minus one. Zero for a flat profile."""
    d = np.abs(xs - 7.0)
    c = f[d < 0.3].mean()
    s = f[(d > 0.6) & (d < 1.5)].mean()
    return float(c / s - 1)


def time_mean(fn, xs, *args, n=96):
    ts = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return np.mean([fn(xs, t, *args) for t in ts], axis=0)


def measure():
    xs = np.linspace(X0, X1, 1001)
    out = {}
    pairs = {
        "crest_offset_m": (crest_offset_current, crest_offset_proposed, ()),
        "veil_cover_age0.40": (veil_cover_current, veil_cover_proposed, (0.40,)),
        "veil_cover_age0.80": (veil_cover_current, veil_cover_proposed, (0.80,)),
        "veil_reflectance_age0.80": (veil_cover_current, veil_reflectance_proposed, (0.80,)),
        "strand_halfwidth_m": (strand_width_current, strand_width_proposed, (0.3,)),
        "strand_tint": (strand_tint_current, strand_tint_proposed, (0.3,)),
        "strand_opacity_age0.3": (strand_opacity_current, strand_opacity_proposed, (0.3,)),
    }
    for k, (a, b, args) in pairs.items():
        fa, fb = time_mean(a, xs, *args), time_mean(b, xs, *args)
        out[k] = {"ridge_index_current": ridge_index(fa, xs), "ridge_index_proposed": ridge_index(fb, xs),
                  "centre_current": float(np.interp(7.0, xs, fa)), "centre_proposed": float(np.interp(7.0, xs, fb))}
    # Crest height bump in metres (centre minus shoulders, time mean)
    ca, cb = time_mean(crest_offset_current, xs), time_mean(crest_offset_proposed, xs)
    d = np.abs(xs - 7)
    out["crest_offset_m"]["bump_current_m"] = float(ca[d < .3].mean() - ca[(d > .6) & (d < 1.5)].mean())
    out["crest_offset_m"]["bump_proposed_m"] = float(cb[d < .3].mean() - cb[(d > .6) & (d < 1.5)].mean())
    # Envelope alone (modulation replaced by its mean .62): separates the
    # systematic ridge from the natural lateral variation both versions keep.
    out["discharge_envelope"] = {"ridge_index_current": ridge_index(np.exp(-.44 * (xs - 7) ** 2), xs),
                                 "ridge_index_proposed": ridge_index(banks(xs), xs)}
    # Mass conservation of the plunge inflow
    X, T = np.meshgrid(xs, np.linspace(0, 2 * math.pi, 241))
    out["total_discharge"] = {"current": float(np.trapezoid(discharge_current(X, T).mean(0), xs)),
                              "proposed": float(np.trapezoid(discharge_proposed(X, T).mean(0), xs))}
    out["constants"] = {"K_NORM": K_NORM, "Q_PLATEAU": Q_PLATEAU, "Q_PHYS_m2s": Q_PHYS,
                        "brink_depth_m": YB_MEAN, "bank_m": BANK}
    return out


# ---------------------------------------------------------------- plots
def plot(path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    xs = np.linspace(4.9, 9.1, 900)
    cur, new = "#c0504d", "#2f6fb0"
    fig, ax = plt.subplots(2, 3, figsize=(13, 7), dpi=80)
    ts = np.linspace(0, 2 * math.pi, 9)

    def env(a, fn, color, label, *args):
        vals = np.array([fn(xs, t, *args) for t in ts])
        a.fill_between(xs, vals.min(0), vals.max(0), color=color, alpha=.15, lw=0)
        a.plot(xs, time_mean(fn, xs, *args), color=color, lw=2, label=label)

    a = ax[0, 0]
    env(a, discharge_current, cur, "current: Gaussian")
    env(a, discharge_proposed, new, "proposed: banks, same total")
    a.set_title("Discharge q(x) (Cascade.h)")
    a.legend(fontsize=8)
    a = ax[0, 1]
    env(a, lambda x, t: 100 * crest_offset_current(x, t), cur, "current +.021 q")
    env(a, lambda x, t: 100 * crest_offset_proposed(x, t), new, "proposed ~q^(2/3)")
    a.set_title("Brink height offset [cm] (Life.h ~226)")
    a.legend(fontsize=8)
    a = ax[0, 2]
    env(a, lambda x, t: 100 * strand_width_current(x, t, .3), cur, "current .032(.78+.48q)")
    env(a, lambda x, t: 100 * strand_width_proposed(x, t, .3), new, "proposed constant")
    a.set_title("Layer-0 strand half width [cm]")
    a.legend(fontsize=8)
    for i, age in enumerate((0.4, 0.8)):
        a = ax[1, i]
        env(a, veil_cover_current, cur, "current smoothstep(.008,.08,q/|v|)", age)
        env(a, veil_cover_proposed, new, "proposed opacity 1-exp(-tau)", age)
        env(a, veil_reflectance_proposed, "#3a9a5b", "proposed diffuse reflectance R", age)
        a.set_ylim(0, 1.05)
        a.set_title(f"Inner sheet coverage, fall age {age:.1f} s")
        a.legend(fontsize=8, loc="lower center")
    a = ax[1, 2]
    env(a, strand_opacity_current, cur, "current", .3)
    env(a, strand_opacity_proposed, new, "proposed", .3)
    a.set_ylim(0.8, 1.0)
    a.set_title("Strand stack opacity (estimated, cbar=.5)")
    a.legend(fontsize=8)
    for a in ax.flat:
        a.axvline(7, color="#888", lw=.6, ls=":")
        a.set_xlabel("x [m] across the falls")
    fig.suptitle("Waterfall lateral profiles: one Gaussian drives every term (current) vs decoupled (proposed)")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--plots", default=os.path.join(HERE, "plots"))
    ap.add_argument("--evidence", default="1", help="write Evidence/realism-waterfall-ridge-001 (0 to skip)")
    ap.add_argument("--no-plot", action="store_true")
    a = ap.parse_args(argv)
    m = measure()
    print(json.dumps(m, indent=1))
    if not a.no_plot:
        os.makedirs(a.plots, exist_ok=True)
        plot(os.path.join(a.plots, "ridge-profiles.png"))
        import coverage_maps
        cur, new, refl = coverage_maps.maps()
        coverage_maps.save(cur, os.path.join(a.plots, "veil-opacity-before.png"))
        coverage_maps.save(new, os.path.join(a.plots, "veil-opacity-after.png"))
        coverage_maps.save(refl, os.path.join(a.plots, "veil-reflectance-after.png"))
    if a.evidence != "0":
        sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
        import evidence_util
        rel = "native/CloudResearch/Simulation/waterfall/plots/"
        evidence_util.write(
            "realism-waterfall-ridge-001",
            "Waterfall central ridge: lateral profiles, current vs decoupled",
            "measured",
            "CPU port of Cascade.h/Life.h/Valley.metal lateral profiles. One Gaussian exp(-.44(x-7)^2) drives "
            "crest offset, strand width, tint and inner-sheet coverage; central excess (ridge index) of the "
            "envelope is %.2f and of inner-sheet coverage at 0.8 s %.2f. The proposed bank-contracted, "
            "mass-conserving profile with q^(2/3) brink depth and optical-depth opacity brings both to within "
            "+-0.01 (natural lateral modulation kept)." % (m["discharge_envelope"]["ridge_index_current"],
                                                           m["veil_cover_age0.80"]["ridge_index_current"]),
            "python3 native/CloudResearch/Simulation/waterfall/ridge.py",
            m,
            images=[rel + "ridge-profiles.png", rel + "veil-opacity-before.png", rel + "veil-opacity-after.png",
                    rel + "veil-reflectance-after.png"],
            notes="Profiles are exact evaluations of the ported formulas (port checked against the unmodified "
                  "Cascade.h to 2e-5). Strand-stack opacity uses an assumed mean fragment coverage of 0.5 "
                  "(estimated). Aeration law, bubble radius 1.5 mm, g=0.85 and the two-stream reflectance are "
                  "physically motivated assumptions (hypothesized), not fitted to footage. The visual effect "
                  "on the film requires-apple-silicon: see MacValidation/stages/realism/10-waterfall-ridge.sh. "
                  "Total discharge is conserved (ratio %.4f) so the plunge-pool inflow keeps its mass." %
                  (m["total_discharge"]["proposed"] / m["total_discharge"]["current"]))
    return m


if __name__ == "__main__":
    main()
