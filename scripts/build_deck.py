#!/usr/bin/env python3
"""Build one self-contained HTML presentation from a validated JSON deck."""

import argparse
import base64
import json
import mimetypes
import math
import re
from datetime import date
from pathlib import Path
from everyday import KINDS as EVERYDAY_KINDS, STORY_KINDS, chapter_entrance, plan as plan_everyday
from continuity import split_cues, compile_carry
import cinema
import backgrounds


ROOT = Path(__file__).resolve().parents[1]
LAYOUTS = {"cover", "content", "comparison", "question", "process", "demo"}
BLOCKS = {"text", "bullets", "cards", "table", "flow", "callout", "image", "comparison", "question", "metric"} | STORY_KINDS
ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]*$")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_text(value, label, allow_empty=False):
    require(isinstance(value, str) and (allow_empty or bool(value.strip())), f"{label} 需要文本")


def finite(value, label):
    require(type(value) in (float, int) and math.isfinite(value), f"{label} 需要有限数值")
    return value


def iso_date(value, label):
    require(isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value),
            f"{label} 需要 YYYY-MM-DD 日期")
    try:
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValueError(f"{label} 的日期无效：{value}") from error


def validate_motion(model, label):
    require(isinstance(model, dict), f"{label} 需要对象")
    kind = model.get("type")
    require(kind in ("comparison", "parameter", "timeline"), f"{label}.type 不支持")
    stages = model.get("stages")
    require(isinstance(stages, list) and len(stages) >= 2, f"{label}.stages 至少需要两个讲解停点")
    for i, stage in enumerate(stages):
        require(isinstance(stage, dict), f"{label}.stages[{i}] 需要对象")
        for field in ("label", "cue"):
            check_text(stage.get(field), f"{label}.stages[{i}].{field}")
        if "notes" in stage:
            check_text(stage["notes"], f"{label}.stages[{i}].notes", True)
        if "summary" in stage:
            check_text(stage["summary"], f"{label}.stages[{i}].summary")
    if kind == "comparison":
        series = model.get("series")
        require(isinstance(series, list) and len(series) == 3, f"{label}.series 需要三个指标名称")
        for name in series:
            check_text(name, f"{label}.series")
        limit = finite(model.get("max"), f"{label}.max")
        require(limit > 0, f"{label}.max 必须大于零")
        check_text(model.get("unit"), f"{label}.unit")
        for i, stage in enumerate(stages):
            values = stage.get("values")
            require(isinstance(values, list) and len(values) == len(series), f"{label}.stages[{i}].values 与指标数目不符")
            for num in values:
                require(finite(num, label) <= limit, f"{label}.stages[{i}].values 超出坐标上限")
    elif kind == "parameter":
        for part in ("x", "y"):
            axis = model.get(part)
            require(isinstance(axis, dict), f"{label}.{part} 需要坐标轴说明")
            check_text(axis.get("label"), f"{label}.{part}.label")
            check_text(axis.get("unit", ""), f"{label}.{part}.unit", True)
        axis = model["x"]
        low, high, step = (finite(axis.get(key), f"{label}.x.{key}") for key in ("min", "max", "step"))
        require(0 < step <= high - low, f"{label}.x 需要有效范围和步长")
        decimals = model["y"].get("decimals", 2)
        require(type(decimals) is int and 0 <= decimals <= 8, f"{label}.y.decimals 需要 0 到 8 的整数")
        formula = model.get("formula")
        require(isinstance(formula, dict), f"{label}.formula 需要计算模型")
        if formula.get("kind") == "discount":
            require(low > -100 and finite(formula.get("face"), label) > 0 and finite(formula.get("years"), label) > 0,
                    f"{label}.formula 折现模型需正的期限与面值，利率须高于 -100%")
        elif formula.get("kind") == "linear":
            finite(formula.get("slope"), label)
            finite(formula.get("intercept"), label)
        else:
            raise ValueError(f"{label}.formula.kind 支持 discount 或 linear")
        check_text(model.get("formulaText"), f"{label}.formulaText")
        fixed = model.get("fixed")
        require(isinstance(fixed, dict), f"{label}.fixed 需要给出保持不变的参照")
        for field in ("label", "value"):
            check_text(fixed.get(field), f"{label}.fixed.{field}")
        for i, stage in enumerate(stages):
            require(low <= finite(stage.get("x"), label) <= high, f"{label}.stages[{i}].x 超出参数范围")
            require(type(stage.get("predict", False)) is bool, f"{label}.stages[{i}].predict 应为布尔值")
        require(not stages[-1].get("predict"), f"{label} 的最后阶段需要展示参考答案")
    else:
        check_text(model.get("seriesLabel"), f"{label}.seriesLabel")
        check_text(model.get("unit"), f"{label}.unit")
        events = model.get("events")
        require(isinstance(events, list) and len(events) >= 2, f"{label}.events 至少需要两个日期")
        dates = []
        for item in events:
            require(isinstance(item, list) and len(item) == 2, f"{label}.events 使用 [日期, 数值]")
            dates.append(iso_date(item[0], label))
            finite(item[1], label)
        require(all(a < b for a, b in zip(dates, dates[1:])), f"{label}.events 日期必须严格递增")
        stops = [iso_date(stage.get("date"), label) for stage in stages]
        require(dates[0] <= stops[0] and stops[-1] == dates[-1] and all(a <= b for a, b in zip(stops, stops[1:])),
                f"{label}.stages 日期须按时间推进，到达最后一条数据")
        annotation = model.get("annotation")
        if annotation is not None:
            require(isinstance(annotation, dict), f"{label}.annotation 需要事件标注")
            require(dates[0] <= iso_date(annotation.get("date"), label) <= dates[-1], f"{label}.annotation 日期超出数据范围")
            check_text(annotation.get("label"), f"{label}.annotation.label")
        if "finalMetric" in model:
            metric = model["finalMetric"]
            require(isinstance(metric, dict), f"{label}.finalMetric 需要对象")
            for field in ("value", "unit", "label"):
                check_text(metric.get(field), f"{label}.finalMetric.{field}")

