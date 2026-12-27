"""The update blizzard: load the data, fit the curves, draw the chart.

    python blizzard.py          prints the fits, writes charts/update-blizzard.svg
    python blizzard.py --jpg    also renders the grainy JPEG (needs playwright, Chromium and pillow)
"""
import csv, sys
from datetime import date
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parent
W, H, M = 1080, 1350, 72
SANS, DISPLAY = "Inter, Helvetica, Arial, sans-serif", "Inter Display, Inter, Helvetica, Arial, sans-serif"

# ---------- data ----------
def rows(name):
    with open(ROOT / "data" / name, newline="") as f:
        return list(csv.DictReader(f))

def npm_yearly():
    """Stable releases from 1 Jan to 25 Dec, so the three years are like for like."""
    years = {"2024": 0, "2025": 0, "2026": 0}
    for x in rows("npm_stable_releases.csv"):
        if x["published_utc"][5:10] <= "12-25":
            years[x["published_utc"][:4]] += 1
    return list(years.values())

def cve_monthly():
    """Complete months only, January 2024 on, all from cve.icu."""
    return np.array([float(x["cves"]) for x in rows("cve_monthly.csv") if x["complete"] == "yes"])

def years(d):
    """Years since 1 January 2024."""
    return (d.toordinal() - date(2024, 1, 1).toordinal()) / 365.25

def versions():
    """Dated running totals for every registry ecosyste.ms indexes: years since 2024, millions."""
    r = rows("package_versions_all_registries.csv")
    return np.array([years(date.fromisoformat(x["date"])) for x in r]), np.array([float(x["versions_millions"]) for x in r])

def versions_year_end():
    """2024 and 2025 lie between published counts, so they are interpolated at a constant growth rate."""
    t, v = versions()
    return [float(np.exp(np.interp(years(date(y, 12, 31)), t, np.log(v)))) for y in (2024, 2025)] + [float(v[-1])]

def fit_exponential(y, t):
    """Least-squares fit of a * exp(b*t). Returns the fitted curve, exp(b) and R2."""
    y, t = np.asarray(y, float), np.asarray(t, float); span = t[-1] - t[0]; best = None
    for growth in (.2, 1, 3):
        s = least_squares(lambda p: (p[0] * np.exp(p[1] * t) - y) / y.mean(), [y.mean() / 2, growth / span],
                          x_scale=[y.mean(), 1 / span], xtol=1e-14, ftol=1e-14, max_nfev=9999)
        if best is None or s.cost < best.cost: best = s
    a, b = best.x; curve = lambda q: a * np.exp(b * np.asarray(q, float))
    return curve, float(np.exp(b)), float(1 - ((curve(t) - y) ** 2).sum() / ((y - y.mean()) ** 2).sum())

def project_monthly(y):
    """Fits months 0..n-1 from January 2024. Returns growth per year, R2 and the sums over 2027 and 2028."""
    curve, month, r2 = fit_exponential(y, np.arange(len(y)))
    return month ** 12, r2, [float(curve(np.arange(m, m + 12)).sum()) for m in (36, 48)]

def project_versions(since=date(2026, 1, 1)):
    """Fits the counts from 2026 on, because growth broke upward that year. A curve through every
    count reads 204M for 27 December 2026, when the index already holds 212M."""
    t, v = versions(); k = t >= years(since)
    curve, year, r2 = fit_exponential(v[k], t[k])
    return year, r2, [float(curve(years(date(y, 12, 31)))) for y in (2027, 2028)]

def costs(share=None):
    """Hours and full-time people per year: writing every fix, and installing `share` percent of them in one organisation."""
    k = {x["key"]: float(x["value"]) for x in rows("cost_inputs.csv")}; share = k["share"] if share is None else share
    cves = [float(x["counted"]) for x in rows("cve_yearly.csv")] + project_monthly(cve_monthly())[2]; out = []
    for year, n in zip(range(2024, 2029), cves):
        hours, updates = n * k["write_hours"], n * share / 100
        out.append({"year": year, "cves": round(n), "hours_to_write": round(hours), "people_to_write": round(hours / k["work_year"]),
                    "dollars_to_write": round(hours * k["hour_rate"]), "updates": round(updates),
                    "people_to_install_median": round(updates * k["install_median"] / k["work_year"], 1),
                    "people_to_install_mean": round(updates * k["install_mean"] / k["work_year"], 1)})
    return out

# ---------- drawing ----------
BLUE, SNOW, DARK, HOT, INK = "#2f6496", "#f1f3f0", "#17110f", "#ff5a36", "#1d4872"
SPLIT, HW, HD = 806, 80, 31; PITCH = (W - 2 * M - 2 * HW) / 4

