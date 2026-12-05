"""Opt-in scene models for the cinematic edition."""

import math
import re

NAMES = {
    "curve-ribbon": "弯曲纸带",
    "wire-shape": "线框换形",
    "growth-series": "增长推演",
    "split-reveal": "拖动对照",
    "kinetic-type": "重力文字",
}
BUNDLES = {
    "cinema-space": {"curve-ribbon", "wire-shape"},
    "cinema-data": {"growth-series", "split-reveal"},
    "cinema-type": {"kinetic-type"},
}


def validate(model, label, require, check_text, finite):
    """The deck validator has already checked stop labels, cues, and summaryStage."""
    def int_range(value, low, high, field):
        require(type(value) is int and low <= value <= high,
                f"{label}.{field} 需要 {low} 到 {high} 的整数")
        return value

    def color(record, field):
        if "color" in record:
            value = record["color"]
            require(isinstance(value, str) and re.fullmatch(r"#[\da-fA-F]{6}", value, re.ASCII),
                    f"{label}.{field}.color 需要 #rrggbb 颜色")

    kind = model["type"]
    for i, stop in enumerate(model["stages"]):
        field = f"stages[{i}]"
        int_range(stop.get("value"), 0, 100, field + ".value")
        if kind == "wire-shape":
            require(stop.get("shape") in ("torus", "knot", "sphere"),
                    f"{label}.{field}.shape 需要 torus、knot 或 sphere")
            color(stop, field)

    if kind == "curve-ribbon":
        cards = model.get("cards")
        require(isinstance(cards, list) and 2 <= len(cards) <= 8,
                f"{label}.cards 需要 2 到 8 张内容卡")
        for i, card in enumerate(cards):
            field = f"cards[{i}]"
            require(isinstance(card, dict), f"{label}.{field} 需要对象")
            for key in ("title", "body"):
                check_text(card.get(key), f"{label}.{field}.{key}")
            color(card, field)
    elif kind == "growth-series":
        start = finite(model.get("start"), label + ".start")
        require(start > 0, f"{label}.start 必须大于零")
        periods = int_range(model.get("periods"), 2, 24, "periods")
        low = int_range(model.get("rateMin"), 0, 100, "rateMin")
        high = int_range(model.get("rateMax"), 0, 100, "rateMax")
        require(low < high, f"{label}.rateMax 须大于 rateMin")
        require(math.isfinite(start * (1 + high / 100) ** (periods - 1)),
                f"{label} 的末期数值过大")
        check_text(model.get("unit"), label + ".unit")
    elif kind == "split-reveal":
        categories = model.get("categories")
        require(isinstance(categories, list) and 2 <= len(categories) <= 12,
                f"{label}.categories 需要 2 到 12 个类别")
        for i, name in enumerate(categories):
            check_text(name, f"{label}.categories[{i}]")
        for field in ("beforeLabel", "afterLabel", "unit"):
            check_text(model.get(field), f"{label}.{field}")
        for key in ("before", "after"):
            values = model.get(key)
            require(isinstance(values, list) and len(values) == len(categories),
                    f"{label}.{key} 须与 categories 等长")
            for i, value in enumerate(values):
                require(finite(value, f"{label}.{key}[{i}]") >= 0,
                        f"{label}.{key}[{i}] 需要非负数")
    elif kind == "kinetic-type":
        value = model.get("text")
        check_text(value, label + ".text")
        require(1 <= len("".join(value.split())) <= 16,
                f"{label}.text 需要 1 到 16 个非空白字符")