def validate_regions(regions, label):
    require(isinstance(regions, list) and regions, f"{label} 需要已定位的区域")
    seen = set()
    for i, region in enumerate(regions):
        field = f"{label}[{i}]"
        require(isinstance(region, dict), f"{field} 需要对象")
        check_text(region.get("label"), f"{field}.label")
        require(region["label"] not in seen, f"{field}.label 重复")
        seen.add(region["label"])
        x, y, w, h = (finite(region.get(k), f"{field}.{k}") for k in ("x", "y", "w", "h"))
        require(x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= 1 + 1e-12 and y + h <= 1 + 1e-12,
                f"{field} 必须是图内的归一化矩形")
        if "detail" in region:
            check_text(region["detail"], f"{field}.detail", True)


def validate_metric(metric, label):
    require(isinstance(metric, dict), f"{label} 需要指标对象")
    for key in ("label", "value"):
        check_text(metric.get(key), f"{label}.{key}")
    for key in ("column", "scope"):
        if key in metric:
            check_text(metric[key], f"{label}.{key}")


def validate_block(block, label):
    require(isinstance(block, dict), f"{label} 需要对象")
    kind = block.get("type")
    require(kind in BLOCKS, f"{label}.type 不支持：{kind}")
    if kind in {"text", "callout"}:
        check_text(block.get("text"), f"{label}.text")
    elif kind == "bullets":
        items = block.get("items")
        require(isinstance(items, list) and items, f"{label}.items 不能为空")
        for i, item in enumerate(items):
            check_text(item, f"{label}.items[{i}]")
    elif kind == "metric":
        validate_metric(block, label)
    elif kind in {"cards", "flow"} | STORY_KINDS:
        items = block.get("items")
        require(isinstance(items, list) and items, f"{label}.items 不能为空")
        for i, item in enumerate(items):
            require(isinstance(item, dict), f"{label}.items[{i}] 需要对象")
            check_text(item.get("title"), f"{label}.items[{i}].title")
            check_text(item.get("body", ""), f"{label}.items[{i}].body", True)
            if kind == "cards" and "icon" in item:
                check_text(item["icon"], f"{label}.items[{i}].icon")
            if kind == "flow" and ("src" in item or "alt" in item):
                check_text(item.get("src"), f"{label}.items[{i}].src")
                check_text(item.get("alt"), f"{label}.items[{i}].alt")
        if kind == "decision":
            check_text(block.get("takeaway"), f"{label}.takeaway")
            if "metric" in block:
                validate_metric(block["metric"], f"{label}.metric")
        if kind == "checklist":
            check_text(block.get("focus"), f"{label}.focus")
            titles = [item["title"] for item in items]
            require(titles.count(block["focus"]) == 1, f"{label}.focus 需要唯一的已有步骤标题")
    elif kind in ("table", "comparison"):
        headers, rows = block.get("headers"), block.get("rows")
        require(isinstance(headers, list) and headers, f"{label}.headers 不能为空")
        require(isinstance(rows, list) and rows, f"{label}.rows 不能为空")
        if kind == "comparison":
            require(len(headers) == 3, f"{label}.headers 需要字段和两个版本名称")
        if "scope" in block:
            check_text(block["scope"], f"{label}.scope")
        for cell in headers:
            check_text(cell, f"{label}.headers 单元格")
        for row in rows:
            require(isinstance(row, list) and len(row) == len(headers), f"{label}.rows 列数须与表头一致")
            for cell in row:
                check_text(cell, f"{label}.rows 单元格", True)
    elif kind == "image":
        check_text(block.get("src"), f"{label}.src")
        check_text(block.get("alt"), f"{label}.alt")
        if "regions" in block:
            validate_regions(block["regions"], f"{label}.regions")
    elif kind == "question":
        for field in ("material", "answer", "evidence"):
            check_text(block.get(field), f"{label}.{field}")
        require(block["evidence"] in block["material"], f"{label}.evidence 需要是原材料的连续引文")
        if "explanation" in block:
            check_text(block["explanation"], f"{label}.explanation", True)


