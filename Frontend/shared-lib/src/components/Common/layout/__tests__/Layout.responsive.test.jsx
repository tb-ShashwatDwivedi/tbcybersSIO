import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

jest.mock("../../../../context/RealmContext", () => ({
  RealmProvider: ({ children }) => <>{children}</>,
}));

jest.mock("../../../../config", () => ({
  fetchConfig: jest.fn().mockResolvedValue({}),
  parseConfiguration: jest.fn().mockReturnValue([]),
}));

jest.mock("../Sidebar", () => (props) => (
  <div data-testid="sidebar">
    <span data-testid="sidebar-open">{String(props.isMobileNavOpen)}</span>
    <button type="button" onClick={props.onCloseMobileNav}>
      close-nav
    </button>
  </div>
));

jest.mock("../Header", () => (props) => (
  <div data-testid="header">
    <button type="button" onClick={props.onMenuClick}>
      open-menu
    </button>
  </div>
));

import Layout from "../Layout";

describe("Layout responsive drawer", () => {
  it("opens mobile nav when header menu is clicked", () => {
    render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("open-menu"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("true");
    expect(screen.getByTestId("layout-backdrop")).toBeInTheDocument();
  });

  it("closes mobile nav on backdrop click", () => {
    render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    fireEvent.click(screen.getByText("open-menu"));
    fireEvent.click(screen.getByTestId("layout-backdrop"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
  });

  it("closes mobile nav when currentPath changes", () => {
    const { rerender } = render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    fireEvent.click(screen.getByText("open-menu"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("true");
    rerender(
      <Layout currentPath="/pam/users" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
  });

  it("applies main padding by default and skips it when overlay is set", () => {
    const { rerender } = render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    const inner = screen.getByTestId("layout-main-inner");
    expect(inner).toHaveClass("rp-main-pad");
    expect(inner).toHaveAttribute("data-overlay", "false");

    rerender(
      <Layout currentPath="/pam" navigation={[]} overlay>
        <div>child</div>
      </Layout>
    );
    expect(screen.getByTestId("layout-main-inner")).not.toHaveClass("rp-main-pad");
    expect(screen.getByTestId("layout-main-inner")).toHaveAttribute("data-overlay", "true");
  });
});
