"""Build a portable background picker using the same slides as a real presentation."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
TITLE = "下一季度，我们把时间花在哪里？"


def build(output):
    presets = json.loads((ASSETS / "backgrounds/registry.json").read_text("utf-8"))["presets"]
    slides = [
        {"id": key, "chapter": "季度经营回顾", "layout": "question", "title": TITLE,
         "subtitle": "交付效率与团队投入", "background": key, "blocks": []}
        for key in presets
    ]
    with TemporaryDirectory() as directory:
        draft = Path(directory) / "gallery.json"
        result = Path(directory) / "deck.html"
        draft.write_text(json.dumps({"title": "背景选型", "slides": slides}, ensure_ascii=False), "utf-8")
        subprocess.run([sys.executable, "-B", str(ROOT / "scripts/build_deck.py"),
                        str(draft), str(result)], check=True, stdout=subprocess.DEVNULL)
        deck = result.read_text("utf-8")
    adapter = """
<style>body.playback .play-controls{display:none!important}
body.background-only .slide > :not(.slide-background){visibility:hidden}
</style><script>
document.body.classList.add('playback'); fit();
addEventListener('message', e => {
  if(e.source!==parent || e.data?.type!=='background-sample')return;
  const index=slides.findIndex(s=>s.id===e.data.id);
  if(index<0)return;
  go(index,false,false,false);
  document.body.classList.toggle('background-only',!e.data.showTitle);
  elements.get(slides[index].id).querySelector('h1').textContent=e.data.title;
});
</script>"""
    before, end, after = deck.rpartition("</body>")
    if not end:
        raise ValueError("生成的课件缺少 body 结束标签")
    deck = before + adapter + end + after
    items = [{"id": key, **{k: entry[k] for k in ("label", "author", "source", "license", "licenseUrl", "changes", "placement")}}
             for key, entry in presets.items()]
    data = json.dumps({"presets": items, "title": TITLE, "deck": deck}, ensure_ascii=False)
    shell = (ASSETS / "background-gallery.html").read_text("utf-8")
    marker = "/*__GALLERY__*/null"
    if shell.count(marker) != 1:
        raise ValueError("背景选型模板缺少数据位置")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(shell.replace(marker, data.replace("<", "\\u003c")), "utf-8")
    print(f"已生成 {output}，共 {len(items)} 款背景")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
