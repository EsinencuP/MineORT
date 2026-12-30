import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { ICON_GROUPS, ICONS, iconGroup, iconName, searchIcons } from "./icons";

const ids = (query: string) => searchIcons(query).map((i) => i.id);

describe("marker icons", () => {
  it("have a picture, its grey copy, a name of their own and a group", () => {
    const groups = new Set(ICON_GROUPS.map((g) => g.id));
    for (const { id, ru, group } of ICONS) {
      expect(id).toMatch(/^[a-z0-9_]{1,32}$/); // the check of map_markers.icon
      for (const dir of ["markers", "markers_tint"])
        expect(fs.existsSync(`public/map/ui/${dir}/${id}.png`), id).toBe(true);
      expect(groups.has(group), id).toBe(true);
      expect(ru, id).not.toBe("");
    }
    expect(new Set(ICONS.map((i) => i.id)).size).toBe(ICONS.length);
    expect(new Set(ICONS.map((i) => i.ru)).size).toBe(ICONS.length);
  });

  it("are found by the name, by another word and without the ending", () => {
    expect(ids("варден")[0]).toBe("warden");
    expect(ids("хранитель")).toContain("warden");
    expect(ids("сакура")).toEqual(["cherry"]);
    expect(ids("зелёная крыша")).toEqual(["house_green"]);
    expect(ids("черный")).toContain("castle_dark");
    expect(ids("creeper")).toEqual(["creeper"]);
    expect(ids("12")).toEqual(["num_12"]);
    expect(ids("такого нет")).toEqual([]);
    expect(ids(" ")).toHaveLength(ICONS.length);
  });

  it("put the icons named so before those that only mention it", () => {
    expect(ids("шахта").slice(0, 2)).toEqual(["mine", "mineshaft"]);
    const found = searchIcons("скелет");
    expect(found.slice(0, 2).map((i) => i.id)).toEqual([
      "skeleton",
      "wither_skeleton",
    ]);
    expect(found.map((i) => i.id)).toContain("stray");
  });

  it("know the name and the group of an icon", () => {
    expect(iconName("warden")).toBe("Варден");
    expect(iconGroup("warden")).toBe("monsters");
    expect(iconName("gone")).toBe("gone");
  });
});
