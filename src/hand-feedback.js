import * as T from "three";
import { address, chapters, pages } from "./hand-drive";
import { landscape } from "./hand-landscape";

const width = 1000;
const height = 760;
const top = 88;
const viewHeight = 584;
const ink = "#163939";
const green = "#126559";
const scale = 1.5;
const controls = ["back", "forward", "home"];

function surface(size) {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = size * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.textBaseline = "middle";
  return context;
}

function box(context, left, offset, span, depth, color, radius = 0) {
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(left, offset, span, depth, radius);
  context.fill();
}

function text(context, value, left, center, size, color = ink, bold = false) {
  context.font =
    (bold ? "bold " : "") + size + 'px "Microsoft YaHei", sans-serif';
  context.fillStyle = color;
  context.fillText(value, left, center);
}

function renderPage(id, content) {
  const page = pages[id];
  const links = [];
  function link(target, label, offset, span, color, foreground) {
    links.push({ target, left: 48, offset, span, depth: 72 });
    box(content, 48, offset, span, 72, color, 30);
    text(content, label + "   →", 76, offset + 36, 33, foreground, true);
  }

  box(content, 0, 0, width, content.canvas.height / scale, "#fffefa");
  content.drawImage(landscape(page.theme), 0, 0, width, 340);
  const shade = content.createLinearGradient(0, 0, 810, 0);
  shade.addColorStop(0, "#082e33eb");
  shade.addColorStop(1, "#082e3300");
  box(content, 0, 0, width, 340, shade);
  text(content, page.label, 48, 58, 30, "#ffe4ac", true);
  text(content, page.title, 48, 131, 58, "white", true);
  text(content, page.subtitle, 48, 200, 31, "white");
  let offset = 388;
  if (id === "home") {
    link(page.next, "从清晨出发", 243, 292, "#fff5d8", ink);
    text(content, "漫游目录", 48, offset, 34, ink, true);
    offset += 42;
    for (const chapter of chapters) {
      const entry = pages[chapter];
      links.push({ target: chapter, left: 34, offset, span: 916, depth: 178 });
      content.drawImage(
        landscape(entry.theme),
        840,
        0,
        840,
        600,
        48,
        offset + 22,
        185,
        132,
      );
      text(content, entry.label, 263, offset + 40, 26, green);
      text(content, entry.title + "   ↗", 263, offset + 87, 39, green, true);
      text(content, entry.subtitle, 263, offset + 136, 27);
      offset += 184;
      box(content, 48, offset, 888, 2, "#dde8e2");
    }
  } else {
    content.font = '35px "Microsoft YaHei", sans-serif';
    for (const paragraph of page.paragraphs) {
      let line = "";
      for (const character of paragraph) {
        if (
          content.measureText(line + character).width > 840 &&
          !"，。！？、".includes(character)
        ) {
          text(content, line, 58, offset, 35);
          offset += 57;
          line = "";
        }
        line += character;
      }
      text(content, line, 58, offset, 35);
      offset += 82;
    }
    const label =
      page.next === "home" ? "返回目录" : "下一篇 · " + pages[page.next].title;
    link(page.next, label, offset, 520, green, "white");
    offset += 80;
  }
  return { id, links, image: content.canvas, limit: offset + 36 - viewHeight };
}

