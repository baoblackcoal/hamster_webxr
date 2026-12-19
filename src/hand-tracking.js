import { createHand } from "./xr-hand";
import { PinchGesture, releaseGap } from "./xr-micro-gesture";

const guide = "捏住右滑向下滚动 · 左滑向上滚动";
const hints = {
  right: "再向右滑一点 · 向下滚动",
  left: "再向左滑一点 · 向上滚动",
  "off-axis": "请沿面板水平滑动",
};

export function createHandTracking(scene, { swipe, open, orientation }) {
  const hands = ["right", "left"].map((side) => {
    const model = createHand(scene);
    model.root.name = side + "-hand";
    return {
      model,
      side,
      name: side === "right" ? "右手" : "左手",
      gesture: new PinchGesture(),
    };
  });
  let owner = null;
  let action = null;

  function reset() {
    for (const hand of hands) {
      hand.model.root.visible = false;
      hand.gesture.reset();
    }
    owner = action = null;
  }

  function update(frame, space, viewer, now, target) {
    const inputs = Array.from(frame.session.inputSources).filter(
      (source) => source.hand,
    );
    for (const hand of hands) {
      const input = inputs.find((source) => source.handedness === hand.side);
      const { model, gesture, name } = hand;
      if (input !== hand.input) {
        gesture.reset();
        hand.input = input;
      }
      model.root.visible = false;
      if (input && frame.getJointPose) model.update(frame, input, space);
      hand.valid =
        model.root.visible && model.tracked && Number.isFinite(model.gap);
      if (!hand.valid || (owner && owner !== hand)) {
        gesture.reset();
        continue;
      }
      const event = gesture.update(model, now, orientation, target);
      if (gesture.active) {
        if (!owner) action = null;
        owner = hand;
        model.marker.quaternion.copy(viewer.transform.orientation);
        model.marker.material.color.setHex(
          gesture.state === "scrolled" ? 0xffcf54 : 0x20ffd5,
        );
        model.marker.visible = true;
      }
      if (event?.direction) {
        action = {
          input:
            name +
            (event.direction === "right" ? " · 捏住右滑" : " · 捏住左滑"),
          ...swipe(event.direction),
          until: now + 1400,
        };
      } else if (event?.target) {
        action = {
          input: name + " · 原地捏放",
          response: open(event.target),
          tone: "success",
          until: now + 1200,
        };
      }
    }

    if (owner && !owner.gesture.active) {
      if (!owner.valid || owner.gesture.state === "blocked") action = null;
      owner = null;
    }
    const tracked = hands.filter((hand) => hand.valid);
    if (!tracked.length) {
      action = null;
      return inputs.length
        ? {
            input: "追踪中断，请抬手",
            response: "恢复后先松开指尖",
            tone: "warning",
          }
        : {
            input: "未检测到手",
            response: "等待中，可退出用按钮",
            tone: "warning",
          };
    }
    if (action && (owner || now < action.until)) {
      if (owner)
        return { ...action, response: action.response + " · 松开再滑" };
      return action;
    }
    if (owner) {
      const { gesture, name } = owner;
      return {
        input: name + " · 已捏住",
        response: gesture.target
          ? "松开打开 · 左右滑则滚动"
          : hints[gesture.hint] || guide,
      };
    }
    if (
      tracked.some(
        (hand) =>
          hand.gesture.state === "blocked" && hand.model.gap < releaseGap,
      )
    ) {
      return { input: "请先松开指尖", response: "重新捏住再滑动" };
    }
    return {
      input: tracked.length === 2 ? "双手已就绪" : tracked[0].name + "已就绪",
      response: target ? "原地捏放打开 · 捏住滑动滚动" : guide,
    };
  }

  return { reset, update };
}
