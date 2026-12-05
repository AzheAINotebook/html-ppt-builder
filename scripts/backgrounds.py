"""Plan and embed optional slide backgrounds, independently of teaching steps."""

import base64
import hashlib
import json
import re
from pathlib import Path


ASSETS = Path(__file__).resolve().parents[1] / "assets"
IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".webp": "image/webp", ".svg": "image/svg+xml"}


def registry():
    return json.loads((ASSETS / "backgrounds/registry.json").read_text(encoding="utf-8"))["presets"]


def options(value, allowed, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label} 需要对象")
    unknown = value.keys() - allowed
    if unknown:
        raise ValueError(f"{label} 未知字段：{', '.join(sorted(unknown))}")


def choice(slide):
    value = slide.get("background", "auto")
    return {"preset": value} if isinstance(value, str) else value


def validate(deck):
    if "backgroundPolicy" not in deck and not any("background" in slide for slide in deck["slides"]):
        return
    policy = deck.get("backgroundPolicy", {})
    options(policy, {"mode", "style", "motion", "brief"}, "backgroundPolicy")
    for field, allowed in (("mode", ("off", "auto")), ("motion", ("still", "auto")),
                           ("style", ("business", "editorial", "technical", "launch"))):
        if field in policy and policy[field] not in allowed:
            raise ValueError(f"backgroundPolicy.{field} 支持 {' / '.join(allowed)}")
    if not isinstance(policy.get("brief", ""), str):
        raise ValueError("backgroundPolicy.brief 需要文字")
    presets = registry()
    for slide in deck["slides"]:
        if "background" not in slide:
            continue
        label = f"《{slide['title']}》({slide['id']}).background"
        settings = choice(slide)
        options(settings, {"preset", "src", "alt", "motion"}, label)
        value = settings.get("preset", "auto")
        if not isinstance(value, str) or (value not in ("auto", "none") and value not in presets):
            raise ValueError(f"{label} 找不到预设：{value}")
        if settings.get("motion", "auto") not in ("auto", "still"):
            raise ValueError(f"{label}.motion 支持 auto 或 still")
        if "src" in settings:
            if "preset" in settings:
                raise ValueError(f"{label} 请在指定 preset 和自备图片 src 中选一个")
            if not isinstance(settings["src"], str) or not settings["src"].strip():
                raise ValueError(f"{label}.src 需要本地图片路径")
        if "alt" in settings and ("src" not in settings or not isinstance(settings["alt"], str)):
            raise ValueError(f"{label}.alt 用于填写自备图片的说明文字")


def local_photo(src, source_dir, slide):
    label = f"《{slide['title']}》({slide['id']}) 的背景图"
    windows_drive = re.match(r"^[a-z]:[/\\]", src, re.I)
    if src.startswith(("//", "\\\\")) or (not windows_drive and re.match(r"^[a-z][a-z0-9+.-]*:", src, re.I)):
        raise ValueError(f"{label}须可离线使用，请把图片保存为本地文件再指定 src")
    path = (source_dir / src).resolve()
    if not path.is_file():
        raise ValueError(f"{label}不存在：{src}")
    if path.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
        raise ValueError(f"{label}请使用 PNG、JPEG 或 WebP")
    return path


def rebase_photos(deck, source_dir):
    """Catalog builds move the author JSON to a temporary directory."""
    for slide in deck["slides"]:
        value = slide.get("background")
        if isinstance(value, dict) and isinstance(value.get("src"), str):
            value["src"] = str(local_photo(value["src"], source_dir, slide))


NEGATION = re.compile(r"不要|不必|不用|不需要|无需|禁止|别用|别加|关闭|禁用|停用|去掉|取消")
NO_MOVEMENT = re.compile(r"(?:不需要|不要|不用|无需|关闭|禁用|禁止|取消|别|不).{0,5}(?:动效|动态|动画|动感|运动|动起来)|(?:别动|不动|静止)|(?:全程|保持|采用|用|为|是)静态")


def scoped_brief(brief, is_cover):
    """A cover request must not be triggered by a sentence about the body."""
    parts = []
    for clause in re.split(r"[，,；;。！？!?\n]", brief):
        if not re.search(r"整[套份]|全[程部篇场]", clause):
            if is_cover and re.search(r"正文|数据页|图表页|表格页|内容页", clause):
                continue
            if not is_cover and re.search(r"封面|开场|首页", clause):
                continue
        parts.append(clause)
    return parts