def named_records(records, label):
    require(isinstance(records, list) and records, f"{label} 需要非空数组")
    result = {}
    for row in records:
        require(isinstance(row, dict), f"{label} 的条目须为对象")
        for field in ("id", "label"):
            check_text(row.get(field), f"{label}.{field}")
        require(row["id"] not in result, f"{label} 中有重复 ID {row['id']}")
        result[row["id"]] = row
        if "detail" in row:
            check_text(row["detail"], f"{label}.detail", True)
    return result


def validate_scene(model, label, edition=None):
    require(isinstance(model, dict), f"{label} 需要对象")
    kind, stops = model.get("type"), model.get("stages")
    require(kind in {"regroup", "atlas", "replay", "icon-group"} | EVERYDAY_KINDS | STORY_KINDS | cinema.NAMES.keys(), f"{label}.type 不支持")
    require(isinstance(stops, list) and stops, f"{label}.stages 需要停点")
    summary = model.get("summaryStage", len(stops) - 1)
    require(type(summary) is int and 0 <= summary < len(stops), f"{label}.summaryStage 超出阶段范围")
    for i, stop in enumerate(stops):
        require(isinstance(stop, dict), f"{label}.stages[{i}] 需要对象")
        for field in ("label", "cue"):
            check_text(stop.get(field), f"{label}.stages[{i}].{field}")
        if "notes" in stop:
            check_text(stop["notes"], f"{label}.stages[{i}].notes", True)
    if kind in cinema.NAMES:
        require(edition == "2.0", f'{label} 使用 2.0 镜头，请在课件根节点设置 "edition": "2.0"')
        cinema.validate(model, label, require, check_text, finite)
    elif kind == "icon-group":
        validate_block(dict(model, type="cards"), label)
        require(len(model["items"]) >= 2 and len(stops) == 2,
                f"{label} 需要至少两个并列项，停点为准备和整组出现")
    elif kind in STORY_KINDS:
        validate_block(model, label)
        count = 3 if kind == "checklist" else 2
        require(len(stops) == count, f"{label} 须有 {count} 个讲解停点")
    elif kind in EVERYDAY_KINDS:
        block_kind = dict(focus="table", compare="comparison", walkthrough="flow", reveal="question", zoom="image")[kind]
        validate_block(dict(model, type=block_kind), label)
        if kind == "focus":
            require(len(stops) >= 2 and "row" not in stops[0], f"{label} 第一阶段须为全表，再指定聚焦行")
            for stop in stops[1:]:
                require(type(stop.get("row")) is int and 0 <= stop["row"] < len(model["rows"]), f"{label}.stages.row 超出行范围")
        elif kind == "walkthrough":
            require(len(stops) == 1 + len(model["items"]), f"{label} 需要概览和每一步的停点")
        elif kind == "zoom":
            require("regions" in model and len(stops) == 2 + len(model["regions"]), f"{label} 需要全图、各区域与返回停点")
        else:
            require(len(stops) == 2, f"{label} 需要两个阶段")
    elif kind == "regroup":
        objects = named_records(model.get("objects"), f"{label}.objects")
        for i, stop in enumerate(stops):
            groups = named_records(stop.get("groups"), f"{label}.stages[{i}].groups")
            require(2 <= len(groups) <= 4, f"{label}.stages[{i}] 布局支持两至四组")
            if "layout" in stop:
                require(stop["layout"] == "assembly", f"{label}.stages[{i}].layout 可选 assembly")
                require(len(groups) == 2, f"{label}.stages[{i}] 的 assembly 布局需要桌内与后排两组")
            members = []
            for group in groups.values():
                ids = group.get("members")
                require(isinstance(ids, list) and all(isinstance(v, str) and v in objects for v in ids),
                        f"{label}.groups.members 需要已定义的对象 ID")
                members.extend(ids)
            require(len(members) == len(objects) and set(members) == set(objects),
                    f"{label}.stages[{i}] 各组须恰好覆盖每个对象一次")
    elif kind == "atlas":
        nodes = named_records(model.get("nodes"), f"{label}.nodes")
        roots = [node for node in nodes.values() if node.get("parent") is None]
        require(len(roots) == 1, f"{label}.nodes 需要唯一根节点")
        for node in nodes.values():
            if "layout" in node:
                require(node["layout"] == "flow", f"{label}.nodes.layout 可选 flow")
            parent = node.get("parent")
            visited = {node["id"]}
            while parent is not None:
                require(isinstance(parent, str) and parent in nodes and parent not in visited,
                        f"{label}.nodes 父级无效或形成环路")
                visited.add(parent)
                parent = nodes[parent].get("parent")
            items = node.get("items", [])
            require(isinstance(items, list) and all(isinstance(v, str) for v in items),
                    f"{label}.nodes.items 需要文字列表")
        for stop in stops:
            require(isinstance(stop.get("focus"), str) and stop["focus"] in nodes, f"{label}.stages.focus 需要节点 ID")
    else:
        jobs = named_records(model.get("jobs"), f"{label}.jobs")
        end = 0
        for job in jobs.values():
            for field, lower in (("arrival", 0), ("duration", 1)):
                require(type(job.get(field)) is int and job[field] >= lower, f"{label}.jobs.{field} 需要整数 ≥ {lower}")
        for job in sorted(jobs.values(), key=lambda row: row["arrival"]):
            end = max(end, job["arrival"]) + job["duration"]
        for field in ("unit", "itemLabel", "serverLabel"):
            if field in model:
                check_text(model[field], f"{label}.{field}")
        for stop in stops:
            pos = stop.get("position")
            require(pos in ("divergence", "end") or (type(pos) is int and 0 <= pos <= end),
                    f"{label}.stages.position 需要有效时间点、divergence 或 end")


