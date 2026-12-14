import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import MockAdapter from "axios-mock-adapter";
import { axiosApiInstance } from "../api/axios";
import { renderWithProviders } from "../test/renderWithProviders";
import { makeTestStore } from "../test/testStore";
import CatalogBrowsePage from "./CatalogBrowsePage";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

const plainMock = new MockAdapter(axiosApiInstance);

const knife = (slug: string, name: string, makerName: string, family: string | null, hasActiveVersion = true) => ({
  slug, name, makerName, makerSlug: makerName.toLowerCase(), family,
  bladeStyleSummary: "Tanto", handleMaterialSummary: "", priceRangeSummary: "$100", coverPhotoUrl: null, hasActiveVersion,
});

const KNIVES = [
  knife("squiddy", "Squiddy", "Squid", "Squiddy"),
  knife("squiddy-b", "Squiddy-B", "Squid", "Squiddy"),
  knife("mako", "Mako", "Squid", null),
  knife("vulp", "Vulp", "Nabalis", null),
  knife("trident", "Trident", "Nabalis", null, false),
];

const renderPage = () => renderWithProviders(<CatalogBrowsePage />, makeTestStore());

beforeEach(() => {
  plainMock.reset();
  mockNavigate.mockReset();
});

describe("CatalogBrowsePage", () => {
  it("groups knives by maker and family", async () => {
    plainMock.onGet("/catalog/any/knives").reply(200, KNIVES);
    renderPage();

    expect(await screen.findByRole("heading", { name: "Nabalis" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Squid" })).toBeInTheDocument();
    expect(screen.getByText("Squiddy family · 2")).toBeInTheDocument();
    expect(screen.getByText("5 knives and trainers from 2 makers, grouped by maker and model family.")).toBeInTheDocument();
  });

  it("filters by name and by production status", async () => {
    plainMock.onGet("/catalog/any/knives").reply(200, KNIVES);
    renderPage();
    await screen.findByText("Mako");

    fireEvent.change(screen.getByPlaceholderText("Filter by knife, family, or maker..."), { target: { value: "squiddy" } });
    expect(screen.queryByText("Mako")).not.toBeInTheDocument();
    expect(screen.getByText("Squiddy-B")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Clear filter"));
    fireEvent.click(screen.getByText("Discontinued", { selector: "button" }));
    expect(screen.getByText("Trident")).toBeInTheDocument();
    expect(screen.queryByText("Vulp")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Squid" })).not.toBeInTheDocument();
  });

  it("navigates to knife and maker pages", async () => {
    plainMock.onGet("/catalog/any/knives").reply(200, KNIVES);
    renderPage();

    fireEvent.click(await screen.findByText("Vulp"));
    expect(mockNavigate).toHaveBeenCalledWith("/product-world/knife/vulp");

    fireEvent.click(screen.getAllByText("View maker →")[0]);
    expect(mockNavigate).toHaveBeenCalledWith("/product-world/maker/nabalis");
  });

  it("shows a retry when the catalog fails to load", async () => {
    plainMock.onGet("/catalog/any/knives").replyOnce(500).onGet("/catalog/any/knives").reply(200, KNIVES);
    renderPage();

    fireEvent.click(await screen.findByText("Try again"));
    expect(await screen.findByText("Vulp")).toBeInTheDocument();
  });
});
