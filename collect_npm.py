"""Refresh data/npm_stable_releases.csv from the npm registry (standard library only)."""
import concurrent.futures as cf, csv, json, re, urllib.parse, urllib.request

def fetch(name):
    url = "https://registry.npmjs.org/" + urllib.parse.quote(name, safe="@")
    for attempt in range(3):
        try:
            return name, json.load(urllib.request.urlopen(url, timeout=90)).get("time", {})
        except Exception as err:
            last = err
    raise RuntimeError(f"{name}: {last}")

if __name__ == "__main__":
    names = open("data/npm_packages.txt").read().split()
    with cf.ThreadPoolExecutor(12) as pool, open("data/npm_stable_releases.csv", "w", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["package", "version", "published_utc"])
        for name, times in pool.map(fetch, names):
            for version, ts in sorted(times.items(), key=lambda kv: kv[1]):
                if re.fullmatch(r"\d+\.\d+\.\d+", version) and "2024" <= ts[:4] <= "2026":
                    out.writerow([name, version, ts[:19] + "Z"])
