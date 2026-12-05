"""Turn a grounded speaking cue into one reversible interaction on its source block."""

import re


KINDS = {"focus", "compare", "walkthrough", "reveal", "zoom"}
STORY_KINDS = {"decision", "checklist"}
NAMES = dict(focus="重点聚焦", compare="前后对照", walkthrough="分步讲解", reveal="提问揭晓", zoom="局部放大",
             decision="留下决定", checklist="图标确认")
NAMES["icon-group"] = "并列图标入场"
RULES = {
    "focus": r"先看|再看|只看|单独看|重点看|看这(?:一项|一行)|圈出|留意|关注|点亮|高亮|聚焦|突出|重点放在|看一下|看.{1,18}(?:这|那|一)行",
    "compare": r"先看(?:原|旧)|对(?:比|照|一下)|比(?:一比|一下)|改了哪|前后(?:比较|切换)|比较.{0,8}(?:两版|新旧)|哪(?:里|儿)(?:变了|不同)",
    "walkthrough": r"一步一步|逐步(?:讲|看|展|演)|分步(?:讲|看|展|演)|(?:几步|各步|每一步|个步骤).{0,3}分开讲|先(?:讲|说|看)第[一1][步项]|依次(?:讲|展|说)|按步骤|逐[条项个](?:讲|说明|展开)|一步步|一[项个]一[项个](?:地)?(?:讲|展开|说)",
    "icon-group": r"(?:一起|一并|整组)(?:带出(?:来)?|出现|入场|进场)|一次(?:按键|点击|按一下)?(?:就)?(?:出齐|全出|带出(?:来)?|全部出现)|"
                 r"(?:错开(?:一点|出现|入场)|错峰(?:出现|入场|展示))",
    "chapter": r"(?:章节|章首|本章|这(?:一)?章|新章|封面)(?:页|的)?开场(?:要)?(?:利落|干净|简洁)|"
               r"(?:章节|章首|封面)(?:页)?标题(?:从(?:线下|横线下|基线后|下方))?(?:整行)?(?:揭开|露出|带出|入场)|"
               r"标题从(?:线下|横线下|基线后|下方)(?:整行)?(?:露出|揭开|带出)",
    "reveal": r"先.{0,12}(?:猜|判断|选一下|算一算|算一下|想一想|思考)|(?:再|稍后|等会儿?|最后|按一下|按键|点击)(?:.{0,5})(?:揭晓|公布答案|显示答案)|卖个关子",
    "zoom": r"放大|拉近|看.{0,10}(?:左上角|右上角|左下角|右下角)",
    "decision": r"只(?:留下?|保留)|单独留(?:下|着)|(?:让|把|将).{0,14}(?:决定|结论|行动项).{0,4}留在(?:原地|原位|屏上|屏幕上|画面上)",
    "checklist": r"(?:打(?:上|个)?|画(?:上|出|个)?|落(?:下)?|勾选).{0,3}(?:[对打]?[勾钩]|✓)|"
                 r"(?:[勾钩]|✓).{0,6}(?:落下|画完|出现)|勾选确认|(?:点一下|按一下|打勾).{0,10}(?:已核对|已完成)",
}
STATIC = re.compile(r"(?:这(?:页|张)|整页|全页).{0,6}(?:静态|一次(?:性)?展示|一起(?:看|展示))|"
                    r"一起看就(?:行|好)|直接(?:全部|整页|一起)展示|(?:不用|不要|无需|取消|别加).{0,3}(?:动效|动画|互动)|"
                    r"^(?:静态|一起看|全部展示)[。！!\s]*$")
NEGATION = re.compile(r"(?:不需要|不必|暂不|不想|不用|不要|无需|别|不再).{0,3}$")
ENTRANCE_NEGATION = re.compile(r"(?:不需要|不必|暂不|不想|不用|不要|无需|别|不再)"
                              r"(?:让|把|将|这|那|[一二两三四五六七八九十0-9]|个|项|组|些|张|页|图标|服务|卡片|标题|采用|使用|做|的)*$")
PAIR_HEADERS = re.compile(r"原|旧|前|现行|当前|上周|上月|去年|上期|上版|过去")
AFTER_HEADERS = re.compile(r"新|后|拟议|提议|试行|本周|本月|今年|本期|本版|现在|目前|当前")
ORDINALS = "一二三四五六七八九十"
CLAUSES = re.compile(r"[，,。；;！？!?\n]+|(?:然后|接着|随后|而是)")


def affirmative_matches(kind, clause):
    negation = ENTRANCE_NEGATION if kind in {"chapter", "icon-group"} else NEGATION
    return (m for m in re.finditer(RULES[kind], clause) if not negation.search(clause[:m.start()]))


