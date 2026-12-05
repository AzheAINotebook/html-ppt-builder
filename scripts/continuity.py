"""Match a speaking cue to a shared metric, heading or image on adjacent slides."""
import re

from everyday import NEGATION, STATIC


CLAUSES = re.compile(r"[，,。！？!?；;\n]+")
NEXT_PAGE = re.compile(r"(?:下一[页张]|下页)(?:里|我们)?(?:再|接着|继续|专门|单独|重点|详细)?(?:讲(?:讲|解)?|说(?:说)?|谈(?:谈)?|看(?:看)?|分析|介绍)\s*(?P<label>.*)")


def speaking_cue(slide):
    return (slide.get("say") or slide.get("notes", "")).strip()


def split_cues(slide):
    """Keep a handoff such as 下一页再看 separate from this page's row focus."""
    raw = speaking_cue(slide)
    if STATIC.search(raw) or not NEXT_PAGE.search(raw):
        return raw, []
    parts, requested = [], []
    for clause in CLAUSES.split(raw):
        match = NEXT_PAGE.search(clause)
        if match:
            if not NEGATION.search(clause[:match.start()]) and not NEGATION.search(
                    clause[:match.start("label")]):
                name = match["label"].strip(" \t「」“”‘’\"《》")
                requested.append(name)
            parts.append(clause[:match.start()])
        else:
            parts.append(clause)
    return "。".join(p for p in parts if p), requested


def displayed_blocks(slide):
    blocks = list(slide.get("blocks", []))
    if "scene" in slide:
        scene = slide["scene"]
        blocks.insert(scene.get("position", len(blocks)), scene)
    return blocks


def metric_pair(source, target, label):
    """Look up the exact displayed string in one named row and one metric."""
    rows = []
    for i, block in enumerate(displayed_blocks(source)):
        if block.get("type") not in {"focus", "table"}:
            continue
        for j, row in enumerate(block["rows"]):
            if row[0] == label:
                rows.append((i, j, row, block))
    if len(rows) != 1:
        return None
    metrics = []
    for block in displayed_blocks(target):
        kind = block.get("type")
        if kind == "metric" and block["label"] == label:
            metrics.append(("metric", block))
        elif kind == "decision" and block.get("metric", {}).get("label") == label:
            metrics.append(("decision-metric", block["metric"]))
    if len(metrics) != 1:
        return None
    i, j, row, block = rows[0]
    target_type, metric = metrics[0]
    if block.get("scope") != metric.get("scope"):
        return None
    columns = [column for column, value in enumerate(row[1:], 1) if value == metric["value"]]
    if len(columns) != 1:
        return None
    column = columns[0]
    if "column" in metric and block["headers"][column] != metric["column"]:
        return None
    return {"to": target["id"], "label": label, "value": metric["value"],
            "source": {"row": j, "column": column, "block": i}, "target": {"type": target_type}}


def heading_pair(source, target, label):
    if target["title"] != label:
        return None
    matches = [{"type": "heading"}] if source["title"] == label else []
    for i, block in enumerate(displayed_blocks(source)):
        if block["type"] in {"cards", "flow"}:
            matches.extend({"type": "item-title", "block": i, "item": j}
                           for j, item in enumerate(block["items"]) if item["title"] == label)
    if len(matches) == 1:
        return {"kind": "title", "to": target["id"], "label": label, "value": label,
                "source": matches[0], "target": {"type": "heading"}}
    return None


def images_named(slide, label):
    return [(i, block["src"]) for i, block in enumerate(displayed_blocks(slide))
            if block["type"] == "image" and label in {block.get("alt"), block.get("caption")}]


def image_pair(source, target, label):
    start, end = images_named(source, label), images_named(target, label)
    if len(start) != 1 or len(end) != 1 or start[0][1] != end[0][1]:
        return None
    return {"kind": "image", "to": target["id"], "label": label, "value": start[0][1],
            "source": {"type": "image", "block": start[0][0]}, "target": {"type": "image", "block": end[0][0]}}


def find_carry(source, target, label):
    candidates = [pair for match in (metric_pair, heading_pair, image_pair)
                  if (pair := match(source, target, label)) is not None]
    return candidates[0] if len(candidates) == 1 else None


def compile_carry(source, target, requested):
    """Return a description for the outline and safe compiled metadata, if applicable."""
    explicit = source.get("carry")
    if explicit is not None:
        if not isinstance(explicit, dict) or not isinstance(explicit.get("label"), str):
            raise ValueError(f"{source['id']}.carry 需要有效的跨页指标")
        derived = find_carry(source, target, explicit["label"]) if target else None
        if explicit != derived:
            raise ValueError(f"{source['id']}.carry 指向的相邻页、指标或单元格与实际材料不符")
    if not requested and explicit is None:
        return "", None
    if STATIC.search(speaking_cue(source)) or (target and STATIC.search(speaking_cue(target))):
        return "跨页采用直接翻页。", None
    names = list(dict.fromkeys(requested))
    if not names and explicit:
        names = [explicit["label"]]
    carry = find_carry(source, target, names[0]) if target and len(names) == 1 and names[0] else None
    if carry is None:
        return "直接翻页。两页间没有找到唯一匹配的指标、标题或同一张图片。", None
    name = carry["label"] if "kind" in carry else f"{carry['label']} {carry['value']}"
    return f"跨页接续 · 按 → 翻页，把「{name}」带到下一页「{target['title']}」。", carry