export function createBrowserPanel(scene, drive) {
  const context = surface(height);
  const content = surface(1600);
  const map = new T.CanvasTexture(context.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const panel = new T.Mesh(
    new T.PlaneGeometry(1.32, (1.32 * height) / width),
    new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
  );
  panel.name = "virtual-browser";
  scene.add(panel);
  const cursor = new T.Mesh(
    new T.RingGeometry(0.009, 0.015, 32),
    new T.MeshBasicMaterial({
      color: 0xffb343,
      transparent: true,
      depthWrite: false,
    }),
  );
  cursor.renderOrder = 2;
  const outline = new T.Mesh(
    new T.RingGeometry(0.007, 0.017, 32),
    new T.MeshBasicMaterial({
      color: 0x193739,
      transparent: true,
      depthWrite: false,
    }),
  );
  outline.renderOrder = 1;
  cursor.add(outline);
  panel.add(cursor);
  const ray = new T.Raycaster();
  const toolbar = controls.map((target, index) => ({
    target,
    left: 16 + index * 78,
    offset: 9,
    span: 72,
    depth: 70,
  }));
  let page;
  let scroll = 0;
  let hover;
  let previous;
  let placed = false;

  function reset() {
    panel.visible = placed = false;
    page = null;
    hover = previous = null;
  }
  reset();

  function update(viewer, delta) {
    const { position, orientation } = viewer.transform;
    ray.ray.origin.copy(position);
    ray.ray.direction.set(0, 0, -1).applyQuaternion(orientation);
    if (!placed) {
      panel.position.copy(position).addScaledVector(ray.ray.direction, 0.89);
      panel.lookAt(ray.ray.origin);
      placed = true;
    }
    panel.visible = true;
    panel.updateMatrixWorld();
    const entry = drive.current;
    if (page?.id !== entry.id) {
      page = renderPage(entry.id, content);
      scroll = entry.progress * page.limit;
    }
    const goal = entry.progress * page.limit;
    scroll += (goal - scroll) * (1 - Math.exp(-delta * 16));
    if (Math.abs(goal - scroll) < 1) scroll = goal;
    const hit = ray.intersectObject(panel, false)[0];
    cursor.visible = Boolean(hit);
    hover = null;
    if (!hit) return null;
    cursor.position.copy(panel.worldToLocal(hit.point));
    cursor.position.z = 0.003;
    const horizontal = hit.uv.x * width;
    const vertical = (1 - hit.uv.y) * height;
    const toolbarHit = vertical < top;
    const offset = toolbarHit ? vertical : vertical - top + scroll;
    const links = toolbarHit ? toolbar : page.links;
    if (vertical < top + viewHeight && scroll === goal) {
      hover = links.find(
        (link) =>
          drive.canOpen(link.target) &&
          horizontal >= link.left &&
          horizontal <= link.left + link.span &&
          offset >= link.offset &&
          offset <= link.offset + link.depth,
      );
    }
    cursor.material.color.setHex(hover ? 0x10d6a0 : 0xe58f27);
    return hover?.target;
  }

  function draw(feedback) {
    const progress = Math.round((100 * scroll) / page.limit);
    const key = [
      page.id,
      Math.round(scroll),
      hover?.offset,
      feedback.input,
      feedback.response,
      feedback.tone,
    ].join("|");
    if (key === previous) return;
    previous = key;
    context.clearRect(0, 0, width, height);
    box(context, 0, 0, width, height, "#f3f8f5", 32);
    for (const [index, label] of ["←", "→", "⌂"].entries()) {
      text(
        context,
        label,
        30 + index * 78,
        42,
        46,
        drive.canOpen(controls[index]) ? ink : "#9db4ae",
        true,
      );
    }
    box(context, 260, 12, 590, 64, "white", 28);
    text(context, address(page.id), 288, 44, 32);
    text(context, progress + "%", 875, 44, 32, green, true);
    context.drawImage(
      page.image,
      0,
      Math.round(scroll * scale),
      width * scale,
      viewHeight * scale,
      0,
      top,
      width,
      viewHeight,
    );
    if (hover) {
      const menu = toolbar.includes(hover);
      context.save();
      if (!menu) {
        context.beginPath();
        context.rect(0, top, width, viewHeight);
        context.clip();
      }
      const offset = menu ? hover.offset : top + hover.offset - scroll;
      box(
        context,
        hover.left,
        offset,
        hover.span,
        hover.depth,
        "#40dfb333",
        20,
      );
      context.lineWidth = 5;
      context.strokeStyle = "#13ac84";
      context.stroke();
      context.restore();
    }
    box(context, 979, top + 10, 10, viewHeight - 20, "#85999366", 5);
    const bar = ((viewHeight - 20) * viewHeight) / (viewHeight + page.limit);
    box(
      context,
      979,
      top + 10 + ((viewHeight - 20 - bar) * progress) / 100,
      10,
      bar,
      green,
      5,
    );
    const accent = feedback.tone === "warning" ? "#99411b" : green;
    box(context, 18, 684, 352, 64, accent, 23);
    text(context, feedback.input, 43, 716, 30, "white", true);
    text(context, feedback.response, 392, 716, 31, ink, true);
    map.needsUpdate = true;
  }

  function swipe(direction) {
    return drive.swipe(direction, (0.35 * viewHeight) / page.limit);
  }

  return { update, reset, draw, swipe, orientation: panel.quaternion };
}
