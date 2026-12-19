export const pages = {
  home: {
    title: "山湖漫游记",
    theme: "sunset",
    label: "自然手记  /  第 01 期",
    subtitle: "从松林的第一束光，到湖畔的满天星。",
    next: "forest",
  },
  forest: {
    title: "晨雾里的松林",
    theme: "morning",
    label: "06:30  /  林间小径",
    subtitle: "踩着松针走进林子，听清晨的第一声鸟鸣。",
    paragraphs: [
      "天还没亮透，木栈道的边缘就亮起了一排小灯。凑近一看，是松针上的水珠，每一滴都倒映着一小块天。",
      "走到第一处弯道，我们停下来收起了地图。左边有细碎的沙沙声，右边传来一短一长的鸟叫，远远近近，像有人在对暗号。",
      "一只松鼠沿着树干跑到半腰。它抱着比脑袋还大的松果，停在一块长满青苔的树瘤上，低头看了看我们。",
      "雾散的时候，光斜斜地照进林间。前面两棵树之间露出一片细长的蓝，湖就在坡下。",
    ],
    next: "lake",
  },
  lake: {
    title: "在湖岸等日落",
    theme: "sunset",
    label: "17:40  /  西岸码头",
    subtitle: "找一张朝西的长椅，看山影一点点落进水里。",
    paragraphs: [
      "沿着石阶走到尽头，木码头就在芦苇丛后面。长椅被晒得暖暖的，水面上还有最后几艘收帆的小船。",
      "太阳落到山脊上时，整个湖面被分成两半。靠岸的水还是蓝绿色，远处已经浮起一层铜色的光。",
      "一条小鱼跃出水面，圆形的波纹把夕阳的倒影切成一片片。等水面重新平静，山顶只剩下一条细细的亮边。",
      "我们还没打算离开。对岸的灯一盏盏亮起，头顶的天色渐渐深了，今晚的最后一站就在这里。",
    ],
    next: "stars",
  },
  stars: {
    title: "山谷的第一颗星",
    theme: "night",
    label: "20:15  /  湖畔草坡",
    subtitle: "等眼睛习惯黑暗，把山脊当成星空的边框。",
    paragraphs: [
      "刚从码头的灯光下走出来，夜空像一整块深蓝色的绒布。我们在草坡上铺好垫子，把手电筒关掉。",
      "第一颗星出现在两座山峰之间。再过一会儿，周围多出几粒微弱的光点，有几颗连成一把小勺。",
      "风停了，湖面也映出一片星空。偶尔有水鸟从岸边游过，身后拖着一条摇摇晃晃的光带。",
      "回程路上，清晨曾经闪闪发亮的松针已经藏进树影里。沿着来时的木栈道，今天的漫游正好绕了一圈。",
    ],
    next: "home",
  },
};

export const chapters = Object.keys(pages).filter((id) => id !== "home");
export const address = (id) =>
  "lizi.local/journal/" + (id === "home" ? "" : id);

export class BrowserDrive {
  constructor() {
    this.history = [{ id: "home", progress: 0 }];
    this.index = 0;
  }

  get current() {
    return this.history[this.index];
  }

  canOpen(target) {
    if (target === "back") return this.index > 0;
    if (target === "forward") return this.index + 1 < this.history.length;
    return Object.hasOwn(pages, target) && target !== this.current.id;
  }

  open(target) {
    if (!this.canOpen(target)) return false;
    if (target === "back") this.index--;
    else if (target === "forward") this.index++;
    else {
      this.index++;
      this.history.splice(this.index);
      this.history.push({ id: target, progress: 0 });
    }
    return true;
  }

  scrollTo(progress) {
    this.current.progress = Math.max(0, Math.min(progress, 1));
  }

  swipe(direction, step) {
    if (!["left", "right"].includes(direction) || !(step > 0)) {
      return { response: "无法滚动", tone: "warning" };
    }
    return this.scrollBy(direction === "right" ? step : -step);
  }

  scrollBy(delta) {
    const later = delta > 0;
    const before = this.current.progress;
    this.scrollTo(before + delta);
    const changed = this.current.progress !== before;
    return {
      response: changed
        ? later
          ? "向下滚动"
          : "向上滚动"
        : later
          ? "已到页底"
          : "已到页首",
      tone: changed ? "success" : "warning",
    };
  }
}
