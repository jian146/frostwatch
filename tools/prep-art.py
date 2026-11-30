#!/usr/bin/env python3
"""把第三方平台出的图处理成 frostwatch-demo 可直接使用的素材。

用法：
    python tools/prep-art.py --type embermage art/_raw/xxx.png

    抠背景 -> 缩放到内容高 131 -> 贴到 144x144、脚底 y=137、水平居中
    输出 art/<type>-model.png

    这张图同时用于战场模型、名册小方框、单位面板头像、商店卡，
    所以不再需要单独的半身像或立绘。

    --bg auto|white|green   抠图判据，默认 auto（看四边颜色自己选）
    --keep                  只分析不写文件，用来预览 bbox 和偏差

为什么要有这个脚本：出图平台给的图尺寸任意、背景是白幕或绿幕、
人物在图里的大小和位置每次都不一样。而游戏里战场模型是整张 144 图被等比缩放后
直接贴上去的，脚底基线固定在 y=137，所以这些必须在对齐阶段一次做掉，
否则会出现人物悬空、陷地、或缩到屏幕上一团糊。
"""

import argparse
import os
import sys
from collections import deque

try:
    from PIL import Image
except ImportError:
    sys.exit("需要 Pillow：pip install pillow")

# 游戏里所有战场模型的共同基线：内容底部压在 y=137，画布 144。
# 顶部留 7px 是给血条/选中圈让位的，和现有 9 个模型保持一致。
CANVAS = 144
BASELINE_Y = 137
CONTENT_H = BASELINE_Y - 6  # 131，现有模型的实测内容高度

# 抠图时用的"魔法色"。选一个原图里几乎不可能出现的值，
# 泛洪填完之后统一转成 alpha=0。比直接填透明可靠，因为 PIL 的 floodfill 只能填颜色。
MAGIC = (1, 254, 2)


def flood_background(im, mode="auto", tolerance=18):
    """从四条边泛洪，把连通的背景色刷成 MAGIC，再转成透明。

    只从边缘出发是关键：人物身上可能有和背景同色的高光（白甲、白毛），
    如果全图按颜色匹配会把它们一起挖空。从四边泛洪只会吃掉"和外界连通"的区域。
    """
    im = im.convert("RGB")
    w, h = im.size
    px = im.load()

    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    # 判据是"四角之间是否一致"，不是"单个颜色是否饱和"。
    # 绿幕本身通道差很大（16,190,60），拿单色通道差去比会误判。
    spread = max(max(c[i] for c in corners) - min(c[i] for c in corners) for i in range(3))
    if spread > 40:
        raise SystemExit(
            "四角颜色差异过大（%s），背景可能不是纯色，或者是棋盘格假透明。\n"
            "请回到出图平台，用纯白或纯绿背景重新生成。" % (corners,)
        )

    if mode == "auto":
        r, g, b = corners[0]
        mode = "green" if (g > 90 and g - max(r, b) > 35) else "white"

    def is_bg(c):
        r, g, b = c
        if mode == "green":
            return g > 80 and g - max(r, b) > 30
        # 白幕判据放宽一点：出图常有轻微灰底和边缘渐变
        return min(c) >= 255 - tolerance - 40 and max(c) - min(c) <= 26

    seen = bytearray(w * h)
    queue = deque()
    # 四条边全部入队，避免背景被主体分成两块时漏掉一侧
    for x in range(w):
        for y in (0, h - 1):
            queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            queue.append((x, y))

    hit = 0
    while queue:
        x, y = queue.popleft()
        if x < 0 or y < 0 or x >= w or y >= h:
            continue
        idx = y * w + x
        if seen[idx]:
            continue
        seen[idx] = 1
        if not is_bg(px[x, y]):
            continue
        px[x, y] = MAGIC
        hit += 1
        queue.append((x + 1, y))
        queue.append((x - 1, y))
        queue.append((x, y + 1))
        queue.append((x, y - 1))

    if hit < w * h * 0.05:
        raise SystemExit(
            "只抠掉了 %.1f%% 的像素，背景多半不是纯色。\n"
            "请用纯白或纯绿背景重新出图，或改用 --bg white/green 指定判据。"
            % (hit * 100.0 / (w * h))
        )

    out = im.convert("RGBA")
    outpx = out.load()
    for y in range(h):
        for x in range(w):
            if outpx[x, y][:3] == MAGIC:
                outpx[x, y] = (0, 0, 0, 0)
    return out


