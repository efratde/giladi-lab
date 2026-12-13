#!/usr/bin/env python3
"""Refresh the site's data files.

1. People and News: read from the lab's Google Sheet (tabs "People" and "News")
   when the SHEET_ID environment variable is set; otherwise from data/*.csv.
2. Publications: pulled from OpenAlex for the PI (lab list) and for every person
   with an ORCID or OpenAlex ID (their personal list, including papers without the PI).

Runs in GitHub Actions weekly (see .github/workflows/update.yml); safe to run locally.
"""
import csv, io, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
MAILTO = "itushgi@bgu.ac.il"  # polite-pool contact for OpenAlex
PI_ID = "itamar-giladi"
KEEP_TYPES = {"article", "review", "book-chapter", "book", "letter", "preprint"}


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": f"giladi-lab-site (mailto:{MAILTO})"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


# ---------- People & News ----------
def read_table(name):
    sheet = os.environ.get("SHEET_ID", "").strip()
    if sheet:
        url = (f"https://docs.google.com/spreadsheets/d/{sheet}/gviz/tq?tqx=out:csv&sheet="
               + urllib.parse.quote(name))
        try:
            text = get(url)
            rows = list(csv.DictReader(io.StringIO(text)))
            if rows:
                # keep a local copy so the repo always has the latest snapshot
                with open(os.path.join(DATA, f"{name.lower()}.csv"), "w", newline="", encoding="utf-8") as f:
                    w = csv.DictWriter(f, fieldnames=rows[0].keys())
                    w.writeheader(); w.writerows(rows)
                print(f"[sheet] {name}: {len(rows)} rows")
                return rows
        except Exception as e:  # noqa: BLE001
            print(f"[sheet] could not read {name} ({e}); using local CSV", file=sys.stderr)
    with open(os.path.join(DATA, f"{name.lower()}.csv"), encoding="utf-8") as f:
        return list(csv.DictReader(f))


def clean(s):
    return (s or "").strip()


def build_people():
    rows = read_table("People")
    people = []
    for r in rows:
        r = {k.strip().lower(): clean(v) for k, v in r.items() if k}
        if not r.get("name"):
            continue
        if not r.get("id"):
            r["id"] = re.sub(r"[^a-z0-9]+", "-", r["name"].lower()).strip("-")
        try:
            r["order"] = float(r.get("order") or 99)
        except ValueError:
            r["order"] = 99
        r["status"] = (r.get("status") or "current").lower()
        r["orcid"] = re.sub(r"^https?://orcid.org/", "", r.get("orcid", ""))
        r["openalex"] = r.get("openalex", "").split("/")[-1]
        people.append(r)
    people.sort(key=lambda p: (p["status"] != "current", p["order"], p["name"]))
    return people


def build_news():
    rows = read_table("News")
    news = [{k.strip().lower(): clean(v) for k, v in r.items() if k} for r in rows]
    news = [n for n in news if n.get("title")]
    news.sort(key=lambda n: n.get("date", ""), reverse=True)
    return news


# ---------- Publications ----------
def norm_title(t):
    return re.sub(r"[^a-z0-9]", "", re.sub(r"<[^>]+>", "", (t or "").lower()))[:120]


def work_record(w):
    loc = w.get("primary_location") or {}
    src = loc.get("source") or {}
    doi = (w.get("doi") or "").replace("https://doi.org/", "")
    oa = (w.get("open_access") or {}).get("oa_url")
    authors = [a["author"]["display_name"] for a in w.get("authorships", []) if a.get("author")]
    biblio = w.get("biblio") or {}
    title = w.get("display_name") or w.get("title") or ""
    title = re.sub(r"<(?!/?i>)[^>]+>", "", title)  # keep only <i> tags
    return {
        "title": title,
        "year": w.get("publication_year"),
        "authors": authors,
        "venue": src.get("display_name") or "",
        "volume": biblio.get("volume") or "",
        "pages": "-".join(x for x in [biblio.get("first_page"), biblio.get("last_page")] if x),
        "doi": doi,
        "url": f"https://doi.org/{doi}" if doi else (loc.get("landing_page_url") or w.get("id")),
        "oa_url": oa or "",
        "type": w.get("type") or "",
        "cited_by": w.get("cited_by_count", 0),
        "openalex": w.get("id", "").split("/")[-1],
        "date": w.get("publication_date") or "",
    }


