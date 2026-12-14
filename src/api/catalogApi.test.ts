import { describe, it, expect, beforeEach } from "vitest";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { axiosApiInstance } from "./axios";
import { searchKnivesCatalog, getKnifeCatalogDetail, listMakersCatalog, getMakerCatalogDetail } from "./catalogApi";

const apiMock = new MockAdapter(axiosApiInstance);
const snapshotMock = new MockAdapter(axios);

const knife = (slug: string, name: string, makerName: string) => ({ slug, name, makerName });
const SNAPSHOT_KNIVES = [knife("squiddy", "Squiddy", "Squid Industries"), knife("vulp", "Vulp", "Nabalis")];

beforeEach(() => {
  apiMock.reset();
  snapshotMock.reset();
});

describe("catalogApi — API first, snapshot fallback", () => {
  it("uses the API when it answers", async () => {
    apiMock.onGet("/catalog/any/makers").reply(200, [{ slug: "live" }]);
    snapshotMock.onGet("/catalog-snapshot/makers.json").reply(200, [{ slug: "stale" }]);
    expect(await listMakersCatalog()).toEqual([{ slug: "live" }]);
  });

  it("falls back to the snapshot when the backend is unreachable", async () => {
    apiMock.onGet("/catalog/any/knives/vulp").networkError();
    snapshotMock.onGet("/catalog-snapshot/knives/vulp.json").reply(200, { slug: "vulp" });
    expect(await getKnifeCatalogDetail("vulp")).toEqual({ slug: "vulp" });
  });

  it("falls back to the snapshot when the backend times out", async () => {
    apiMock.onGet("/catalog/any/makers/nabalis").timeout();
    snapshotMock.onGet("/catalog-snapshot/makers/nabalis.json").reply(200, { slug: "nabalis" });
    expect(await getMakerCatalogDetail("nabalis")).toEqual({ slug: "nabalis" });
  });

  it("falls back to the snapshot on a 5xx", async () => {
    apiMock.onGet("/catalog/any/makers").reply(502);
    snapshotMock.onGet("/catalog-snapshot/makers.json").reply(200, [{ slug: "nabalis" }]);
    expect(await listMakersCatalog()).toEqual([{ slug: "nabalis" }]);
  });

  it("does not fall back on a 404 from a healthy backend", async () => {
    apiMock.onGet("/catalog/any/knives/nope").reply(404);
    snapshotMock.onGet("/catalog-snapshot/knives/nope.json").reply(200, { slug: "nope" });
    await expect(getKnifeCatalogDetail("nope")).rejects.toMatchObject({ response: { status: 404 } });
  });

  it("rethrows the API error when the snapshot is missing or not JSON", async () => {
    apiMock.onGet("/catalog/any/knives/vulp").reply(503);
    snapshotMock.onGet("/catalog-snapshot/knives/vulp.json").reply(200, "<!doctype html>");
    await expect(getKnifeCatalogDetail("vulp")).rejects.toMatchObject({ response: { status: 503 } });
  });

  it("filters the snapshot by knife or maker name when searching", async () => {
    apiMock.onGet("/catalog/any/knives").networkError();
    snapshotMock.onGet("/catalog-snapshot/knives.json").reply(200, SNAPSHOT_KNIVES);
    expect((await searchKnivesCatalog("nabal")).map((k) => k.slug)).toEqual(["vulp"]);
    expect((await searchKnivesCatalog("SQUID")).map((k) => k.slug)).toEqual(["squiddy"]);
    expect(await searchKnivesCatalog()).toHaveLength(2);
  });

  it("passes the search term to the API and returns its results untouched", async () => {
    apiMock.onGet("/catalog/any/knives", { params: { search: "squid" } }).reply(200, [knife("mako", "Mako", "Squid Industries")]);
    expect((await searchKnivesCatalog("squid")).map((k) => k.slug)).toEqual(["mako"]);
  });
});