def trim(im):
    """裁到不透明内容的边界。bbox 为 None 说明整张都被抠空了。"""
    bbox = im.getbbox()
    if not bbox:
        raise SystemExit("抠完背景后整张图是空的，检查一下判据或原图。")
    return im.crop(bbox), bbox


def to_model(src, out_path):
    im, bbox = trim(src)
    w, h = im.size

    # 按内容高度等比缩放。用高度而不是宽度做基准，是因为长武器会让宽度变化很大，
    # 按宽度缩放会让拿短兵器的人物忽大忽小。
    scale = CONTENT_H / h
    # 宽度超过画布时按宽度回退，避免长矛被切掉。
    # 两把尺子取更小的那个，等于"在画布内尽可能放大"。
    if w * scale > CANVAS - 8:
        scale = (CANVAS - 8) / w
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    im = im.resize((nw, nh), Image.LANCZOS)

    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    # 水平居中：内容中心对齐 x=72。脚底对齐 BASELINE_Y。
    x = round((CANVAS - nw) / 2)
    y = BASELINE_Y - nh
    canvas.paste(im, (x, y), im)
    canvas.save(out_path)

    return {
        "size": canvas.size,
        "content": (nw, nh),
        "content_top": y,
        "content_bottom": y + nh,
        "center_offset": round(x + nw / 2 - CANVAS / 2, 1),
        "src_bbox": bbox,
    }


def main():
    ap = argparse.ArgumentParser(description="把出图平台的全身图转成游戏素材")
    ap.add_argument("src")
    ap.add_argument("--type", required=True, help="兵种 id，必须和 engine.js 一致")
    ap.add_argument("--bg", choices=["auto", "white", "green"], default="auto")
    ap.add_argument("--keep", action="store_true", help="只分析，不写文件")
    args = ap.parse_args()

    if not os.path.exists(args.src):
        sys.exit("找不到源文件：" + args.src)

    art = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art")
    art = os.path.normpath(art)

    # 必须先抠背景，否则贴到战场上是一块白/绿方块，缩到名册方框里也是一块色块。
    src = flood_background(Image.open(args.src), args.bg)
    out = os.path.join(art, args.type + "-model.png")
    if args.keep:
        tmp = os.path.join(art, ".preview-" + args.type + "-model.png")
        info = to_model(src, tmp)
        os.remove(tmp)
    else:
        info = to_model(src, out)

    print(("[预览] " if args.keep else "已写入 ") + os.path.relpath(out))
    for k, v in info.items():
        print("  %-14s %s" % (k, v))

    # 交付前自检，把不合格项直接打出来，省得进了游戏才发现。
    h = info["content"][1]
    off = abs(info["center_offset"])
    problems = []
    if not 128 <= h <= 134:
        # 矮壮单位（迫击炮 107、山丘 118）本来就矮，这个提示不是错误，
        # 但需要人工确认 topGap，否则血条会飘在头顶上方。
        problems.append("内容高度 %d 不在 128–134（矮单位可忽略，但要调 topGap）" % h)
    if off > 8:
        problems.append("水平偏心 %.1fpx > 8px" % off)
    if info["content_bottom"] != BASELINE_Y:
        problems.append("脚底 %d 不是 %d" % (info["content_bottom"], BASELINE_Y))
    if problems:
        print("  [注意] " + "；".join(problems))
    else:
        print("  [通过] 尺寸/基线/居中 全部符合规格")


if __name__ == "__main__":
    main()