def automatic(slide, deck, policy, clauses):
    blocks = slide.get("blocks", [])
    scene = slide.get("scene", {})
    content = [*blocks, scene] if scene else blocks
    kinds = {block["type"] for block in content}
    if deck.get("tokens"):
        return "none", "保留作者指定的主题配色"
    if (kinds & {"image", "zoom"} or
            any(item.get("src") for block in content if block["type"] in ("walkthrough", "flow")
                for item in block.get("items", []))):
        return "none", "正文已用图片作为主要材料"
    if scene and scene["type"] not in ("focus", "compare", "reveal", "decision", "checklist", "walkthrough", "icon-group"):
        return "none", "本页的交互场景占据主画面"
    style = policy.get("style", "business")
    brief = "，".join(clause for clause in clauses if not NEGATION.search(clause))
    layout = slide.get("layout", "content")
    neutral = "cloudy-knoxville" if deck.get("theme") == "warm" or style == "editorial" else "saint-petersburg"
    if (slide.get("motion") or kinds & {"table", "metric", "focus", "comparison", "compare"} or
            len(blocks) > 2 or any(len(block.get("items", [])) > 4 for block in content)):
        return neutral, "让表格、数字或成组材料占据视觉中心"
    if layout == "cover":
        if re.search(r"蓝图|扫描线|雷达", brief):
            return "blueprint-grid", "以工程蓝图引出主题"
        avoid_aurora = any(NEGATION.search(part) and re.search(r"光场|极光", part) for part in clauses)
        if not avoid_aurora and (style == "launch" or re.search(r"动感|光场|极光|开场.{0,6}(?:动效|动态)", brief)):
            return "aurora-mesh", "给封面标题留白，光场衬托开场"
        if style == "editorial" or re.search(r"战略|开阔|山脊摄影|风景摄影", brief):
            return "granite-ridges", "用山脊上方的天空承托封面标题"
    if layout == "question" or slide.get("entrance") == "chapter" and layout != "cover":
        return "fractal-mountains", "用几何山形承接章节提问"
    if style == "technical" and (layout == "process" or "flow" in kinds or "walkthrough" in kinds):
        return "circuit-board", "将电路纹留在流程内容一侧"
    if style == "technical":
        return "topography", "低对比度等高线衬托技术概念"
    return neutral, "沿用整套汇报的静态底色"


def compile_backgrounds(deck, source_dir, outline=False):
    """Compute the same decisions for outline and HTML; only HTML carries assets."""
    slides = deck["slides"]
    policy = deck.get("backgroundPolicy")
    deck.pop("bgCredits", None)
    for slide in slides:
        slide.pop("bgResolved", None)
    if policy is None and not any("background" in slide for slide in slides):
        return {}, ""
    default_on = policy is not None and policy.get("mode", "auto") == "auto"
    policy = policy or {}
    presets = registry()
    selected, reasons, photos = {}, {}, {}
    for slide in slides:
        if "background" not in slide and not default_on:
            continue
        settings = choice(slide)
        name = settings.get("preset", "auto")
        clauses = scoped_brief(policy.get("brief", ""), slide.get("layout") == "cover")
        still = any(NO_MOVEMENT.search(clause) or clause.strip() in ("静态", "静态封面") for clause in clauses)
        mode = settings.get("motion", policy.get("motion", "still" if still else "auto"))
        if "src" in settings:
            path = local_photo(settings["src"], source_dir, slide)
            if path not in photos:
                photos[path] = "user-" + hashlib.sha256(path.read_bytes()).hexdigest()[:16]
            name = photos[path]
            entry = {"label": settings.get("alt") or "自备图片", "skin": "dark", "type": "image"}
            reason = "本页指定的本地图片"
        else:
            reason = "本页指定背景"
            if name == "auto":
                name, reason = automatic(slide, deck, policy, clauses)
            if name == "none":
                reasons[slide["id"]] = f"主题底色 · {reason}"
                continue
            entry = presets[name]
            path = ASSETS / "backgrounds" / entry["file"] if "file" in entry else None
        if entry["type"] != "motion":
            mode = "still"
        slide["bgResolved"] = {"id": name, "skin": entry["skin"], "motion": mode}
        mode_label = "缓动" if mode == "auto" else "静态"
        reasons[slide["id"]] = f"{entry['label']} ({name}，{mode_label}) · {reason}"
        selected[name] = (entry, path)
    if outline or not selected:
        return reasons, ""
    folder = ASSETS / "backgrounds"
    styles = [(ASSETS / "background-shell.css").read_text(encoding="utf-8")]
    credits, image_groups, licenses = [], {}, set()
    for name, (entry, path) in selected.items():
        if path:
            images = image_groups.setdefault(path, [])
            images.append(f'[data-background="{name}"]')
        if entry.get("css"):
            styles.append((folder / entry["css"]).read_text(encoding="utf-8"))
        if "source" in entry:
            credit = {key: entry[key] for key in ("label", "source", "author", "license", "licenseUrl", "changes")}
            if entry.get("licenseFile") and entry["licenseFile"] not in licenses:
                licenses.add(entry["licenseFile"])
                credit["licenseText"] = (folder / entry["licenseFile"]).read_text(encoding="utf-8")
            credits.append(dict(id=name, **credit))
    for path, selectors in image_groups.items():
        mime = IMAGE_TYPES[path.suffix.lower()]
        data = base64.b64encode(path.read_bytes()).decode("ascii")
        styles.append(f'{",".join(selectors)}{{--bg-image:url("data:{mime};base64,{data}")}}')
    if credits:
        deck["bgCredits"] = credits
    return reasons, "\n".join(styles)