def load_excludes():
    path = os.path.join(DATA, "publications_exclude.txt")
    if not os.path.exists(path):
        return set()
    lines = [l.strip() for l in open(path, encoding="utf-8") if l.strip() and not l.startswith("#")]
    return {norm_title(l) for l in lines} | {l for l in lines if re.fullmatch(r"W\d+", l)}


EXCLUDE = None


def fetch_works(person):
    global EXCLUDE
    if EXCLUDE is None:
        EXCLUDE = load_excludes()
    if person.get("orcid"):
        flt = f"author.orcid:{person['orcid']}"
    elif person.get("openalex"):
        flt = f"author.id:{person['openalex']}"
    else:
        return None
    out, cursor = [], "*"
    while cursor:
        url = ("https://api.openalex.org/works?per_page=200&cursor=" + urllib.parse.quote(cursor)
               + "&filter=" + urllib.parse.quote(flt) + f"&mailto={MAILTO}")
        d = json.loads(get(url))
        out += d.get("results", [])
        cursor = d.get("meta", {}).get("next_cursor")
        if not d.get("results"):
            break
    recs, seen = [], {}
    for w in out:
        if (w.get("type") or "") not in KEEP_TYPES or w.get("is_retracted"):
            continue
        r = work_record(w)
        if not r["title"] or not r["year"]:
            continue
        key = norm_title(r["title"])
        if key in EXCLUDE or r["openalex"] in EXCLUDE:
            continue
        # collapse duplicates (preprint + article): keep the non-preprint / with DOI / most cited
        if key in seen:
            old = seen[key]
            better = (old["type"] == "preprint" and r["type"] != "preprint") or (not old["doi"] and r["doi"])
            if better:
                recs[recs.index(old)] = r; seen[key] = r
            continue
        seen[key] = r; recs.append(r)
    recs.sort(key=lambda r: (-(r["year"] or 0), r["title"]))
    return recs


def merge_manual(pubs):
    path = os.path.join(DATA, "publications_manual.json")
    if not os.path.exists(path):
        return pubs
    manual = json.load(open(path, encoding="utf-8"))
    have = {norm_title(p["title"]) for p in pubs}
    have_doi = {p["doi"].lower() for p in pubs if p["doi"]}
    for m in manual:
        if norm_title(m["title"]) in have or (m.get("doi") and m["doi"].lower() in have_doi):
            continue
        m.setdefault("authors", []); m.setdefault("venue", ""); m.setdefault("doi", "")
        m.setdefault("url", ""); m.setdefault("oa_url", ""); m.setdefault("type", "article")
        m.setdefault("cited_by", 0); m["manual"] = True
        pubs.append(m)
    pubs.sort(key=lambda r: (-(r["year"] or 0), r["title"]))
    return pubs


def write_auto_news(works, since="2024-01-01"):
    """Every lab paper published since `since` becomes a news item automatically."""
    items = []
    for w in works:
        d = w.get("date") or ""
        if d < since or w.get("type") == "preprint":
            continue
        items.append({"date": d, "title": "New paper: " + re.sub(r"<[^>]+>", "", w["title"]),
                      "text": ", ".join(a for a in w["authors"][:3]) + (" et al." if len(w["authors"]) > 3 else "") + f" · {w['venue']}",
                      "link": w["url"], "auto": True})
    json.dump(items, open(os.path.join(DATA, "news_auto.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def main():
    people = build_people()
    news = build_news()
    json.dump(people, open(os.path.join(DATA, "people.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(news, open(os.path.join(DATA, "news.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    os.makedirs(os.path.join(DATA, "people_pubs"), exist_ok=True)
    for p in people:
        try:
            works = fetch_works(p)
        except Exception as e:  # noqa: BLE001
            print(f"[openalex] {p['name']}: failed ({e}); keeping previous file", file=sys.stderr)
            continue
        if works is None:
            continue
        if p["id"] == PI_ID:
            works = merge_manual(works)
            write_auto_news(works)
            json.dump(works, open(os.path.join(DATA, "publications.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        json.dump(works, open(os.path.join(DATA, "people_pubs", f"{p['id']}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"[openalex] {p['name']}: {len(works)} works")
        time.sleep(0.3)

    json.dump({"updated": time.strftime("%Y-%m-%d")}, open(os.path.join(DATA, "meta.json"), "w"))


if __name__ == "__main__":
    main()
