import * as T from "three";
import { illuminate } from "./light";
import { BrowserDrive, address, chapters, pages } from "./hand-drive";
import { landscape } from "./hand-landscape";
import { createHandTracking } from "./hand-tracking";
import { createBrowserPanel } from "./hand-feedback";

const page = document.querySelector("#page");
const locationText = document.querySelector("#address");
const progress = document.querySelector("#progress");
const status = document.querySelector("#status");
const startButton = document.querySelector("#start-xr");
const drive = new BrowserDrive();
const images = new Map();
const navigation = document.querySelectorAll("[data-target]");
let session = null;
let renderer;
let last = 0;

function message(text) {
  if (status.textContent !== text) status.textContent = text;
}

function element(tag, parent, value, className) {
  const child = document.createElement(tag);
  if (value) child.textContent = value;
  if (className) child.className = className;
  parent.append(child);
  return child;
}

function link(parent, id, label, style) {
  const anchor = element("a", parent, label, style);
  anchor.href = "#" + id;
  anchor.addEventListener("click", (event) => {
    event.preventDefault();
    navigate(id);
  });
  return anchor;
}

function illustration(parent, theme) {
  const image = element("img", parent);
  image.alt = "";
  if (!images.has(theme)) images.set(theme, landscape(theme).toDataURL());
  image.src = images.get(theme);
}

function readProgress() {
  if (session) return;
  const limit = page.scrollHeight - page.clientHeight;
  drive.scrollTo(limit > 0 ? page.scrollTop / limit : 0);
  progress.value = Math.round(drive.current.progress * 100) + "%";
}

function display() {
  const { id, progress: saved } = drive.current;
  const entry = pages[id];
  locationText.textContent = address(id);
  for (const button of navigation)
    button.disabled = !drive.canOpen(button.dataset.target);
  page.replaceChildren();
  const cover = element("div", page, "", "cover");
  illustration(cover, entry.theme);
  element("small", cover, entry.label);
  element("h1", cover, entry.title);
  element("p", cover, entry.subtitle);
  const copy = element("div", page, "", "copy");
  if (id === "home") {
    link(cover, entry.next, "从清晨出发　→", "more");
    element("h2", copy, "漫游目录");
    for (const chapter of chapters) {
      const item = pages[chapter];
      const anchor = link(copy, chapter, "", "chapter");
      illustration(anchor, item.theme);
      const info = element("span", anchor);
      element("small", info, item.label);
      element("strong", info, item.title);
      element("em", info, item.subtitle);
      element("b", anchor, "↗");
    }
  } else {
    for (const paragraph of entry.paragraphs) element("p", copy, paragraph);
    const label =
      entry.next === "home"
        ? "返回目录"
        : "下一篇 · " + pages[entry.next].title;
    link(copy, entry.next, label + "　→", "more");
  }
  page.scrollTop = saved * (page.scrollHeight - page.clientHeight);
  readProgress();
}

function navigate(target) {
  readProgress();
  if (!drive.open(target)) {
    message(target === "back" ? "没有上一页" : "没有下一页");
    return;
  }
  display();
  page.focus({ preventScroll: true });
  message("已打开 · " + pages[drive.current.id].title);
}

function scrollPage(sign) {
  readProgress();
  const limit = page.scrollHeight - page.clientHeight;
  if (limit <= 0) return message("已经显示全文");
  const result = drive.scrollBy((sign * 0.35 * page.clientHeight) / limit);
  page.scrollTop = drive.current.progress * limit;
  readProgress();
  message(result.response);
}

for (const button of navigation) {
  button.addEventListener("click", () => navigate(button.dataset.target));
}
for (const button of document.querySelectorAll("[data-scroll]")) {
  button.addEventListener("click", () =>
    scrollPage(Number(button.dataset.scroll)),
  );
}
page.addEventListener("scroll", readProgress);
window.addEventListener("resize", readProgress);
window.addEventListener("keydown", (event) => {
  if (session || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === "ArrowLeft") navigate("back");
  else if (event.key === "ArrowRight") navigate("forward");
  else if (event.key === "ArrowDown" || event.key === "PageDown") scrollPage(1);
  else if (event.key === "ArrowUp" || event.key === "PageUp") scrollPage(-1);
  else return;
  event.preventDefault();
});

if (Object.hasOwn(pages, location.hash.slice(1)))
  drive.open(location.hash.slice(1));
display();

function createReader() {
  const scene = new T.Scene();
  illuminate(scene);
  const camera = new T.PerspectiveCamera(50, 1, 0.01, 20);
  renderer = new T.WebGLRenderer({
    canvas: document.querySelector("#stage"),
    antialias: true,
    alpha: true,
  });
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local");
  const panel = createBrowserPanel(scene, drive);
  const tracking = createHandTracking(scene, {
    orientation: panel.orientation,
    swipe: panel.swipe,
    open(target) {
      drive.open(target);
      return "已打开 · " + pages[drive.current.id].title;
    },
  });

  function reset() {
    tracking.reset();
    panel.reset();
  }

  function render(now, frame) {
    if (!session || !frame) return;
    const space = renderer.xr.getReferenceSpace();
    const viewer = space && frame.getViewerPose(space);
    if (!viewer) {
      tracking.reset();
      return;
    }
    const target = panel.update(viewer, Math.min(0.1, (now - last) / 1000));
    last = now;
    const feedback = tracking.update(frame, space, viewer, now, target);
    panel.draw(feedback);
    message(feedback.input + " · " + feedback.response);
    renderer.render(scene, camera);
  }
  return { render, reset };
}

let reader;

function restoreDesktop() {
  renderer?.setAnimationLoop(null);
  reader?.reset();
  session = null;
  document.body.classList.remove("immersive");
  display();
  message("已退出 MR，继续在这里阅读。");
  startButton.disabled = false;
}

startButton.addEventListener("click", async () => {
  startButton.disabled = true;
  try {
    const mode = !navigator.xr
      ? null
      : (await navigator.xr.isSessionSupported("immersive-ar"))
        ? "immersive-ar"
        : (await navigator.xr.isSessionSupported("immersive-vr"))
          ? "immersive-vr"
          : null;
    if (!mode) {
      message("此处无法使用 MR，可用滚轮、触屏或方向键浏览。");
      return;
    }
    reader ??= createReader();
    readProgress();
    session = await navigator.xr.requestSession(mode, {
      optionalFeatures: ["hand-tracking"],
    });
    session.addEventListener("end", restoreDesktop, { once: true });
    document.body.classList.add("immersive");
    await renderer.xr.setSession(session);
    if (session) renderer.setAnimationLoop(reader.render);
  } catch {
    if (session) await session.end().catch(restoreDesktop);
    message("未能启动 MR，可继续用滚轮、触屏或方向键浏览。");
  } finally {
    if (!session) startButton.disabled = false;
  }
});