class Svg:
    def __init__(self): self.o = []
    def text(self, x, y, s, size, fill, weight=400, font=SANS, ls=0, op=1):
        self.o.append(f'<text x="{x:.1f}" y="{y:.1f}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" fill-opacity="{op}" letter-spacing="{ls}">{s}</text>')
    def add(self, s): self.o.append(s)
    def render(self):
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">' + "".join(self.o) + "</svg>"

def ring(cx,base,k,gap,seed):
    """Closed contour k: a drifting superellipse seen obliquely, wavy, mean height k*gap."""
    h=k*gap; a=np.linspace(0,2*np.pi,721)[:-1]; t=h/450
    e=2/(3.4-1.0*min(t*1.6,1)); rot=.10+1.15*t
    X=np.sign(np.cos(a))*abs(np.cos(a))**e; Y=np.sign(np.sin(a))*abs(np.sin(a))**e
    w=.93+.07*np.cos(h/62+seed)
    x=(X*np.cos(rot)-Y*np.sin(rot))*w; y=(X*np.sin(rot)+Y*np.cos(rot))*w
    m=max(1,abs(x).max()); x/=m; y/=max(1,abs(y).max())
    amp=min(9,h*.16)
    wave=amp*(np.sin(2*a+h/48+seed*1.7)*.62+np.sin(3*a-h/70+seed)*.38)
    return cx+x*HW+14*np.sin(h/78+seed)*min(1,h/60)+y*12, base-h-wave+y*HD
def dotted(x,y,step):
    x,y=np.append(x,x[0]),np.append(y,y[0]); d=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]
    n=round(d[-1]/step); q=np.arange(n)*d[-1]/n
    return np.interp(q,d,x),np.interp(q,d,y)
def front(px,py,x,y):
    l,r=np.argmin(x),np.argmax(x); yl,yr=y[l],y[r]
    return py>=yl+(px-x[l])/(x[r]-x[l])*(yr-yl)-.5
