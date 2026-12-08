"""Pull the diagrams and their detail out of the EasyFiling infrastructure map page.

The map page (an HTML file built elsewhere) is the source of truth. This script copies each of its
diagrams into the console as an SVG file, and writes a list of clickable regions ("spots") with the
detail that belongs to each one: the text in the box, the matching row of the page's tables, links
to the place where that part is managed, and the names the console uses to find its live resource.

Run it again whenever the map page changes:

    python3 scripts/extract_architecture.py path/to/index.html
"""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "frontend" / "src" / "architecture"

FIGS = {
    "map": "Infrastructure map",
    "lanes": "Deploy lanes",
    "roadmap": "Roadmap",
    "noise": "Noise clearing",
    "staging": "Staging as code",
    "regions": "Regions",
    "practices": "Practices",
}

AWS = "https://{r}.console.aws.amazon.com"
GRAFANA = "https://sanjay.easyfiling.com"
GH = "https://github.com/EasyFiling-Inc"


# ---------- reading the page ----------


def text_of(fragment: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def tables(page: str) -> list[tuple[list[str], list[list[str]]]]:
    """Every <table> on the page as (header cells, body rows)."""
    out = []
    for t in re.findall(r"<table[^>]*>(.*?)</table>", page, re.S):
        head = [text_of(c) for c in re.findall(r"<th[^>]*>(.*?)</th>", t, re.S)]
        rows = []
        for tr in re.findall(r"<tbody>(.*?)</tbody>", t, re.S)[0:1]:
            for row in re.findall(r"<tr[^>]*>(.*?)</tr>", tr, re.S):
                rows.append([text_of(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)])
        out.append((head, rows))
    return out


def table_with(page: str, first_header: str, second: str | None = None):
    for head, rows in tables(page):
        if head and head[0] == first_header and (second is None or (len(head) > 1 and head[1] == second)):
            return head, rows
    raise SystemExit(f"table '{first_header}' not found")


def list_items(page: str, section_id: str) -> list[str]:
    m = re.search(rf'id="{section_id}".*?<(?:ol|ul)[^>]*>(.*?)</(?:ol|ul)>', page, re.S)
    return [text_of(li) for li in re.findall(r"<li[^>]*>(.*?)</li>", m.group(1), re.S)] if m else []


def parse_svg(svg: str):
    """Rects, texts and numbered circles of one diagram, in document order."""
    rects, texts, badges = [], [], []
    for m in re.finditer(r"<text\b([^>]*)>(.*?)</text>|<(rect|circle)\b([^>]*)>", svg, re.S):
        if m.group(3):
            tag, attrs, inner = m.group(3), m.group(4), None
        else:
            tag, attrs, inner = "text", m.group(1), m.group(2)
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        if tag == "rect" and "width" in a:
            rects.append(
                {k: float(a[k]) for k in ("x", "y", "width", "height")} | {"cls": a.get("class", "")}
            )
        elif tag == "text":
            texts.append(
                {
                    "x": float(a["x"]),
                    "y": float(a["y"]),
                    "cls": a.get("class", ""),
                    "t": html.unescape(inner or ""),
                }
            )
        elif tag == "circle" and "nb" in a.get("class", ""):
            badges.append({"x": float(a["cx"]), "y": float(a["cy"]), "r": float(a["r"])})
    return rects, texts, badges


def inside(t, r, pad=0.0) -> bool:
    return r["x"] - pad <= t["x"] <= r["x"] + r["width"] + pad and r["y"] <= t["y"] <= r["y"] + r["height"]


def words(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2}


def best_row(title: str, rows: list[list[str]], min_score: int = 1):
    tw = words(title)
    scored = sorted(((len(tw & words(r[0])), i) for i, r in enumerate(rows)), reverse=True)
    if scored and scored[0][0] >= min_score:
        return rows[scored[0][1]]
    return None


# ---------- links per part ----------


def ec2_links(instance: str, region: str) -> list[dict]:
    base = AWS.format(r=region)
    return [
        {
            "label": "EC2 console",
            "href": f"{base}/ec2/home?region={region}#InstanceDetails:instanceId={instance}",
        },
        {
            "label": "Session Manager",
            "href": f"{base}/systems-manager/session-manager/{instance}?region={region}",
        },
    ]


SERVICE_LINKS = {
    "Cloudflare": [{"label": "Cloudflare dashboard", "href": "https://dash.cloudflare.com/"}],
    "RDS": [
        {
            "label": "RDS console",
            "href": f"{AWS.format(r='us-east-1')}/rds/home?region=us-east-1#database:id=easyfiling-prod",
        }
    ],
    "SQS": [
        {"label": "SQS console", "href": f"{AWS.format(r='us-east-1')}/sqs/v3/home?region=us-east-1#/queues"}
    ],
    "S3": [{"label": "S3 console", "href": "https://s3.console.aws.amazon.com/s3/buckets?region=us-east-1"}],
    "ECR": [
        {
            "label": "ECR console",
            "href": f"{AWS.format(r='ap-south-1')}/ecr/private-registry/repositories?region=ap-south-1",
        }
    ],
    "Lightsail": [
        {"label": "Lightsail console", "href": "https://lightsail.aws.amazon.com/ls/webapp/home/instances"}
    ],
    "Monitoring": [
        {"label": "Grafana", "href": GRAFANA},
        {"label": "Grafana alert rules", "href": f"{GRAFANA}/alerting/list"},
        {"label": "Uptime Kuma", "href": "https://uptime.easyfiling.com"},
    ],
    "GitHub": [{"label": "GitHub org", "href": GH}],
    "Secrets": [
        {
            "label": "Secrets Manager",
            "href": f"{AWS.format(r='us-east-1')}/secretsmanager/listsecrets?region=us-east-1",
        }
    ],
    "SSM": [
        {
            "label": "SSM documents",
            "href": f"{AWS.format(r='us-east-1')}/systems-manager/documents?region=us-east-1",
        }
    ],
    "Actions": [{"label": "GitHub Actions (org)", "href": f"{GH}/repositories"}],
}

OUTSIDE = {
    "GitHub": GH,
    "ZeptoMail": "https://mailadmin.zeptomail.com/",
    "Stripe · Plaid": "https://dashboard.stripe.com/",
    "Neon Postgres": "https://console.neon.tech/",
    "Google Workspace": "https://admin.google.com/",
    "Crisp": "https://status.easyfiling.com",
    "Google Cloud": "https://console.cloud.google.com/",
}

# Names the console's collectors give each part, so the page can show its live state and actions.
LIVE = {
    "EasyFilingNew": ["EasyFilingNew", "ef-app-prod-01", "i-0f92302a5d772156b"],
    "ef-app-old-prod": ["ef-app-OLD", "ef-app-old-prod", "i-06c182dcb726bffe0"],
    "ef-beta-01": ["ef-beta-01", "betaserver", "i-0e24d2b1e2ff3e468"],
    "ECR-ECS Tutorial": ["ECR-ECS Tutorial", "i-0ccb68c55a40335cc"],
    "infrawatch": ["infrawatch"],
    "RDS easyfiling-prod": ["easyfiling-prod"],
    "SQS": ["easyfiling-formation-worker-prod", "dead-letter-queue"],
}


def live_for(title: str) -> list[str]:
    for key, names in LIVE.items():
        if key.lower() in title.lower():
            return names
    return []


# ---------- spots per diagram ----------


def spot(fig, sid, r, title, *, kind="box", lines=(), facts=(), links=(), live=(), note=""):
    return {
        "id": f"{fig}:{sid}",
        "fig": fig,
        "kind": kind,
        "x": round(r["x"], 1),
        "y": round(r["y"], 1),
        "w": round(r["width"], 1),
        "h": round(r["height"], 1),
        "title": title,
        "lines": [line for line in lines if line and line != title],
        "facts": [list(f) for f in facts if f[1]],
        "links": list(links),
        "live": list(live),
        "note": note,
    }


def boxes(rects):
    return [r for r in rects if re.search(r"\bsv\b", r["cls"])]


def box_texts(r, texts):
    return [t for t in texts if inside(t, r)]


def map_spots(svg, page):
    rects, texts, badges = parse_svg(svg)
    _, servers = table_with(page, "Name (AWS)")
    host_head, hosts = table_with(page, "Hostname")
    flows = list_items(page, "flows")
    out = []

    for i, r in enumerate(boxes(rects)):
        ts = box_texts(r, texts)
        if not ts:
            continue
        title = ts[0]["t"]
        # A server box lists its hostnames as rows; those get their own spots, so keep only the header here.
        rows_in = [p for p in rects if p["cls"].startswith("pl") and p["width"] == 50 and inside(p, r)]
        served = [
            t["t"]
            for t in ts
            if any(
                p["y"] - 2 <= t["y"] <= p["y"] + 14 and t["x"] > p["x"] + 50 and "st" not in t["cls"].split()
                for p in rows_in
            )
        ]
        top = min((p["y"] for p in rows_in), default=None)
        lines = [t["t"] for t in ts if top is None or t["y"] < top or "nt" in t["cls"].split()]
        facts, links = [], []
        m = re.search(r"\b(i-[0-9a-f]{8,})\b", " ".join(lines))
        region = "ap-south-1" if "ap-south-1" in " ".join(lines) else "us-east-1"
        if m:
            links += ec2_links(m.group(1), region)
        row = next((s for s in servers if title.split(" · ")[0].strip("'EC2 ").lower() in s[0].lower()), None)
        if row is None:
            row = next((s for s in servers if s[0].split(" ")[0].lower() in title.lower()), None)
        if row:
            facts = [
                ("Product", row[1]),
                ("Zone", row[2]),
                ("Instance", row[3]),
                ("Public IP", row[4]),
                ("Private IP", row[5]),
                ("Access", row[6]),
                ("Role", row[7]),
            ]
        if served:
            facts.append(("Serves", " · ".join(served)))
        for key, ls in SERVICE_LINKS.items():
            if (
                title.startswith(key)
                or (key == "RDS" and "RDS" in title)
                or (key == "Lightsail" and "Lightsail" in " ".join(lines[:3]))
            ):
                links += ls
        if "infrawatch" in title:
            links += SERVICE_LINKS["Monitoring"]
        if "Other managed" in title:
            links += SERVICE_LINKS["Secrets"] + SERVICE_LINKS["SSM"]
        if title in OUTSIDE:
            links.append({"label": f"Open {title}", "href": OUTSIDE[title]})
        if title.startswith("Who reaches"):
            links += [
                {"label": "easyfiling.com", "href": "https://easyfiling.com"},
                {"label": "app.easyfiling.com", "href": "https://app.easyfiling.com"},
            ]
        if "staging" in title.lower():
            links.append({"label": "Plan: staging as code", "href": "#staging", "internal": True})
        out.append(
            spot("map", f"box{i}", r, title, lines=lines, facts=facts, links=links, live=live_for(title))
        )

    # One spot per hostname row: the PROD / BETA / OPS / OFF pill plus the two lines beside it.
    pills = [r for r in rects if r["cls"].startswith("pl") and r["width"] == 50]
    for i, p in enumerate(pills):
        box = next(b for b in boxes(rects) if inside({"x": p["x"], "y": p["y"]}, b))
        row_t = [
            t
            for t in texts
            if p["y"] - 2 <= t["y"] <= p["y"] + 28
            and p["x"] + 50 < t["x"] <= box["x"] + box["width"]
            and "nbt" not in t["cls"].split()
        ]
        if not row_t:
            continue
        name = row_t[0]["t"]
        host = re.sub(r"\s+\(.*?\)|\s+/blog", "", name).strip()
        status = next((t["t"] for t in row_t if "st" in t["cls"].split()), "")
        container = next(b for b in boxes(rects) if inside({"x": p["x"], "y": p["y"]}, b))
        r = {
            "x": p["x"] - 4,
            "y": p["y"] - 5,
            "width": container["x"] + container["width"] - p["x"] - 6,
            "height": 33,
        }
        row = next((h for h in hosts if host and h[0].split(",")[0].strip() == host), None)
        if row is None and "blog" in name.lower():
            row = next(h for h in hosts if "/blog" in h[0])
        facts = [("Status now", status)]
        if row:
            facts += [(host_head[i2], row[i2]) for i2 in range(1, len(row))]
        links = []
        if re.match(r"^[a-z0-9.-]+\.[a-z]+$", host) and "bridge" not in name:
            links.append({"label": f"Open https://{host}", "href": f"https://{host}"})
        if "blog" in name.lower():
            links.append({"label": "Open the blog", "href": "https://easyfiling.com/blog"})
        links.append({"label": "Grafana", "href": GRAFANA})
        box_title = box_texts(container, texts)[0]["t"]
        out.append(
            spot(
                "map",
                f"host{i}",
                r,
                name,
                kind="hostname",
                lines=[t["t"] for t in row_t[1:] if t["t"] != status] + [f"on {box_title}"],
                facts=facts,
                links=links,
                live=live_for(box_title),
            )
        )

    # Numbered flow badges.
    nbt = [t for t in texts if "nbt" in t["cls"]]
    for b in badges:
        t = next((t for t in nbt if abs(t["x"] - b["x"]) < 2 and abs(t["y"] - b["y"]) < 6), None)
        if not t:
            continue
        n = t["t"]
        numbers = re.findall(r"<li value='(\d+)'", page)
        desc = next((f for f, li in zip(flows, numbers, strict=False) if li == n), "")
        r = {"x": b["x"] - 12, "y": b["y"] - 12, "width": 24, "height": 24}
        title, _, rest = desc.partition(". ")
        out.append(spot("map", f"flow{n}", r, f"Flow {n}: {title}", kind="flow", lines=[rest]))
    return out


def lanes_spots(svg, page):
    rects, texts, _ = parse_svg(svg)
    head, deploys = table_with(page, "Repo", "Branch")
    rule = {
        "A": lambda d: "EF-Deploy" in d,
        "B": lambda d: "SSH" in d and "ECR" not in d,
        "C": lambda d: "ECR" in d,
        "D": lambda d: "manual" in d.lower() or "No workflow" in d,
    }
    out, repo = [], ""
    rows = []
    for d in deploys:
        repo = d[0] or repo
        rows.append([repo] + d[1:])
    for r in (r for r in rects if r["width"] == 1560):
        ts = box_texts(r, texts)
        letter = ts[0]["t"]
        title = ts[1]["t"]
        mine = [d for d in rows if rule[letter](d[3])]
        facts = [(f"{d[0]} · {d[1]}", f"{d[2]} · {d[5]} · {d[4] or 'not compared'}") for d in mine]
        links = [
            {"label": f"{d[0]} actions", "href": f"{GH}/{d[0]}/actions"}
            for d in {d[0]: d for d in mine}.values()
        ]
        if letter == "A":
            links += SERVICE_LINKS["SSM"]
        if letter == "C":
            links += SERVICE_LINKS["ECR"]
        out.append(
            spot(
                "lanes",
                f"lane{letter}",
                r,
                f"Lane {letter}: {title}",
                lines=[t["t"] for t in ts[2:]],
                facts=facts,
                links=links,
            )
        )
    for i, r in enumerate(r for r in boxes(rects) if r["width"] == 188):
        ts = box_texts(r, texts)
        label = " ".join(t["t"] for t in ts)
        links = []
        if "S3" in label:
            links = SERVICE_LINKS["S3"]
        elif "SSM" in label:
            links = SERVICE_LINKS["SSM"]
        elif "ECR" in label:
            links = SERVICE_LINKS["ECR"]
        elif "OIDC" in label:
            links = [
                {"label": "IAM roles", "href": "https://us-east-1.console.aws.amazon.com/iam/home#/roles"}
            ]
        elif "EasyFilingNew" in label:
            links = ec2_links("i-0f92302a5d772156b", "us-east-1")
        out.append(
            spot(
                "lanes",
                f"step{i}",
                r,
                label,
                kind="step",
                links=links,
                live=live_for(label)
                or (LIVE["ef-beta-01"] if "ef-beta-01" in label or "frontnew-beta" in label else []),
            )
        )
    return out


def generic_spots(fig, svg, rows=None, overrides=None, steps=()):
    rects, texts, _ = parse_svg(svg)
    out = []
    for i, r in enumerate(boxes(rects)):
        ts = box_texts(r, texts)
        if not ts:
            continue
        heading = [t for t in ts if any(c in t["cls"].split() for c in ("sn", "rh", "rh2"))]
        title = " ".join(t["t"] for t in heading[:2]) if heading else ts[0]["t"]
        if fig == "practices":
            title = " ".join(t["t"] for t in ts if "rh2" in t["cls"])
        facts, links = [], []
        row = None
        if rows:
            head, body = rows
            first = heading[0]["t"] if heading else title
            if overrides is not None and first in overrides:
                key = overrides[first]
                row = next((b for b in body if key and b[0].startswith(key)), None)
            else:
                row = best_row(title, body, 2)
            if row:
                facts = [(head[j], row[j]) for j in range(1, len(row))]
        for key, ls in SERVICE_LINKS.items():
            if key in title and key not in ("GitHub",):
                links += ls
        where = row[1] if row and fig == "noise" else ""
        live = live_for(title) or live_for(where)
        all_boxes = boxes(rects)
        container = any(b is not r and inside({"x": b["x"] + 1, "y": b["y"] + 1}, r) for b in all_boxes)
        # Boxes that show a planned future state have no live resource yet.
        planned = (fig == "regions" and r["x"] >= 830) or (
            fig == "staging" and not (410 <= r["x"] <= 950 and 300 <= r["y"] <= 490)
        )
        if planned:
            live = []
        for needle, extra, names in [] if container else WHERE:
            if needle in title or (where and needle in where):
                if planned:
                    names = []
                links += [link for link in extra if link not in links]
                live = live or names
        if planned:
            facts.insert(0, ("State", "planned, not built yet"))
        if fig == "staging":
            facts += [
                (f"Step {n}", steps[n - 1]) for n in STAGING_STEPS.get(first_text(ts), ()) if n <= len(steps)
            ]
        out.append(
            spot(
                fig,
                f"box{i}",
                r,
                row[0] if row else title,
                lines=[t["t"] for t in ts],
                facts=facts,
                links=links,
                live=live,
            )
        )
    return out


def first_text(ts) -> str:
    return ts[0]["t"] if ts else ""


# Where a part lives → where to manage it, and its live resource if the console collects it.
WHERE = [
    ("Cloudflare", SERVICE_LINKS["Cloudflare"], []),
    ("DNS", SERVICE_LINKS["Cloudflare"], []),
    ("books.easyfiling.us", SERVICE_LINKS["Cloudflare"], []),
    ("Lightsail", SERVICE_LINKS["Lightsail"], []),
    ("GitHub", SERVICE_LINKS["GitHub"], []),
    ("CI", SERVICE_LINKS["GitHub"], []),
    ("deploy.yml", SERVICE_LINKS["GitHub"], []),
    ("ef-app-prod-01", ec2_links("i-0f92302a5d772156b", "us-east-1"), LIVE["EasyFilingNew"]),
    ("new EC2", ec2_links("i-0f92302a5d772156b", "us-east-1"), LIVE["EasyFilingNew"]),
    ("new host", ec2_links("i-0f92302a5d772156b", "us-east-1"), LIVE["EasyFilingNew"]),
    ("app hosts", ec2_links("i-0f92302a5d772156b", "us-east-1"), LIVE["EasyFilingNew"]),
    ("ef-app-old-prod", ec2_links("i-06c182dcb726bffe0", "us-east-1"), LIVE["ef-app-old-prod"]),
    ("old EC2", ec2_links("i-06c182dcb726bffe0", "us-east-1"), LIVE["ef-app-old-prod"]),
    ("Old host", ec2_links("i-06c182dcb726bffe0", "us-east-1"), LIVE["ef-app-old-prod"]),
    ("Old prod host", ec2_links("i-06c182dcb726bffe0", "us-east-1"), LIVE["ef-app-old-prod"]),
    ("Tutorial", ec2_links("i-0ccb68c55a40335cc", "ap-south-1"), LIVE["ECR-ECS Tutorial"]),
    ("ef-beta-01", ec2_links("i-0e24d2b1e2ff3e468", "ap-south-1"), LIVE["ef-beta-01"]),
    ("ECR", SERVICE_LINKS["ECR"], []),
    ("S3", SERVICE_LINKS["S3"], []),
    ("RDS", SERVICE_LINKS["RDS"], LIVE["RDS easyfiling-prod"]),
    ("SQS", SERVICE_LINKS["SQS"], LIVE["SQS"]),
    (
        "EventBridge",
        [
            {
                "label": "EventBridge rules",
                "href": f"{AWS.format(r='us-east-1')}/events/home?region=us-east-1#/rules",
            }
        ],
        [],
    ),
    (
        "Backup",
        [{"label": "AWS Backup", "href": f"{AWS.format(r='us-east-1')}/backup/home?region=us-east-1"}],
        [],
    ),
    ("Neon", [{"label": "Neon console", "href": "https://console.neon.tech/"}], []),
    ("Terraform", SERVICE_LINKS["GitHub"], []),
]

REGION_KEYS = {
    "new EC2": "Website, site-api",
    "old EC2  (COMPROMISED tag)": "Blog",
    "5 Lightsail boxes, outside the VPC": "Monitoring",
    "RDS (Single-AZ)": "RDS MySQL",
    "SQS": "SQS",
    "S3 ×11": "S3",
    "ECR legacy · EventBridge rule": "ECR",
    "ef-beta-01": "Beta (ef-beta-01)",
    "ECR": "ECR",
    "Tutorial EC2": "",
    "legacy Lightsail": "Legacy Singapore",
    "Neon Postgres (outside AWS)": "Beta landing DB",
    "Prod account": "Region guardrail",
    "app hosts (Terraform)": "Prod API",
    "RDS Multi-AZ": "RDS MySQL",
    "SQS + DLQ": "SQS",
    "S3 prod": "S3",
    "Staging account": "",
    "host · RDS · SQS · S3": "",
    "Tooling account": "Monitoring",
    "state · CI roles · monitoring": "Monitoring",
    "AWS Backup copies": "Backups",
    "beta: fold into staging (recommended)": "Beta (ef-beta-01)",
}

# Staging diagram box (its first line) → the plan's numbered steps that build it.
STAGING_STEPS = {
    "Terraform repo  infra/": (2, 3, 4, 9),
    "Tooling account": (1, 2),
    "EC2 t4g.medium": (5, 10),
    "RDS own instance": (5, 6, 10),
    "SQS + DLQ": (5,),
    "S3 staging": (5,),
    "Stripe / Twilio test": (7,),
    "Own secrets": (7,),
    "EC2 t4g.large": (3, 4),
    "RDS Multi-AZ": (3, 6),
    "S3 prod": (3,),
    "OIDC + EF-Deploy": (3, 8),
    "Cloudflare": (3, 5),
    "push / merge to main": (8,),
    "build once on GitHub (arm64)": (8,),
    "artifact in S3, by commit SHA": (8,),
    "deploy to staging": (8,),
    "smoke tests": (8,),
    "approval (GitHub Environment)": (8,),
    "deploy the same SHA to prod": (8,),
}

NOISE_KEYS = {
    "books.easyfiling.us": "books.easyfiling.us DNS",
    "4 stale records": "Other stale DNS",
    "Singapore legacy box": "Singapore legacy box",
    "Cap-table box": "Cap-table box",
    "ef-frontend orphans": "Orphan copies on ef-frontend",
    "Old voice copy": "Old voice copy",
    "Voice v1": "Voice v1",
    "ECR-ECS Tutorial EC2": "ECR-ECS Tutorial EC2",
    "Legacy ECR repos": "Legacy ECR repos",
    "Loose S3 buckets": "Loose S3 buckets",
    "EventBridge rule": "Disabled EventBridge rule",
    "api deploy.yml": "Dead CI jobs",
    "api main.yml prod job": "Dead CI jobs",
    "openledger + voice v1": "Dead CI jobs",
    "Stale certificates": "Stale certificates",
    "Leftover dirs, new host": "Leftover dirs on new host",
    "Old prod host": "Old prod host",
}


def main(src: str) -> None:
    page = Path(src).read_text()
    svgs: dict[str, str] = {}
    for m in re.finditer(r'<svg viewBox="[^"]+" data-fig="(\w+)".*?</svg>', page, re.S):
        svgs[m.group(1)] = m.group(0)
    missing = set(FIGS) - set(svgs)
    if missing:
        raise SystemExit(f"diagrams missing from the page: {sorted(missing)}")

    spots = []
    spots += map_spots(svgs["map"], page)
    spots += lanes_spots(svgs["lanes"], page)
    roadmap = generic_spots("roadmap", svgs["roadmap"])
    for s in roadmap:
        s["links"].append({"label": "Noise clearing", "href": "#noise", "internal": True})
    spots += roadmap
    spots += generic_spots("noise", svgs["noise"], table_with(page, "What", "Where"), NOISE_KEYS)
    spots += generic_spots("staging", svgs["staging"], steps=list_items(page, "plan-staging"))
    spots += generic_spots("regions", svgs["regions"], table_with(page, "Service", "Now"), REGION_KEYS)
    spots += generic_spots("practices", svgs["practices"], table_with(page, "Practice"))

    (OUT / "figures").mkdir(parents=True, exist_ok=True)
    for fig, svg in svgs.items():
        # The page's own notes pins are not part of the diagram.
        svg = re.sub(r'<g class="npins">.*?</g>', "", svg, flags=re.S)
        (OUT / "figures" / f"{fig}.svg").write_text(svg + "\n")

    asof = re.search(r'<p class="lede">(.*?)</p>', page, re.S)
    data = {"figs": FIGS, "spots": spots, "asOf": text_of(asof.group(1)) if asof else ""}
    (OUT / "spots.ts").write_text(
        "// Generated by scripts/extract_architecture.py from the infrastructure map page.\n"
        "// Do not edit by hand.\n"
        'import type { ArchData } from "./types";\n\n'
        f"export const ARCH: ArchData = {json.dumps(data, indent=1, ensure_ascii=False)};\n"
    )
    by_fig = {f: sum(1 for s in spots if s["fig"] == f) for f in FIGS}
    print(f"{len(spots)} spots: {by_fig}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
