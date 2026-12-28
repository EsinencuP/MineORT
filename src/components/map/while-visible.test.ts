import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { whileVisible } from "./while-visible";

const page = Object.assign(new EventTarget(), { hidden: false });
const show = (visible: boolean) => {
  page.hidden = !visible;
  page.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", page);
  page.hidden = false;
});
afterEach(() => vi.useRealTimers());

it("asks for nothing in a hidden tab and catches up when it is shown", () => {
  const task = vi.fn();
  const stop = whileVisible(1000, task);
  vi.advanceTimersByTime(2000);
  expect(task).toHaveBeenCalledTimes(2);

  show(false);
  vi.advanceTimersByTime(10_000);
  expect(task).toHaveBeenCalledTimes(2);
  show(true);
  expect(task).toHaveBeenCalledTimes(3);

  show(false);
  show(true); // a short look elsewhere misses nothing
  expect(task).toHaveBeenCalledTimes(3);

  stop();
  vi.advanceTimersByTime(5000);
  show(true);
  expect(task).toHaveBeenCalledTimes(3);
});