def validate(deck):
    require(isinstance(deck, dict), "课件根节点需要对象")
    check_text(deck.get("title"), "title")
    require(deck.get("theme", "blue-gold") in {"blue-gold", "slate", "warm"}, "theme 不支持")
    tokens = deck.get("tokens", {})
    require(isinstance(tokens, dict), "tokens 需要对象")
    require(set(tokens) <= {"navy", "accent", "paper", "canvas", "ink", "muted", "line"}, "tokens 存在未知键")
    for key, value in tokens.items():
        check_text(value, f"tokens.{key}")
        require(not any(x in value for x in (";", "{", "}", "<", ">")), f"tokens.{key} 含不允许的字符")
    slides = deck.get("slides")
    require(isinstance(slides, list) and slides, "slides 不能为空")
    seen = set()
    for i, slide in enumerate(slides):
        label = f"slides[{i}]"
        require(isinstance(slide, dict), f"{label} 需要对象")
        sid = slide.get("id")
        require(isinstance(sid, str) and ID_PATTERN.fullmatch(sid), f"{label}.id 需为稳定的小写短横线 ID")
        require(sid not in seen, f"重复页面 ID：{sid}")
        seen.add(sid)
        for field in ("chapter", "title"):
            check_text(slide.get(field), f"{label}.{field}")
        check_text(slide.get("subtitle", ""), f"{label}.subtitle", True)
        check_text(slide.get("notes", ""), f"{label}.notes", True)
        if "say" in slide:
            check_text(slide["say"], f"{label}.say", True)
        if "entrance" in slide:
            require(slide["entrance"] == "chapter", f"{label}.entrance 支持 chapter")
        require(slide.get("layout", "content") in LAYOUTS, f"{label}.layout 不支持")
        require(isinstance(slide.get("minutes", 0), (int, float)) and slide.get("minutes", 0) >= 0, f"{label}.minutes 需为非负数")
        blocks = slide.get("blocks", [])
        require(isinstance(blocks, list), f"{label}.blocks 需要数组")
        for j, block in enumerate(blocks):
            validate_block(block, f"{label}.blocks[{j}]")
        steps = slide.get("steps", [])
        require(isinstance(steps, list), f"{label}.steps 需要数组")
        if "motion" in slide:
            require(not steps, f"{label} 的 motion.stages 已定义页内步骤，请将文字步骤并入阶段提示")
            validate_motion(slide["motion"], f"{label}.motion")
        if "scene" in slide:
            require(not steps and "motion" not in slide, f"{label} 的互动步骤应写在 scene.stages")
            validate_scene(slide["scene"], f"{label}.scene", deck.get("edition"))
            if "position" in slide["scene"]:
                position = slide["scene"]["position"]
                require(type(position) is int and 0 <= position <= len(blocks), f"{label}.scene.position 超出 blocks 插入范围")
        for j, step in enumerate(steps):
            require(isinstance(step, dict), f"{label}.steps[{j}] 需要对象")
            check_text(step.get("title"), f"{label}.steps[{j}].title")
            check_text(step.get("body", ""), f"{label}.steps[{j}].body", True)
    backgrounds.validate(deck)