def requested(kind, cue):
    """Look for an affirmative cue; prose can also explicitly decline an effect."""
    if kind == "walkthrough":
        cue = re.sub(r"讲一项[、，,\s]*(?:就)?展开一项", "一项一项讲", cue)
    return any(match for clause in CLAUSES.split(cue) for match in affirmative_matches(kind, clause))


def chapter_entrance(slide, cue, chapter_start):
    """This entrance belongs to page navigation, independently of in-page stages."""
    if STATIC.search(cue):
        return False
    if slide.get("entrance") == "chapter":
        return True
    return (chapter_start or slide.get("layout") == "cover") and requested("chapter", cue)


def stop(label, cue, **extra):
    return {"label": label, "cue": cue, **extra}


def named_targets(labels, cue):
    """Match labels in speaking order, preferring the longer label at an overlap."""
    hits = sorted((cue.find(label), -len(label), i) for i, label in enumerate(labels) if label and label in cue)
    result, end = [], -1
    for start, length, i in hits:
        if start >= end:
            if labels.count(labels[i]) > 1:
                return []
            result.append(i)
            end = start - length
    return result


def row_references(labels, cue):
    matches = named_targets(labels, cue)
    if matches:
        return matches
    ordinal = re.search(r"第(\d+|[一二三四五六七八九十])行", cue)
    if ordinal:
        raw = ordinal[1]
        index = (int(raw) if raw.isdigit() else ORDINALS.index(raw) + 1) - 1
        return [index] if 0 <= index < len(labels) else []
    fragment = re.search(r"(?:先看|单独看|重点看|关注|突出|点亮|聚焦|高亮)[「“\s]*(.{1,16}?)[」”\s]*(?:这[一条]?行|那[一条]?行|这一项|这项)", cue)
    if fragment:
        matches = [i for i, name in enumerate(labels) if fragment[1] in name]
        if len(matches) == 1:
            return matches
    return []


def row_targets(rows, cue):
    labels = [row[0] for row in rows]
    selected = []
    for clause in CLAUSES.split(cue):
        verb = next(affirmative_matches("focus", clause), None)
        if not verb:
            continue
        matches = row_references(labels, clause[verb.start():])
        if not matches and re.search(r"把|将|讲到|值得|需要", clause[:verb.start()]):
            # Also allow “把退款率点亮” or “讲到退款率时单独高亮” with the noun first.
            matches = named_targets(labels, clause[:verb.start()])
        selected.extend(i for i in matches if i not in selected)
    return selected


def comparable(block):
    if block["type"] == "comparison":
        return True
    headers = block.get("headers", [])
    return (block["type"] == "table" and len(headers) == 3
            and PAIR_HEADERS.search(headers[1]) and AFTER_HEADERS.search(headers[2]))


def corner_regions(cue):
    """Crop only the geometric area the speaker names, without inferring image contents."""
    labels = []
    for clause in CLAUSES.split(cue):
        action = next(affirmative_matches("zoom", clause), None)
        if not action:
            continue
        for name in re.findall(r"(?:左上|右上|左下|右下)角", clause[action.start():]):
            if name not in labels:
                labels.append(name)
    size = .55
    return [{"label":name, "x":0 if name.startswith("左") else 1-size,
             "y":0 if name[1] == "上" else 1-size, "w":size, "h":size} for name in labels]


def supported(block, cue):
    kind = block["type"]
    if kind in STORY_KINDS:
        return [kind]
    if kind == "cards" and len(block["items"]) >= 2:
        return ["icon-group", "walkthrough"] if all(item.get("body", "").strip() for item in block["items"]) else ["icon-group"]
    if kind == "table" and any(row[0].strip() for row in block["rows"]):
        return ["focus", "compare"] if comparable(block) else ["focus"]
    if kind == "comparison":
        return ["compare"]
    if kind == "flow" and all(item.get("body") or item.get("src") for item in block["items"]):
        return ["walkthrough"]
    if kind == "question":
        return ["reveal"]
    if kind == "image" and (block.get("regions") or corner_regions(cue)):
        return ["zoom"]
    return []


def zoom_targets(regions, cue):
    labels = [region["label"] for region in regions]
    matches = named_targets(labels, cue)
    if matches:
        return matches
    if re.search(r"[「“].+?[」”]", cue):
        return []
    for word, left, top in (("左上角", True, True), ("右上角", False, True),
                            ("左下角", True, False), ("右下角", False, False)):
        if word in cue:
            matches = [i for i, r in enumerate(regions)
                       if ((r["x"] + r["w"] / 2 < .5) == left and (r["y"] + r["h"] / 2 < .5) == top)]
            return matches if len(matches) == 1 else []
    if re.search(r"依次放大|逐个放大|放大(?:所有|各个|每个)(?:细节|区域)", cue):
        return list(range(len(regions)))
    if len(regions) == 1 and re.search(r"放大(?:看(?:看|一下)?|此处|这里|这一处|细节|一下)?[，。！？、；;\s]*$", cue):
        return [0]
    return []


