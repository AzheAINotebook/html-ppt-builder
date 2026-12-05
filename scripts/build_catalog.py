#!/usr/bin/env python3
"""Build the offline author motion gallery using the normal presentation builder."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from build_deck import embed_images

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "references"
ASSETS = ROOT / "assets"


def read_data(name):
    return json.loads((REF / name).read_text(encoding="utf-8-sig"))


def build_catalog(output):
    samples = read_data("catalog-samples.json")
    deck = read_data("entrance-examples.json")
    deck["title"] = "演示动效样板"
    for filename in ("everyday-examples.json", "continuity-examples.json",
                     "data-motion-examples.json", "scene-examples.json"):
        deck["slides"].extend(read_data(filename)["slides"])
    ids = {s["id"] for s in samples}
    if len(ids) != len(samples):
        raise ValueError("样板编号须唯一")
    referenced = {s["start"] for s in samples}
    for sample in samples:
        if not sample["cue"].strip() or not sample["actions"] or not 0 <= sample.get("poster",0) <= len(sample["actions"]):
            raise ValueError(f"缺少讲法或停点：{sample['id']}")
        if sample.get("compare") and sample["compare"] not in ids:
            raise ValueError(f"比较样板不存在：{sample['compare']}")
        for action in sample["actions"]:
            if len(action) != 1 or not set(action) <= {"stage","page","parameter","interact","entrance"}:
                raise ValueError(f"无法播放的停点：{action}")
            if "page" in action:
                referenced.add(action["page"])
    deck["slides"] = [s for s in deck["slides"] if s["id"] in referenced]
    if {s["id"] for s in deck["slides"]} != referenced:
        raise ValueError("样板引用了不存在的课件页")
    # Pack relative image paths before copying the merged input outside references/.
    embed_images(deck, REF)
    with TemporaryDirectory() as tmp:
        source, dest = Path(tmp) / "deck.json", Path(tmp) / "deck.html"
        source.write_text(json.dumps(deck,ensure_ascii=False),encoding="utf-8")
        subprocess.run([sys.executable,"-B","-X","utf8",str(ROOT/"scripts/build_deck.py"),
                        str(source),str(dest)], check=True, stdout=subprocess.DEVNULL)
        html = dest.read_text(encoding="utf-8")
    adapter = (ASSETS/"catalog-preview.js").read_text(encoding="utf-8")
    preview_style = """<style>
body.sampler-view .play-controls,body.sampler-view .scene-controls,
body.sampler-view .step-actions,body.sampler-view .slide-footer{display:none!important}
body.sampler-view.playback .workspace{background:var(--paper)}
</style>"""
    html = html.replace("</head>",preview_style + "</head>",1)
    end = html.rindex("</body>")
    html = html[:end] + "<script>" + adapter + "</script>" + html[end:]
    payload = json.dumps({"samples":samples,"deck":html},ensure_ascii=False,separators=(",",":"))
    payload = payload.replace("<","\\u003c").replace("\u2028","\\u2028").replace("\u2029","\\u2029")
    marker = "/*__CATALOG_DATA__*/null"
    shell = (ASSETS/"motion-catalog.html").read_text(encoding="utf-8")
    if shell.count(marker) != 1:
        raise ValueError("样板界面缺少唯一的数据插槽")
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(shell.replace(marker,payload),encoding="utf-8")
    print(f"已生成 {output.resolve()}，共 {len(samples)} 种可重播动效。")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path,help="输出的作者样板 HTML")
    build_catalog(parser.parse_args().output)