def embed_images(deck, source_dir):
    def embed(image):
        src = image["src"]
        if src.startswith(("data:", "https://", "http://")):
            return
        path = (source_dir / src).resolve()
        require(path.is_file(), f"图片不存在：{src}")
        mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        image["src"] = f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"

    for slide in deck["slides"]:
        for block in [*slide.get("blocks", []), slide.get("scene", {})]:
            if block.get("type") in ("image", "zoom"):
                embed(block)
            elif block.get("type") in ("flow", "walkthrough"):
                for item in block["items"]:
                    if "src" in item:
                        embed(item)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="UTF-8 deck.json")
    parser.add_argument("output", type=Path, nargs="?", help="输出 HTML")
    parser.add_argument("--outline", action="store_true", help="查看逐页动效建议，不生成 HTML")
    args = parser.parse_args()
    if (args.output is None) != args.outline:
        parser.error("生成 HTML 时请指定输出路径；仅预览大纲时请使用 INPUT --outline")
    deck = json.loads(args.input.read_text(encoding="utf-8-sig"))
    validate(deck)
    slides = deck["slides"]
    plans = []
    for i, slide in enumerate(slides):
        cue, requested = split_cues(slide)
        decision, index, scene = plan_everyday(slide, cue)
        existing = slide.get("scene", {})
        if existing.get("type") in cinema.NAMES:
            stops = " → ".join(stop["label"] for stop in existing["stages"])
            decision = f"2.0 · {cinema.NAMES[existing['type']]}。{stops}"
        starts_chapter = i == 0 or slide["chapter"] != slides[i-1]["chapter"]
        if chapter_entrance(slide, cue, starts_chapter):
            slide["entrance"] = "chapter"
            entrance_note = "章节标题入场。进入本页时，短线和整行标题自动出现。"
            if slide.get("subtitle"):
                entrance_note += "副标题随后出现。"
            decision = entrance_note if decision.startswith("静态") else entrance_note + " " + decision
        else:
            slide.pop("entrance", None)
        plans.append((decision, requested))
        if scene is not None:
            slide["blocks"].pop(index)
            slide["scene"] = scene
    background_plans, background_css = backgrounds.compile_backgrounds(
        deck, args.input.resolve().parent, outline=args.outline)
    for i, (decision, requested) in enumerate(plans):
        slide = slides[i]
        neighbor = slides[i + 1] if i + 1 < len(slides) else None
        transition, carry = compile_carry(slide, neighbor, requested)
        if carry:
            slide["carry"] = carry
        else:
            slide.pop("carry", None)
        if args.outline:
            detail = background_plans.get(slide["id"])
            teaching = f"内容呈现：{decision}" if detail else decision
            print(f"{i + 1:02d}  {slide['title']} ｜ {teaching}" + (f" {transition}" if transition else "")
                  + (f" ｜ 背景：{detail}" if detail else ""))
    if args.outline:
        return
    validate(deck)
    embed_images(deck, args.input.resolve().parent)
    # The published file carries resolved assets, never private local source paths.
    deck.pop("backgroundPolicy", None)
    for slide in slides:
        slide.pop("background", None)
    payload = json.dumps(deck, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    template = (ROOT / "assets" / "deck-shell.html").read_text(encoding="utf-8")
    marker = "/*__BACKGROUND_STYLE__*/"
    require(template.count(marker) == 1, f"模板缺少背景占位符 {marker}")
    template = template.replace(marker, background_css)
    scenes = {s["scene"]["type"] for s in slides if "scene" in s}
    # Optional controller hooks are compiled out of older decks, including their lines.
    if scenes & cinema.NAMES.keys():
        template = template.replace(" /*@cinema*/", "")
    else:
        template = re.sub(r"(?m)^.* /\*@cinema\*/\n", "", template)
    require(template.count("/*__DECK_DATA__*/null") == 1, "模板缺少数据占位符")
    # Existing static decks need neither the visualization code nor the styles.
    has_motion = any("motion" in slide for slide in deck["slides"])
    for marker, name in (("/*__MOTION_STYLE__*/", "motion.css"), ("/*__MOTION_SCRIPT__*/", "motion.js")):
        asset = (ROOT / "assets" / name).read_text(encoding="utf-8") if has_motion else ""
        require(template.count(marker) == 1, f"模板缺少组件占位符 {marker}")
        template = template.replace(marker, asset)
    uses_entrances = ("icon-group" in scenes or any(s.get("entrance") for s in slides) or
                      any(item.get("icon") for s in slides for block in s.get("blocks", [])
                          if block["type"] == "cards" for item in block["items"]))
    for marker, name in (("/*__ENTRANCES_STYLE__*/", "entrances.css"),
                         ("/*__ENTRANCES_SCRIPT__*/", "entrances.js")):
        require(template.count(marker) == 1, f"模板缺少入场占位符 {marker}")
        asset = (ROOT / "assets" / name).read_text(encoding="utf-8") if uses_entrances else ""
        template = template.replace(marker, asset)
    bundles = []
    if scenes & {"atlas", "regroup"}:
        bundles.append("scene-objects")
    if "replay" in scenes:
        bundles.append("scene-replay")
    if scenes & EVERYDAY_KINDS:
        bundles.append("everyday")
    if scenes & STORY_KINDS:
        bundles.append("story-scenes")
    if scenes & cinema.NAMES.keys():
        bundles.append("cinema-controls")
    bundles.extend(name for name, kinds in cinema.BUNDLES.items() if scenes & kinds)
    for marker, names in (("/*__SCENE_STYLE__*/", ["scene-layout.css"] + [b + ".css" for b in bundles]),
                          ("/*__SCENE_SCRIPT__*/", [b + ".js" for b in bundles])):
        require(template.count(marker) == 1, f"模板缺少场景占位符 {marker}")
        template = template.replace(marker, "\n".join((ROOT / "assets" / name).read_text(encoding="utf-8")
                                                      for name in names if scenes))
    has_carry = any(slide.get("carry") for slide in slides)
    has_story_blocks = any(b["type"] in STORY_KINDS | {"metric"} for s in slides for b in s.get("blocks", []))
    for marker, name, needed in (("/*__CONTINUITY_STYLE__*/", "continuity.css", has_carry or scenes & STORY_KINDS or has_story_blocks),
                                 ("/*__CONTINUITY_SCRIPT__*/", "continuity.js", has_carry or "checklist" in scenes)):
        require(template.count(marker) == 1, f"模板缺少跨页占位符 {marker}")
        template = template.replace(marker, (ROOT / "assets" / name).read_text(encoding="utf-8") if needed else "")
    html = template.replace("/*__DECK_DATA__*/null", payload)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(html, encoding="utf-8")
    print(f"已生成 {args.output.resolve()}：{len(deck['slides'])} 页")


if __name__ == "__main__":
    main()