KEEP_TEXT = re.compile(r"(?:只(?:留下?|保留)|单独留(?:下|着))\s*[：:]?\s*"
                       r"(?:[“「『《‘\x22](?P<quoted>[^”」』》’\x22]+)[”」』》’\x22]|(?P<plain>[^。！？!?；;\n]+))")
GENERIC_TAKEAWAY = re.compile(r"(?:(?:这|那|本|下|上)(?:页|次|周|期|章|项|个|条)|我们|大家|要做|最后|最终|关键|主要|核心|的)*"
                              r"(?:决定|决策|结论|行动项|建议)")


def matches_takeaway(cue, takeaway):
    """A quoted or named decision must be the one actually present on the page."""
    trim = " \t\r\n，,。.!！?？；;：:"
    for match in KEEP_TEXT.finditer(cue):
        if NEGATION.search(cue[:match.start()]):
            continue
        quoted = match["quoted"]
        text = (quoted or match["plain"]).strip(trim)
        if quoted is None and GENERIC_TAKEAWAY.fullmatch(re.split("[，,]", text)[0]):
            continue
        if text != takeaway.strip(trim):
            return False
    return True


def make_scene(kind, block, cue):
    base = {key: value for key, value in block.items() if key != "type"}
    if kind == "icon-group":
        count = re.search(r"(?:这|那|把|让|共|有|^)([二两三四五六七八九十]|\d+)(?:项|个)(?:服务|图标|模块|要点|项目|能力|部门)?", cue)
        if count:
            raw = count[1].replace("两", "二")
            expected = int(raw) if raw.isdigit() else ORDINALS.index(raw) + 1
            if expected != len(base["items"]):
                return None
        if re.search(r"(?:无需|不必|不要|不用|别)(?:做|让)?(?:图标)?(?:错开|错峰)", cue):
            return None
        names = "、".join(item["title"] for item in base["items"])
        stages = [stop("准备介绍", "先交代本页主题，准备好后按一次 ↓。"),
                  stop("整组出现", f"一次呈现{names}，可以继续讲解。")]
    elif kind == "decision":
        if not matches_takeaway(cue, base["takeaway"]):
            return None
        stages = [stop("分析依据", "结合本页材料说明决定的原因。"),
                  stop("留下决定", base["takeaway"])]
    elif kind == "checklist":
        titles = [item["title"] for item in base["items"]]
        named = named_targets(titles, cue)
        index = titles.index(base["focus"])
        if named and index not in named:
            return None
        stages = [stop("待核对", f"先看「{titles[index]}」的要求。"),
                  stop("确认完成", f"确认「{titles[index]}」已完成。")]
        if index + 1 < len(titles):
            stages.append(stop(titles[index + 1], f"把勾留在「{titles[index]}」旁边，转到「{titles[index + 1]}」。"))
        else:
            stages.append(stop("核对完成", f"把勾留在「{titles[index]}」旁边，完成本项核对。"))
    elif kind == "focus":
        indices = row_targets(base["rows"], cue)
        if not indices:
            return None
        stages = [stop("查看全表", "先看表头与各项数据。")]
        for index in indices:
            name = base["rows"][index][0]
            stages.append(stop(f"看{name}", f"在原表中突出「{name}」这一行。", row=index))
    elif kind == "compare":
        _, before, after = base["headers"]
        stages = [stop(before, f"先看「{before}」一列。"), stop(after, f"换到「{after}」，看哪些字段发生了变化。")]
    elif kind == "walkthrough":
        items = base["items"]
        overview = (stop("查看全部项目", "先看各项名称，再按顺序展开。") if block["type"] == "cards"
                    else stop("查看全部步骤", "先交代这几步的顺序。"))
        stages = [overview]
        stages.extend(stop(item["title"], item.get("body") or item["title"]) for item in items)
    elif kind == "reveal":
        stages = [stop("留给大家判断", "先读材料，留出作答时间。"), stop("揭晓并标出依据", f"公布答案，并指出「{base['evidence']}」。")]
    else:
        if base.get("regions"):
            indices = zoom_targets(base["regions"], cue)
            if not indices:
                return None
            base["regions"] = [base["regions"][i] for i in indices]
        else:
            base["regions"] = corner_regions(cue)
            if not base["regions"]:
                return None
        stages = [stop("查看全图", "先交代这张图的全貌。")]
        stages.extend(stop(r["label"], r.get("detail") or f"放大「{r['label']}」。") for r in base["regions"])
        stages.append(stop("回到全图", "回到全图，确认刚才看的位置。"))
    return dict(base, type=kind, stages=stages)


