import { afterEach, describe, expect, it } from "vitest";
import { getDomainConfig } from "../config/domain";
import i18n from "./index";
import { applyWorkspaceWords, withWords } from "./workspaceWords";

const retail = getDomainConfig("RETAIL").terms;
const kitchen = getDomainConfig("GENERAL", { terms: { item: "Ingredient", items: "Ingredients", warehouse: "Store room", warehouses: "Store rooms" } }).terms;

describe("workspace words", () => {
  afterEach(() => applyWorkspaceWords(null));

  it("swaps whole words, keeps capitals, and picks a or an", () => {
    expect(withWords("Add warehouse", retail)).toBe("Add fulfillment center");
    expect(withWords("Warehouses exported to CSV", kitchen)).toBe("Store rooms exported to CSV");
    expect(withWords("Allocate an item to a warehouse.", kitchen)).toBe("Allocate an ingredient to a store room.");
    expect(withWords("Add an item", retail)).toBe("Add a product / SKU");
  });

  it("leaves placeholders, other words and names that already contain the word alone", () => {
    expect(withWords("{{warehouse}} is itemised and allocated", kitchen)).toBe("{{warehouse}} is itemised and allocated");
    expect(withWords("No items yet", getDomainConfig("GENERAL").terms)).toBe("No items yet");
  });

  it("changes the app's texts, and puts them back", () => {
    applyWorkspaceWords(kitchen);
    expect(i18n.t("warehouses.addWarehouse", { lng: "en" })).toBe("Add store room");
    expect(i18n.t("team.term.warehouse", { lng: "en" })).toBe("Warehouse (one)");
    applyWorkspaceWords(null);
    expect(i18n.t("warehouses.addWarehouse", { lng: "en" })).toBe("Add warehouse");
  });
});