def draw(cve, rel):
    s = Svg()
    def stack(cx,base,n,prev,gap,step,r,fg,bg,proj,seed,solid):
        """Painter's order: each layer covers the back of the one below. Contours above the top layer are the drift."""
        rings=[ring(cx,base,k,gap,seed) for k in range(1,n+1)]
        X,Y=rings[-1]; px,py=X.mean()+HW*.42*np.cos(seed*2.1),Y.mean()-30-4*np.sin(seed)
        for u in np.linspace(0,1,9)[1:-1]:
            v=u**.8; rings.append((X+(px-X)*v, Y+(py-Y)*v-9*np.sin(np.pi*u)))
        for i,(x,y) in enumerate(rings):
            dark=i<prev; c=DARK if dark else bg
            s.o.append(f'<polygon points="{" ".join(f"{p:.1f},{q:.1f}" for p,q in zip(x[::5],y[::5]))}" fill="{c}" stroke="{c}" stroke-width="{gap*.9 if dark else gap*.5:.1f}" stroke-linejoin="round"/>')
            a,b=dotted(x,y,step)
            if dark: k=front(a,b,x,y); a,b=a[k],b[k]
            ring_only=i>=solid; col=HOT if dark else fg
            for p,q in zip(a,b):
                s.o.append(f'<circle cx="{p:.1f}" cy="{q:.1f}" r="{r-.1 if ring_only else r}" '+(f'fill="{c}" stroke="{col}" stroke-width="{r*.52:.2f}"/>' if ring_only else f'fill="{col}"/>'))
        return base-min(y.min() for _,y in rings)
    def panel(base,vals,unit,labels,notes,gap,step,r,fg,bg,seed,first=0,solid=0):
        n=[round(v/unit) for v in vals]
        for i in range(5):
            cx=M+HW+i*PITCH; top=stack(cx,base,n[i],n[i-1] if i else round(first/unit),gap,step,r,fg,bg,i>2,seed+i*1.3,solid if solid else (0 if i==4 else n[i-1] if i==3 else 999))
            x0=cx-HW; y=base-top-20
            if notes[i]: s.text(x0,y,notes[i],20,fg,op=.85); y-=29
            s.text(x0-1,y,labels[i],34,fg,500,DISPLAY,-.8); s.text(x0,base+HD+36,2024+i,23,fg,500)
    def head(y,title,key,fg):
        s.text(M,y,title,28,fg,600,DISPLAY,-.3); s.text(M,y+30,key,20,fg,op=.88)
    def key(y,x,fg,dark,open_,t):
        if dark: s.add(f'<rect x="{x}" y="{y-15}" width="34" height="19" rx="9" fill="{DARK}"/>')
        for j in range(4):
            c=f'cx="{x+6.5+j*7}" cy="{y-5.5}"'
            s.add(f'<circle {c} r="2.1" fill="none" stroke="{fg}" stroke-width="1.1"/>' if open_ else f'<circle {c} r="2.2" fill="{HOT if dark else fg}"/>')
        s.text(x+44,y,t,18,fg)
    f = lambda v, k: f"~{round(v / k) * k:,}"
    (cy, cf, _, cp), (ry, rf, _, rp) = cve, rel
    s.add(f'<rect width="{W}" height="{H}" fill="{BLUE}"/><rect y="{SPLIT}" width="{W}" height="{H-SPLIT}" fill="{SNOW}"/>')
    s.text(M - 5, 122, "The update blizzard", 100, SNOW, 300, DISPLAY, -4.2)
    head(180, "CVEs published per year", "One layer = 10,000 CVEs", SNOW)
    key(252, M, SNOW, True, False, "A year earlier"); key(280, M, SNOW, False, False, "Added this year"); key(308, M, SNOW, False, True, "Projected")
    panel(700, cy + cp, 10000, [f"{v:,}" for v in cy] + [f(v, 10000) for v in cp], ["", "", "to 27 Dec", "projected", "projected"], 4.75, 5.6, 1.6, SNOW, BLUE, .4)
    head(858, "Every package release so far, all registries", "One layer = 10 million versions, running total", INK)
    panel(1182, ry + rp, 10, [f"~{ry[0]:.0f}M", f"~{ry[1]:.0f}M", f"{ry[2]:.0f}M"] + [f(v, 10) + "M" for v in rp], ["interpolated", "interpolated", "27 Dec", "projected", "projected"], 3.75, 4.7, 1.3, INK, SNOW, 2.2, first=versions()[1][0], solid=round(ry[2] / 10))
    for i, l in enumerate([f"2027 and 2028 are projected. CVEs: exponential fitted to 35 monthly counts (×{cf:.2f} a year). Releases: fitted to four", f"counts from 2026 (×{rf:.2f} a year). 2024 and 2025 are interpolated. At least 5M of 2026 comes from newly indexed registries.", "The drifts on top are decorative. Sources: cve.icu, ecosyste.ms, nesbitt.io, safeguard.sh."]):
        s.text(M, 1284 + i * 21, l, 15.5, INK)
    return s.render()

def build():
    """Returns {series: (yearly values, growth per year, R2, [2027, 2028])} and the chart as SVG."""
    counted = [int(x["counted"]) for x in rows("cve_yearly.csv")]
    stats = {"CVEs": (counted, *project_monthly(cve_monthly())), "releases (M)": (versions_year_end(), *project_versions())}
    return stats, draw(stats["CVEs"], stats["releases (M)"])

def grain(png, out):
    from PIL import Image
    im = np.asarray(Image.open(png).convert("RGB")).astype(np.int16); r = np.random.default_rng(3)
    n = r.normal(0, 11, im.shape[:2]); n = n * .6 + np.roll(n, 1, 0) * .4 + np.roll(n, 1, 1) * .4
    im = np.clip(im + n[..., None] * np.array([1.0, .95, .85]), 0, 255).astype(np.uint8)
    Image.fromarray(im).save(out, quality=84)

if __name__ == "__main__":
    stats, svg = build(); (ROOT / "charts").mkdir(exist_ok=True)
    for name, (y, g, r2, ahead) in stats.items():
        print(f"{name:14} {[round(v, 1) for v in y]}  growth x{g:.2f} a year  R2 {r2:.3f}  2027 and 2028 {[round(v) for v in ahead]}")
    print("top 1,000 npm packages, stable releases 1 Jan to 25 Dec:", npm_yearly())
    for x in costs(): print(x)
    (ROOT / "charts/update-blizzard.svg").write_text(svg, encoding="utf-8")
    if "--jpg" in sys.argv:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome" if "--chrome" in sys.argv else None); pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
            pg.set_content("<style>body{margin:0}svg{display:block}</style>" + svg); pg.wait_for_timeout(400)
            pg.screenshot(path=str(ROOT / "charts/flat.png")); b.close()
        grain(ROOT / "charts/flat.png", ROOT / "charts/update-blizzard.jpg"); (ROOT / "charts/flat.png").unlink()