def example_cue(kind, block):
    if kind == "icon-group":
        return "这几项一起带出来，我接着讲。"
    if kind == "decision":
        return "讲完依据，只留下本页的决定。"
    if kind == "checklist":
        return f"讲到「{block['focus']}」，让勾落下来，再进入下一步。"
    if kind == "focus":
        name = next(row[0] for row in block["rows"] if row[0].strip())
        return f"先看「{name}」这一行。"
    if kind == "compare":
        _, before, after = block["headers"]
        return f"对比「{before}」和「{after}」，看看改了哪儿。"
    if kind == "walkthrough":
        return f"一共 {len(block['items'])} 步，先讲第一步「{block['items'][0]['title']}」。"
    if kind == "reveal":
        return "先让大家判断，稍后揭晓答案和原文依据。"
    return f"放大「{block['regions'][0]['label']}」，再回到全图。"


def summary(scene):
    kind, stages = scene["type"], scene["stages"]
    if kind == "icon-group":
        names = "、".join(item["title"] for item in scene["items"])
        return f"按一次 ↓，让{names}的图标和名称错峰出现，整组停在屏上。"
    if kind == "decision":
        return f"先讲依据。按一次 ↓ 收起分析，原位保留「{scene['takeaway']}」。"
    if kind == "checklist":
        result = f"按一次 ↓，在「{scene['focus']}」落勾。再按一次 ↓，把标记收在步骤标题旁"
        return result + ("。" if scene["items"][-1]["title"] == scene["focus"] else f"，再讲「{stages[-1]['label']}」。")
    if kind == "focus":
        names = "、".join(scene["rows"][s["row"]][0] for s in stages if "row" in s)
        return f"先展示全表，讲到「{names}」时单独点亮对应行。"
    if kind == "compare":
        changed = [row[0] for row in scene["rows"] if row[1] != row[2]]
        return f"从「{stages[0]['label']}」切到「{stages[1]['label']}」" + (f"，标出{'、'.join(changed)}。" if changed else "，两版各字段一致。")
    if kind == "walkthrough":
        return "保留各项标题，每按一次 ↓，依次展开" + "、".join(r["title"] for r in scene["items"]) + "。"
    if kind == "reveal":
        return f"先展示判断材料，作答后揭晓「{scene['answer']}」，并在原文标出「{scene['evidence']}」。"
    return "从全图放大" + "、".join(r["label"] for r in scene["regions"]) + "，最后回到全图。"


def plan(slide, cue=None):
    """Return (outline decision, source index, compiled scene); never mutate the input."""
    if slide.get("scene") or slide.get("motion") or slide.get("steps"):
        return "保留 · 使用本页已有的讲解步骤。", None, None
    if cue is None:
        cue = (slide.get("say") or slide.get("notes", "")).strip()
    if STATIC.search(cue):
        return "静态 · 按讲法一起展示整页。", None, None
    blocks = slide.get("blocks", [])
    candidates = [(i, kind) for i, block in enumerate(blocks) for kind in supported(block, cue)]
    requests = {kind for kind in KINDS | STORY_KINDS | {"icon-group"} if requested(kind, cue)}
    matches = []
    for i, kind in candidates:
        if kind in requests:
            scene = make_scene(kind, blocks[i], cue)
            if scene:
                matches.append((i, scene))
    if len(matches) == 2 and matches[0][0] == matches[1][0] and {s["type"] for _, s in matches} == {"focus", "compare"}:
        # A named row in a week-over-week table already contains both values.
        matches = [(i, s) for i, s in matches if s["type"] == "focus"]
    if len(matches) == 1:
        i, scene = matches[0]
        scene["position"] = i
        return f"采用 · {NAMES[scene['type']]}。{summary(scene)}", i, scene
    if matches:
        return "静态 · 有多个可用目标。可在讲法中只点名本页要操作的一项材料。", None, None
    if "decision" in requests and any(kind == "decision" for _, kind in candidates):
        return "静态 · 要保留的句子与本页决定不同。可在讲法中引用材料里的决定原句。", None, None
    if requests:
        return "静态 · 讲法与材料中的对象没有唯一对应。可写出具体行名、区域名，或补齐比较材料。", None, None
    if candidates and not slide.get("say") and not any(neg in cue for neg in ("不用", "不要", "无需", "不必", "不需要")):
        i, kind = candidates[0]
        if comparable(blocks[i]):
            kind = "compare"
        return f"建议 · 本页将静态展示；若需{NAMES[kind]}，讲法可写「{example_cue(kind, blocks[i])}」", None, None
    return "静态 · 一次展示本页材料。", None, None
